#ifndef CHROME_BROWSER_KITE_SECRET_BOX_H_
#define CHROME_BROWSER_KITE_SECRET_BOX_H_

#include <optional>
#include <string>

#include "base/functional/callback.h"
#include "base/memory/scoped_refptr.h"
#include "base/memory/weak_ptr.h"

namespace os_crypt_async {
class Encryptor;
}

namespace kite {

class SecretBox {
 public:
  SecretBox();

  SecretBox(const SecretBox&) = delete;
  SecretBox& operator=(const SecretBox&) = delete;

  ~SecretBox();

  void Prepare(base::OnceClosure ready);
  std::optional<std::string> Lock(const std::string& opened);
  std::optional<std::string> Open(const std::string& locked);
  bool strong() const { return strong_; }

 private:
  void OnEncryptorReady(base::OnceClosure ready,
                        scoped_refptr<os_crypt_async::Encryptor> encryptor);

  scoped_refptr<os_crypt_async::Encryptor> encryptor_;
  bool strong_ = true;
  base::WeakPtrFactory<SecretBox> weak_factory_{this};
};

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_SECRET_BOX_H_
