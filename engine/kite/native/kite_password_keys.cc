#include "components/password_manager/core/browser/password_store/kite_password_keys.h"

#include <string_view>
#include <vector>

#include "base/base64.h"
#include "base/containers/span.h"
#include "base/strings/strcat.h"
#include "base/strings/string_util.h"
#include "base/strings/string_view_util.h"
#include "crypto/aead.h"
#include "crypto/random.h"
#include "crypto/secure_util.h"
#include "third_party/boringssl/src/include/openssl/curve25519.h"
#include "third_party/boringssl/src/include/openssl/digest.h"
#include "third_party/boringssl/src/include/openssl/evp.h"
#include "third_party/boringssl/src/include/openssl/hkdf.h"

namespace password_manager {

namespace {

constexpr std::string_view kSealed = "\x01kite1:";
constexpr std::string_view kRecord = "1:";
constexpr std::string_view kPurpose = "Kite password";
constexpr size_t kSaltSize = 16;
constexpr size_t kNonceSize = 12;
constexpr size_t kTagSize = 16;
constexpr size_t kKeySize = 32;
constexpr size_t kRecordSize =
    kSaltSize + kKeySize + kNonceSize + kKeySize + kTagSize;
constexpr uint64_t kWork = 1 << 17;
constexpr uint64_t kBlockSize = 8;
constexpr uint64_t kLanes = 1;
constexpr size_t kMemoryLimit = 256 * 1024 * 1024;

using Key = KitePasswordKeys::Key;
using Nonce = std::array<uint8_t, kNonceSize>;

void Append(std::vector<uint8_t>& target, base::span<const uint8_t> bytes) {
  target.insert(target.end(), bytes.begin(), bytes.end());
}

std::optional<Key> KeyFromPassword(const std::string& password,
                                   base::span<const uint8_t> salt) {
  Key key;
  if (password.empty() ||
      !EVP_PBE_scrypt(password.data(), password.size(), salt.data(),
                      salt.size(), kWork, kBlockSize, kLanes, kMemoryLimit,
                      key.data(), key.size())) {
    return std::nullopt;
  }
  return key;
}

std::optional<Key> KeyForText(const Key& private_key,
                              const Key& other,
                              const Key& sender,
                              const Key& receiver) {
  Key shared;
  if (!X25519(shared.data(), private_key.data(), other.data())) {
    return std::nullopt;
  }
  std::vector<uint8_t> salt;
  Append(salt, sender);
  Append(salt, receiver);
  const auto purpose = base::as_byte_span(kPurpose);
  Key key;
  const bool done =
      HKDF(key.data(), key.size(), EVP_sha256(), shared.data(), shared.size(),
           salt.data(), salt.size(), purpose.data(), purpose.size());
  crypto::SecureZeroBuffer(shared);
  return done ? std::make_optional(key) : std::nullopt;
}

std::optional<std::vector<uint8_t>> Decode(const std::string& record) {
  if (!base::StartsWith(record, kRecord)) {
    return std::nullopt;
  }
  std::optional<std::vector<uint8_t>> bytes =
      base::Base64Decode(std::string_view(record).substr(kRecord.size()));
  return bytes && bytes->size() == kRecordSize ? bytes : std::nullopt;
}

}  // namespace

KitePasswordKeys::KitePasswordKeys() = default;
KitePasswordKeys::KitePasswordKeys(const KitePasswordKeys&) = default;
KitePasswordKeys& KitePasswordKeys::operator=(const KitePasswordKeys&) =
    default;

KitePasswordKeys::~KitePasswordKeys() {
  Lock();
}

std::optional<KitePasswordKeys> KitePasswordKeys::Create(
    const std::string& password) {
  KitePasswordKeys keys;
  Key private_key;
  X25519_keypair(keys.public_key_.data(), private_key.data());
  keys.private_key_ = private_key;
  crypto::SecureZeroBuffer(private_key);
  return keys.Protect(password) ? std::make_optional(keys) : std::nullopt;
}

KitePasswordKeys KitePasswordKeys::Load(const std::string& record) {
  KitePasswordKeys keys;
  keys.record_ = record;
  if (const auto bytes = Decode(record)) {
    base::span(keys.public_key_)
        .copy_from(base::span(*bytes).subspan(kSaltSize).first<kKeySize>());
  }
  return keys;
}

bool KitePasswordKeys::Protect(const std::string& password) {
  const auto salt = crypto::RandBytesAsArray<kSaltSize>();
  const auto nonce = crypto::RandBytesAsArray<kNonceSize>();
  std::optional<Key> key = KeyFromPassword(password, salt);
  if (!key || !private_key_) {
    return false;
  }
  std::vector<uint8_t> bytes;
  Append(bytes, salt);
  Append(bytes, public_key_);
  Append(bytes, nonce);
  Append(bytes, crypto::aead::Seal(crypto::aead::AES_256_GCM, *key,
                                   *private_key_, nonce, public_key_));
  crypto::SecureZeroBuffer(*key);
  if (bytes.size() != kRecordSize) {
    return false;
  }
  record_ = base::StrCat({kRecord, base::Base64Encode(bytes)});
  return true;
}

bool KitePasswordKeys::Unlock(const std::string& password) {
  const auto bytes = Decode(record_);
  if (!bytes) {
    return false;
  }
  const base::span<const uint8_t> all(*bytes);
  std::optional<Key> key = KeyFromPassword(password, all.first(kSaltSize));
  if (!key) {
    return false;
  }
  const auto rest = all.subspan(kSaltSize + kKeySize);
  std::optional<std::vector<uint8_t>> opened = crypto::aead::Open(
      crypto::aead::AES_256_GCM, *key, rest.subspan(kNonceSize),
      rest.first(kNonceSize), public_key_);
  crypto::SecureZeroBuffer(*key);
  if (!opened || opened->size() != kKeySize) {
    return false;
  }
  private_key_.emplace();
  base::span(*private_key_).copy_from(base::span(*opened).first<kKeySize>());
  crypto::SecureZeroBuffer(*opened);
  return true;
}

void KitePasswordKeys::Lock() {
  if (private_key_) {
    crypto::SecureZeroBuffer(*private_key_);
    private_key_.reset();
  }
}

bool KitePasswordKeys::ChangePassword(const std::string& password,
                                      const std::string& fresh) {
  return Unlock(password) && Protect(fresh);
}

bool KitePasswordKeys::Seal(std::string* text) const {
  if (!on() || text->empty()) {
    return true;
  }
  if (!Decode(record_)) {
    return false;
  }
  Key sender;
  Key private_key;
  X25519_keypair(sender.data(), private_key.data());
  std::optional<Key> key =
      KeyForText(private_key, public_key_, sender, public_key_);
  crypto::SecureZeroBuffer(private_key);
  if (!key) {
    return false;
  }
  const std::vector<uint8_t> sealed =
      crypto::aead::Seal(crypto::aead::AES_256_GCM, *key,
                         base::as_byte_span(*text), Nonce{}, sender);
  crypto::SecureZeroBuffer(*key);
  if (sealed.size() != text->size() + kTagSize) {
    return false;
  }
  crypto::SecureZeroBuffer(base::as_writable_byte_span(*text));
  *text = base::StrCat({kSealed, base::as_string_view(base::span(sender)),
                        base::as_string_view(base::span(sealed))});
  return true;
}

bool KitePasswordKeys::Open(std::string* text) const {
  if (!base::StartsWith(*text, kSealed)) {
    return true;
  }
  const auto bytes = base::as_byte_span(*text).subspan(kSealed.size());
  if (!open() || bytes.size() < kKeySize + kTagSize) {
    return false;
  }
  Key sender;
  base::span(sender).copy_from(bytes.first<kKeySize>());
  std::optional<Key> key =
      KeyForText(*private_key_, sender, sender, public_key_);
  if (!key) {
    return false;
  }
  std::optional<std::vector<uint8_t>> opened =
      crypto::aead::Open(crypto::aead::AES_256_GCM, *key,
                         bytes.subspan(kKeySize), Nonce{}, sender);
  crypto::SecureZeroBuffer(*key);
  if (!opened) {
    return false;
  }
  *text = std::string(base::as_string_view(base::span(*opened)));
  crypto::SecureZeroBuffer(*opened);
  return true;
}

}  // namespace password_manager
