#ifndef CHROME_BROWSER_KITE_UPDATE_SERVICE_H_
#define CHROME_BROWSER_KITE_UPDATE_SERVICE_H_

#include <cstdint>
#include <memory>
#include <optional>
#include <string>

#include "base/callback_list.h"
#include "base/files/file_path.h"
#include "base/functional/callback.h"
#include "base/memory/weak_ptr.h"
#include "base/no_destructor.h"
#include "base/timer/timer.h"
#include "base/values.h"
#include "build/build_config.h"
#include "chrome/browser/kite/helper_process.h"

class GURL;
class PrefRegistrySimple;

namespace network {
class SimpleURLLoader;
}

namespace kite {

class UpdateService {
 public:
  static UpdateService& Get();
  static void RegisterPrefs(PrefRegistrySimple* registry);

  UpdateService(const UpdateService&) = delete;
  UpdateService& operator=(const UpdateService&) = delete;

  void Start();
  void Check();
  void Install();
  void Restart();
  bool IsOffering() const;
  base::DictValue Snapshot() const;
  base::CallbackListSubscription AddCallback(base::RepeatingClosure callback);
#if BUILDFLAG(IS_ANDROID)
  void OnInstallEnded(bool worked);
#endif

 private:
  friend class base::NoDestructor<UpdateService>;

  UpdateService();
  ~UpdateService();

  bool IsBusy() const;
  void CheckIfDue();
  void RemindIfDue();
  void ShowNews();
  void ReadListNow();
  void ReadList();
  void Fail(const std::string& problem);
  void Fetch(const GURL& address,
             base::OnceCallback<void(std::optional<std::string>)> done);
  void OnList(std::optional<std::string> list);
  void OnSignature(std::optional<std::string> signature);
  void OnLooked(const std::string& problem, base::Value result);
  void Download();
  void InstallStaged();
  void OnProgress(uint64_t received);
  void ShowPercent(int percent);
#if BUILDFLAG(IS_ANDROID)
  void WatchDownload();
#endif
  void OnDownloaded(base::FilePath file);
  void OnStaged(const base::FilePath& file,
                const std::string& problem,
                base::Value result);
#if !BUILDFLAG(IS_ANDROID)
  void OnPassword(const std::string& problem, base::Value result);
  void OnRelaunchPlanned(const std::string& problem, base::Value result);
#endif
  base::DictValue List() const;
  void Ask(const std::string& command,
           base::DictValue details,
           HelperProcess::Reply reply);
  void OnHelperExit();
  void CloseHelper();
  void SetState(const std::string& state, const std::string& problem = "");

  std::unique_ptr<network::SimpleURLLoader> loader_;
  std::unique_ptr<HelperProcess> helper_;
  std::string state_ = "idle";
  std::string problem_;
  std::string list_;
  std::string signature_;
  std::string version_;
  std::string address_;
  std::string plan_;
  std::string staged_;
  int64_t size_ = 0;
  int percent_ = 0;
  bool automatic_ = false;
  bool password_ = false;
  bool wanted_ = false;
  bool quiet_ = false;
  bool reading_ = false;
  base::TimeTicks looked_;
  base::OneShotTimer first_check_;
  base::RepeatingTimer later_checks_;
  base::RepeatingTimer news_;
#if BUILDFLAG(IS_ANDROID)
  base::RepeatingTimer download_watch_;
#endif
  base::RepeatingClosureList callbacks_;
  base::WeakPtrFactory<UpdateService> weak_factory_{this};
};

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_UPDATE_SERVICE_H_
