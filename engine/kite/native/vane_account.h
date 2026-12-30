#ifndef CHROME_BROWSER_KITE_VANE_ACCOUNT_H_
#define CHROME_BROWSER_KITE_VANE_ACCOUNT_H_

#include <memory>
#include <optional>
#include <string>
#include <string_view>

#include "base/callback_list.h"
#include "base/functional/callback.h"
#include "base/memory/weak_ptr.h"
#include "base/supports_user_data.h"
#include "base/time/time.h"
#include "base/timer/timer.h"
#include "base/values.h"
#include "chrome/browser/kite/secret_box.h"
#include "url/gurl.h"

class Profile;

namespace network {
class SimpleURLLoader;
}

namespace kite {

class VaneAccount : public base::SupportsUserData::Data {
 public:
  static VaneAccount* For(Profile* profile);

  explicit VaneAccount(Profile* profile);

  VaneAccount(const VaneAccount&) = delete;
  VaneAccount& operator=(const VaneAccount&) = delete;

  ~VaneAccount() override;

  base::DictValue Snapshot() const;
  base::CallbackListSubscription AddCallback(base::RepeatingClosure callback);
  void Add();
  void Cancel();
  void Remove();

 private:
  using Answer = base::OnceCallback<void(int, std::optional<base::DictValue>)>;

  void OnSecretsReady();
  void Ask(std::string_view place, const std::string& form, Answer answer);
  void OnAnswer(Answer answer, std::optional<std::string> text);
  void OnStarted(int status, std::optional<base::DictValue> details);
  void AskLater();
  void AskForToken();
  void OnToken(int status, std::optional<base::DictValue> details);
  void OnPerson(int status, std::optional<base::DictValue> details);
  void Save();
  void SignOut();
  void Forget();
  void Change(const std::string& state, const std::string& problem = "");

  const base::WeakPtr<Profile> profile_;
  const GURL address_;
  SecretBox secrets_;
  std::unique_ptr<network::SimpleURLLoader> loader_;
  bool loaded_ = false;
  std::string state_ = "none";
  std::string problem_;
  std::string code_;
  std::string page_;
  std::string ticket_;
  std::string token_;
  std::string name_;
  std::string email_;
  base::TimeDelta pause_;
  base::TimeTicks ends_;
  base::OneShotTimer timer_;
  base::RepeatingClosureList callbacks_;
  base::WeakPtrFactory<VaneAccount> weak_factory_{this};
};

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_VANE_ACCOUNT_H_
