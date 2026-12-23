#include "chrome/browser/kite/keystore_key_provider.h"

#include <optional>
#include <utility>

#include "base/base64.h"
#include "base/functional/bind.h"
#include "base/location.h"
#include "base/task/task_traits.h"
#include "base/task/thread_pool.h"
#include "base/types/expected.h"
#include "chrome/browser/kite/android_bridge.h"
#include "components/os_crypt/async/common/algorithm.mojom.h"
#include "components/os_crypt/async/common/encryptor.h"
#include "components/prefs/pref_registry_simple.h"
#include "components/prefs/pref_service.h"
#include "crypto/random.h"

namespace kite {

namespace {

using os_crypt_async::Encryptor;

constexpr char kKeyPref[] = "kite.data_key";
constexpr char kTag[] = "k10";

}  // namespace

KeystoreKeyProvider::Answer::Answer() = default;

KeystoreKeyProvider::Answer::Answer(Answer&&) = default;

KeystoreKeyProvider::Answer::~Answer() = default;

KeystoreKeyProvider::KeystoreKeyProvider(PrefService* local_state)
    : local_state_(local_state) {}

KeystoreKeyProvider::~KeystoreKeyProvider() = default;

void KeystoreKeyProvider::RegisterPrefs(PrefRegistrySimple* registry) {
  registry->RegisterStringPref(kKeyPref, std::string());
}

KeystoreKeyProvider::Answer KeystoreKeyProvider::Open(
    const std::string& locked) {
  Answer answer;
  std::optional<std::vector<uint8_t>> key =
      base::Base64Decode(OpenFromKeystore(locked));
  if (key && key->size() == Encryptor::Key::kAES256GCMKeySize) {
    answer.key = std::move(*key);
  }
  return answer;
}

KeystoreKeyProvider::Answer KeystoreKeyProvider::Make() {
  Answer answer;
  std::vector<uint8_t> key =
      crypto::RandBytesAsVector(Encryptor::Key::kAES256GCMKeySize);
  answer.locked = LockInKeystore(base::Base64Encode(key));
  if (!answer.locked.empty()) {
    answer.key = std::move(key);
  }
  return answer;
}

void KeystoreKeyProvider::GetKey(KeyCallback callback) {
  const std::string locked = local_state_->GetString(kKeyPref);
  const bool made = locked.empty();
  base::ThreadPool::PostTaskAndReplyWithResult(
      FROM_HERE, {base::MayBlock(), base::TaskPriority::USER_BLOCKING},
      made ? base::BindOnce(&KeystoreKeyProvider::Make)
           : base::BindOnce(&KeystoreKeyProvider::Open, locked),
      base::BindOnce(&KeystoreKeyProvider::OnAnswer, weak_factory_.GetWeakPtr(),
                     std::move(callback), made));
}

void KeystoreKeyProvider::OnAnswer(KeyCallback callback,
                                   bool made,
                                   Answer answer) {
  if (answer.key.empty()) {
    std::move(callback).Run(
        kTag, base::unexpected(made ? KeyError::kPermanentlyUnavailable
                                    : KeyError::kTemporarilyUnavailable));
    return;
  }
  if (made) {
    local_state_->SetString(kKeyPref, answer.locked);
    local_state_->CommitPendingWrite();
  }
  std::move(callback).Run(
      kTag, Encryptor::Key(answer.key,
                           os_crypt_async::mojom::Algorithm::kAES256GCM));
}

bool KeystoreKeyProvider::UseForEncryption() {
  return true;
}

}  // namespace kite
