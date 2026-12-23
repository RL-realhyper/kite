#ifndef CHROME_BROWSER_KITE_KEYSTORE_KEY_PROVIDER_H_
#define CHROME_BROWSER_KITE_KEYSTORE_KEY_PROVIDER_H_

#include <string>
#include <vector>

#include "base/memory/raw_ptr.h"
#include "base/memory/weak_ptr.h"
#include "components/os_crypt/async/browser/key_provider.h"

class PrefRegistrySimple;
class PrefService;

namespace kite {

class KeystoreKeyProvider : public os_crypt_async::KeyProvider {
 public:
  explicit KeystoreKeyProvider(PrefService* local_state);
  ~KeystoreKeyProvider() override;

  static void RegisterPrefs(PrefRegistrySimple* registry);

  void GetKey(KeyCallback callback) override;
  bool UseForEncryption() override;

 private:
  struct Answer {
    Answer();
    Answer(Answer&&);
    ~Answer();

    std::vector<uint8_t> key;
    std::string locked;
  };

  static Answer Open(const std::string& locked);
  static Answer Make();

  void OnAnswer(KeyCallback callback, bool made, Answer answer);

  const raw_ptr<PrefService> local_state_;
  base::WeakPtrFactory<KeystoreKeyProvider> weak_factory_{this};
};

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_KEYSTORE_KEY_PROVIDER_H_
