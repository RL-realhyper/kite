#ifndef CHROME_BROWSER_KITE_VPN_SERVICE_H_
#define CHROME_BROWSER_KITE_VPN_SERVICE_H_

#include <map>
#include <memory>
#include <optional>
#include <string>

#include "base/callback_list.h"
#include "base/functional/callback.h"
#include "base/memory/scoped_refptr.h"
#include "base/memory/weak_ptr.h"
#include "base/no_destructor.h"
#include "base/timer/timer.h"
#include "base/values.h"

class PrefRegistrySimple;

namespace os_crypt_async {
class Encryptor;
}

namespace kite {

class VpnHelperProcess;

class VpnService {
 public:
  using Reply =
      base::OnceCallback<void(const std::string& problem, base::Value result)>;

  static VpnService& Get();
  static void RegisterPrefs(PrefRegistrySimple* registry);

  VpnService(const VpnService&) = delete;
  VpnService& operator=(const VpnService&) = delete;

  void Start();
  base::DictValue Snapshot() const;
  void Locations(Reply reply);
  void SignIn(const std::string& account, Reply reply);
  void SignOut(Reply reply);
  bool Connect(const base::DictValue& route);
  void Disconnect();
  base::CallbackListSubscription AddCallback(base::RepeatingClosure callback);

 private:
  friend class base::NoDestructor<VpnService>;

  VpnService();
  ~VpnService();

  void OnEncryptorReady(scoped_refptr<os_crypt_async::Encryptor> encryptor);
  void SaveCredentials(const base::DictValue& credentials);
  void ForgetCredentials();
  void Command(const std::string& name, base::DictValue details, Reply reply);
  void OnMessage(base::DictValue message);
  void OnHelperExit();
  void OnState(const base::DictValue& state);
  void OnSignedIn(Reply reply, const std::string& problem, base::Value result);
  void OnExpiry(const std::string& problem, base::Value result);
  void SendConnect();
  void SetOn(bool on);
  void CloseIdleHelper();
  void Changed();

  std::unique_ptr<VpnHelperProcess> helper_;
  std::map<int, Reply> replies_;
  int last_id_ = 0;
  scoped_refptr<os_crypt_async::Encryptor> encryptor_;
  std::optional<base::DictValue> credentials_;
  bool loaded_ = false;
  bool sealed_ = true;
  std::string state_ = "off";
  std::string problem_;
  std::string country_;
  std::string city_;
  std::string server_;
  bool verified_ = false;
  double expiry_ = 0;
  base::OneShotTimer restart_timer_;
  base::OneShotTimer idle_timer_;
  base::RepeatingClosureList callbacks_;
  base::WeakPtrFactory<VpnService> weak_factory_{this};
};

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_VPN_SERVICE_H_
