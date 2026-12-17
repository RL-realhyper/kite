#ifndef COMPONENTS_PASSWORD_MANAGER_CORE_BROWSER_PASSWORD_STORE_KITE_PASSWORD_KEYS_H_
#define COMPONENTS_PASSWORD_MANAGER_CORE_BROWSER_PASSWORD_STORE_KITE_PASSWORD_KEYS_H_

#include <stdint.h>

#include <array>
#include <optional>
#include <string>

namespace password_manager {

class KitePasswordKeys {
 public:
  using Key = std::array<uint8_t, 32>;

  KitePasswordKeys();
  KitePasswordKeys(const KitePasswordKeys&);
  KitePasswordKeys& operator=(const KitePasswordKeys&);
  ~KitePasswordKeys();

  static std::optional<KitePasswordKeys> Create(const std::string& password);
  static KitePasswordKeys Load(const std::string& record);

  bool on() const { return !record_.empty(); }
  bool open() const { return private_key_.has_value(); }
  const std::string& record() const { return record_; }

  bool Unlock(const std::string& password);
  void Lock();
  bool ChangePassword(const std::string& password, const std::string& fresh);

  bool Seal(std::string* text) const;
  bool Open(std::string* text) const;

 private:
  bool Protect(const std::string& password);

  std::string record_;
  Key public_key_ = {};
  std::optional<Key> private_key_;
};

}  // namespace password_manager

#endif  // COMPONENTS_PASSWORD_MANAGER_CORE_BROWSER_PASSWORD_STORE_KITE_PASSWORD_KEYS_H_
