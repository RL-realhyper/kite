import kite_features as features

STORE = "components/password_manager/core/browser/password_store"
DATABASE = f"{STORE}/login_database"
KEYS = f"{STORE}/kite_password_keys.h"
LOCK = f"{STORE}/kite_password_lock.h"

PUBLIC = """  std::optional<bool> were_undecryptable_logins_deleted() const {
    return were_undecryptable_logins_deleted_;
  }
"""
PUBLIC_KITE = """
  bool RunKiteLock(KitePasswordLock::Action action,
                   const std::string& password,
                   const std::string& fresh);
"""
PRIVATE = "  struct PrimaryKeyAndPassword;\n  class SyncMetadataStore"
PRIVATE_KITE = """  bool SealForKite(const KitePasswordKeys& keys,
                   const std::string& plain_text,
                   std::string* cipher_text) const;
  bool OpenForKite(const std::string& cipher_text,
                   std::string* plain_text) const;
  bool EncryptWithKite(const std::u16string& plain_text,
                       std::string* cipher_text) const;
  bool DecryptWithKite(const std::string& cipher_text,
                       std::u16string* plain_text) const;
  void LoadKiteKeys();
  KitePasswordLock::State KiteState() const;
  void ConnectKiteLock();
  void TellKiteLock(bool wanted) const;
  bool SaveKiteRecord(const std::string& record);
  bool RewriteForKite(base::cstring_view read,
                      base::cstring_view write,
                      const KitePasswordKeys& keys);
  bool SwitchKiteKeys(const KitePasswordKeys& keys);
  bool EraseForKite();

"""
LAST_MEMBER = "  std::string id_and_password_statement_;\n"
KITE_MEMBERS = """
  KitePasswordKeys kite_keys_;
  const scoped_refptr<base::SequencedTaskRunner> kite_window_runner_ =
      base::SequencedTaskRunner::HasCurrentDefault()
          ? base::SequencedTaskRunner::GetCurrentDefault()
          : nullptr;
  base::WeakPtrFactory<LoginDatabase> kite_weak_factory_{this};
"""
TABLES = """  SQLTableBuilder logins_builder("logins");
  SQLTableBuilder insecure_credentials_builder(
"""
READY = "  LogDatabaseInitError(INIT_OK);\n"
DELETE_UNREADABLE = """  if (!encryptor_ || !encryptor_->IsEncryptionAvailable()) {
    metrics_util::LogDeleteUndecryptableLoginsReturnValue(
"""
FAILED_ROW = """    if (result == EncryptionResult::kItemFailure ||
        result == EncryptionResult::kServiceFailure) {
      failed = true;
"""
LOCKED_ROW = """    if (result != EncryptionResult::kSuccess &&
        KiteState() == KitePasswordLock::State::kLocked) {
      if (matched_form && !told_lock) {
        told_lock = true;
        TellKiteLock(true);
      }
      continue;
    }
"""
ROWS = """  credentials->clear();
  bool failed = false;
"""
OFFER = """  password_manager::PasswordManagerSettingsService* settings_service =
      PasswordManagerSettingsServiceFactory::GetForProfile(GetProfile());
  return settings_service &&
         settings_service->IsSettingEnabled(
             PasswordManagerSetting::kOfferToSavePasswords) &&
         !IsOffTheRecord() && IsFillingEnabled(origin, url);
"""


def change_database(src):
    header = src / f"{DATABASE}.h"
    features.replace_once(
        header,
        '#include "base/pickle.h"\n',
        '#include "base/memory/scoped_refptr.h"\n#include "base/memory/weak_ptr.h"\n'
        '#include "base/pickle.h"\n#include "base/strings/cstring_view.h"\n'
        '#include "base/task/sequenced_task_runner.h"\n',
    )
    features.add_include(header, f"{STORE}/insecure_credentials_table.h", KEYS)
    features.add_include(header, KEYS, LOCK)
    features.replace_once(header, PUBLIC, PUBLIC + PUBLIC_KITE)
    features.replace_once(header, PRIVATE, PRIVATE_KITE + PRIVATE)
    features.replace_once(header, LAST_MEMBER, LAST_MEMBER + KITE_MEMBERS)

    code = src / f"{DATABASE}.cc"
    features.replace_once(
        code,
        "      encryptor_ && encryptor_->EncryptString(plain_text_utf8, cipher_text);\n",
        "      SealForKite(kite_keys_, plain_text_utf8, cipher_text);\n",
    )
    features.replace_once(
        code,
        "      encryptor_ && encryptor_->DecryptString(cipher_text, &plain_text_utf8);\n",
        "      OpenForKite(cipher_text, &plain_text_utf8);\n",
    )
    features.replace_once(code, TABLES, "  LoadKiteKeys();\n\n" + TABLES)
    features.replace_once(code, READY, READY + "  ConnectKiteLock();\n")
    features.replace_once(
        code,
        DELETE_UNREADABLE,
        DELETE_UNREADABLE.replace("if (!encryptor_ ||", "if (kite_keys_.on() || !encryptor_ ||"),
    )
    features.replace_once(code, ROWS, ROWS + "  bool told_lock = false;\n")
    features.replace_once(code, FAILED_ROW, LOCKED_ROW + FAILED_ROW)

    for system in ("posix", "mac", "win"):
        path = src / f"{DATABASE}_{system}.cc"
        features.replace_once(
            path,
            "encryptor_ && encryptor_->EncryptString16(plain_text, cipher_text)",
            "EncryptWithKite(plain_text, cipher_text)",
        )
        features.replace_once(
            path,
            "encryptor_ && encryptor_->DecryptString16(cipher_text, plain_text)",
            "DecryptWithKite(cipher_text, plain_text)",
        )


def build_database(src):
    build = src / f"{STORE}/BUILD.gn"
    features.replace_once(
        build,
        '      "login_database.cc",\n      "login_database.h",\n',
        '      "kite_password_database.cc",\n      "kite_password_keys.cc",\n      "kite_password_keys.h",\n'
        '      "kite_password_lock.cc",\n      "kite_password_lock.h",\n'
        '      "login_database.cc",\n      "login_database.h",\n',
    )
    features.replace_once(
        build,
        '    "//sql",\n    "//third_party/abseil-cpp:absl",\n    "//third_party/re2",\n',
        '    "//sql",\n    "//third_party/abseil-cpp:absl",\n    "//third_party/boringssl",\n    "//third_party/re2",\n',
    )


def stay_quiet_while_locked(src):
    client = src / "chrome/browser/password_manager/chrome_password_manager_client.cc"
    features.add_include(
        client,
        "chrome/browser/password_manager/chrome_password_manager_client.h",
        "chrome/browser/kite/password_lock.h",
    )
    features.replace_once(
        client, OFFER, "  if (kite::ArePasswordsLocked(GetProfile())) {\n    return false;\n  }\n" + OFFER
    )


def apply(src):
    change_database(src)
    build_database(src)
    stay_quiet_while_locked(src)
