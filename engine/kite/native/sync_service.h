#ifndef CHROME_BROWSER_KITE_SYNC_SERVICE_H_
#define CHROME_BROWSER_KITE_SYNC_SERVICE_H_

#include <memory>
#include <string>

#include "base/callback_list.h"
#include "base/functional/callback.h"
#include "base/memory/raw_ptr.h"
#include "base/memory/scoped_refptr.h"
#include "base/memory/weak_ptr.h"
#include "base/scoped_observation.h"
#include "base/supports_user_data.h"
#include "base/timer/timer.h"
#include "base/values.h"
#include "chrome/browser/kite/helper_process.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/profiles/profile_observer.h"
#include "components/bookmarks/browser/base_bookmark_model_observer.h"
#include "components/bookmarks/browser/bookmark_model.h"
#include "components/prefs/pref_change_registrar.h"

class PrefRegistrySimple;

namespace os_crypt_async {
class Encryptor;
}

namespace kite {

class SyncService : public base::SupportsUserData::Data,
                    public bookmarks::BaseBookmarkModelObserver,
                    public ProfileObserver {
 public:
  using Reply = HelperProcess::Reply;

  static SyncService* For(Profile* profile);
  static void RegisterPrefs(PrefRegistrySimple* registry);

  explicit SyncService(Profile* profile);

  SyncService(const SyncService&) = delete;
  SyncService& operator=(const SyncService&) = delete;

  ~SyncService() override;

  base::DictValue Snapshot() const;
  const std::string& code() const { return code_; }
  void Create(Reply reply);
  void Join(const std::string& code, Reply reply);
  void Leave(Reply reply);
  bool SetOptions(const base::DictValue& options);
  base::CallbackListSubscription AddCallback(base::RepeatingClosure callback);

  void BookmarkModelChanged() override;
  void BookmarkModelLoaded(bool ids_reassigned) override;
  void BookmarkModelBeingDeleted() override;
  void OnProfileWillBeDestroyed(Profile* profile) override;

 private:
  PrefService* prefs() const;
  bool Wants(const std::string& kind) const;
  void OnEncryptorReady(scoped_refptr<os_crypt_async::Encryptor> encryptor);
  void Ask(const std::string& command, base::DictValue details, Reply reply);
  void OnCode(bool created,
              Reply reply,
              const std::string& problem,
              base::Value result);
  bool SaveCode();
  void Forget();
  void Begin();
  void OnBegun(const std::string& problem, base::Value result);
  void End();
  void Watch();
  void Later();
  void SendContents();
  void SendTabs();
  void OnEvent(base::DictValue event);
  void OnHelperExit();
  void Apply(const base::DictValue& changes);
  void Changed();

  raw_ptr<Profile> profile_;
  std::unique_ptr<HelperProcess> helper_;
  scoped_refptr<os_crypt_async::Encryptor> encryptor_;
  std::string code_;
  std::string device_;
  bool first_ = false;
  bool ready_ = false;
  bool begun_ = false;
  bool applying_ = false;
  bool waiting_ = false;
  std::string problem_;
  base::ListValue devices_;
  double synced_ = 0;
  PrefChangeRegistrar registrar_;
  base::ScopedObservation<bookmarks::BookmarkModel,
                          bookmarks::BookmarkModelObserver>
      bookmarks_{this};
  base::ScopedObservation<Profile, ProfileObserver> profile_observation_{this};
  base::OneShotTimer later_;
  base::OneShotTimer restart_;
  base::RepeatingTimer tabs_;
  base::RepeatingClosureList callbacks_;
  base::WeakPtrFactory<SyncService> weak_factory_{this};
};

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_SYNC_SERVICE_H_
