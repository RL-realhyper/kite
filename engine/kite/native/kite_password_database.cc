#include <stdint.h>

#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "base/containers/span.h"
#include "base/functional/bind.h"
#include "base/location.h"
#include "base/strings/utf_string_conversions.h"
#include "components/os_crypt/async/common/encryptor.h"
#include "components/password_manager/core/browser/password_store/kite_password_keys.h"
#include "components/password_manager/core/browser/password_store/kite_password_lock.h"
#include "components/password_manager/core/browser/password_store/login_database.h"
#include "crypto/secure_util.h"
#include "sql/statement.h"
#include "sql/transaction.h"

namespace password_manager {

namespace {

constexpr char kRecordName[] = "kite_password_lock";

}  // namespace

bool LoginDatabase::SealForKite(const KitePasswordKeys& keys,
                                const std::string& plain_text,
                                std::string* cipher_text) const {
  std::string text = plain_text;
  const bool done = keys.Seal(&text) && encryptor_ &&
                    encryptor_->EncryptString(text, cipher_text);
  crypto::SecureZeroBuffer(base::as_writable_byte_span(text));
  return done;
}

bool LoginDatabase::OpenForKite(const std::string& cipher_text,
                                std::string* plain_text) const {
  return encryptor_ && encryptor_->DecryptString(cipher_text, plain_text) &&
         kite_keys_.Open(plain_text);
}

bool LoginDatabase::EncryptWithKite(const std::u16string& plain_text,
                                    std::string* cipher_text) const {
  std::string text = base::UTF16ToUTF8(plain_text);
  const bool done = SealForKite(kite_keys_, text, cipher_text);
  crypto::SecureZeroBuffer(base::as_writable_byte_span(text));
  return done;
}

bool LoginDatabase::DecryptWithKite(const std::string& cipher_text,
                                    std::u16string* plain_text) const {
  std::string text;
  const bool done = OpenForKite(cipher_text, &text);
  if (done) {
    *plain_text = base::UTF8ToUTF16(text);
  }
  crypto::SecureZeroBuffer(base::as_writable_byte_span(text));
  return done;
}

void LoginDatabase::LoadKiteKeys() {
  std::string record;
  kite_keys_ = meta_table_.GetValue(kRecordName, &record)
                   ? KitePasswordKeys::Load(record)
                   : KitePasswordKeys();
}

KitePasswordLock::State LoginDatabase::KiteState() const {
  return !kite_keys_.on()    ? KitePasswordLock::State::kOff
         : kite_keys_.open() ? KitePasswordLock::State::kOpen
                             : KitePasswordLock::State::kLocked;
}

void LoginDatabase::ConnectKiteLock() {
  if (is_account_store_.value() || !kite_window_runner_) {
    return;
  }
  kite_window_runner_->PostTask(
      FROM_HERE,
      base::BindOnce(
          [](const base::FilePath& path,
             scoped_refptr<base::SequencedTaskRunner> runner,
             base::WeakPtr<LoginDatabase> database,
             KitePasswordLock::State state) {
            KitePasswordLock::For(path).Connect(std::move(runner),
                                                std::move(database), state);
          },
          db_path_, base::SequencedTaskRunner::GetCurrentDefault(),
          kite_weak_factory_.GetWeakPtr(), KiteState()));
}

void LoginDatabase::TellKiteLock(bool wanted) const {
  if (is_account_store_.value() || !kite_window_runner_) {
    return;
  }
  kite_window_runner_->PostTask(
      FROM_HERE, base::BindOnce(
                     [](const base::FilePath& path,
                        KitePasswordLock::State state, bool wanted) {
                       KitePasswordLock::For(path).Update(state, wanted);
                     },
                     db_path_, KiteState(), wanted));
}

bool LoginDatabase::SaveKiteRecord(const std::string& record) {
  return record.empty() ? meta_table_.DeleteKey(kRecordName)
                        : meta_table_.SetValue(kRecordName, record);
}

bool LoginDatabase::RewriteForKite(base::cstring_view read,
                                   base::cstring_view write,
                                   const KitePasswordKeys& keys) {
  std::vector<std::pair<int64_t, std::string>> rows;
  sql::Statement select(db_.GetUniqueStatement(read));
  while (select.Step()) {
    rows.emplace_back(select.ColumnInt64(0), select.ColumnBlobAsString(1));
  }
  if (!select.Succeeded()) {
    return false;
  }
  for (const auto& [id, cipher_text] : rows) {
    std::string text;
    if (cipher_text.empty() || !OpenForKite(cipher_text, &text)) {
      continue;
    }
    std::string changed;
    const bool sealed = SealForKite(keys, text, &changed);
    crypto::SecureZeroBuffer(base::as_writable_byte_span(text));
    if (!sealed) {
      return false;
    }
    sql::Statement update(db_.GetUniqueStatement(write));
    update.BindBlob(0, changed);
    update.BindInt64(1, id);
    if (!update.Run()) {
      return false;
    }
  }
  return true;
}

bool LoginDatabase::SwitchKiteKeys(const KitePasswordKeys& keys) {
  if (!encryptor_ || !encryptor_->IsEncryptionAvailable()) {
    return false;
  }
  sql::Transaction transaction(&db_);
  if (!transaction.Begin() ||
      !RewriteForKite("SELECT id, password_value FROM logins",
                      "UPDATE logins SET password_value = ? WHERE id = ?",
                      keys) ||
      !RewriteForKite("SELECT id, value FROM password_notes",
                      "UPDATE password_notes SET value = ? WHERE id = ?",
                      keys) ||
      !SaveKiteRecord(keys.record()) || !transaction.Commit()) {
    return false;
  }
  kite_keys_ = keys;
  return true;
}

bool LoginDatabase::EraseForKite() {
  sql::Transaction transaction(&db_);
  if (!transaction.Begin() ||
      !db_.Execute("DELETE FROM logins WHERE blacklisted_by_user = 0") ||
      !SaveKiteRecord(std::string()) || !transaction.Commit()) {
    return false;
  }
  kite_keys_ = KitePasswordKeys();
  return true;
}

bool LoginDatabase::RunKiteLock(KitePasswordLock::Action action,
                                const std::string& password,
                                const std::string& fresh) {
  if (!db_.is_open()) {
    return false;
  }
  bool done = false;
  switch (action) {
    case KitePasswordLock::Action::kUnlock:
      done = kite_keys_.Unlock(password);
      break;
    case KitePasswordLock::Action::kLock:
      kite_keys_.Lock();
      done = kite_keys_.on();
      break;
    case KitePasswordLock::Action::kSet: {
      const std::optional<KitePasswordKeys> keys =
          kite_keys_.on() ? std::nullopt : KitePasswordKeys::Create(password);
      done = keys && SwitchKiteKeys(*keys);
      break;
    }
    case KitePasswordLock::Action::kChange: {
      KitePasswordKeys keys = kite_keys_;
      done = keys.ChangePassword(password, fresh) &&
             SaveKiteRecord(keys.record());
      if (done) {
        kite_keys_ = keys;
      }
      break;
    }
    case KitePasswordLock::Action::kRemove:
      done = kite_keys_.Unlock(password) && SwitchKiteKeys(KitePasswordKeys());
      break;
    case KitePasswordLock::Action::kErase:
      done = kite_keys_.on() && EraseForKite();
      break;
  }
  TellKiteLock(false);
  return done;
}

}  // namespace password_manager
