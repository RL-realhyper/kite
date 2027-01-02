#include "chrome/browser/kite/update_service.h"

#include <string_view>
#include <utility>

#include "base/files/file_util.h"
#include "base/functional/bind.h"
#include "base/functional/callback_helpers.h"
#include "base/location.h"
#include "base/process/process_handle.h"
#include "base/strings/strcat.h"
#include "base/strings/utf_string_conversions.h"
#include "base/task/sequenced_task_runner.h"
#include "base/task/thread_pool.h"
#include "base/time/time.h"
#include "chrome/browser/browser_process.h"
#include "chrome/browser/kite/kite_version.h"
#include "chrome/browser/net/system_network_context_manager.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/profiles/profile_manager.h"
#include "components/prefs/pref_registry_simple.h"
#include "components/prefs/pref_service.h"
#include "net/base/load_flags.h"
#include "net/traffic_annotation/network_traffic_annotation.h"
#include "services/network/public/cpp/resource_request.h"
#include "services/network/public/cpp/shared_url_loader_factory.h"
#include "services/network/public/cpp/simple_url_loader.h"
#include "services/network/public/mojom/fetch_api.mojom.h"
#include "url/gurl.h"

#if BUILDFLAG(IS_ANDROID)
#include "base/base_paths.h"
#include "base/path_service.h"
#include "chrome/browser/kite/android_bridge.h"
#else
#include "chrome/browser/lifetime/application_lifetime.h"
#include "chrome/browser/ui/browser_window/public/browser_window_interface.h"
#include "chrome/browser/ui/browser_window/public/browser_window_interface_iterator.h"
#include "chrome/browser/ui/singleton_tabs.h"
#include "chrome/browser/ui/toasts/api/toast_id.h"
#include "chrome/browser/ui/toasts/toast_controller.h"
#endif

namespace kite {

namespace {

constexpr char kCheckedPrefName[] = "kite.updates.checked";
constexpr char kFetchedPrefName[] = "kite.updates.fetched";
constexpr char kFetchedAtPrefName[] = "kite.updates.fetched_at";
constexpr char kTellPrefName[] = "kite.updates.tell";
constexpr char kInstallPrefName[] = "kite.updates.install";
constexpr char kNewsPrefName[] = "kite.updates.news";
constexpr char kSeenPrefName[] = "kite.updates.seen";
constexpr char kRemindedPrefName[] = "kite.updates.reminded";
constexpr char kSite[] = "https://getkite.pages.dev/";
constexpr size_t kMaxList = 256 * 1024;
#if BUILDFLAG(IS_ANDROID)
constexpr char kAsksFirst[] = "confirm";
#else
constexpr char kAsksFirst[] = "password";
#endif
constexpr base::TimeDelta kFirstCheck = base::Minutes(2);
constexpr base::TimeDelta kBetweenLooks = base::Minutes(15);
constexpr base::TimeDelta kBetweenChecks = base::Hours(1);
constexpr base::TimeDelta kBetweenSameDownloads = base::Hours(24);
constexpr base::TimeDelta kBetweenReminders = base::Hours(24);
constexpr base::TimeDelta kBetweenNewsTries = base::Seconds(3);
#if BUILDFLAG(IS_ANDROID)
constexpr base::TimeDelta kBetweenProgress = base::Seconds(1);
#endif

constexpr net::NetworkTrafficAnnotationTag kTraffic =
    net::DefineNetworkTrafficAnnotation("kite_updates", R"(
      semantics {
        sender: "Kite updates"
        description:
          "Reads the signed list of Kite versions from Kite's website and "
          "downloads the new version from GitHub."
        trigger: "Once an hour, or when the user checks for updates."
        data: "None."
        destination: WEBSITE
      }
      policy {
        cookies_allowed: NO
        setting: "Settings, System, Updates."
        policy_exception_justification: "Not implemented."
      })");

bool Wants(const char* name) {
  Profile* profile = ProfileManager::GetLastUsedProfileIfLoaded();
  return profile && profile->GetPrefs()->GetBoolean(name);
}

bool IsRecent(const char* name, base::TimeDelta limit) {
  const base::TimeDelta since =
      base::Time::Now() - g_browser_process->local_state()->GetTime(name);
  return since >= base::TimeDelta() && since < limit;
}

bool WasJustFetched(const std::string& version) {
  return g_browser_process->local_state()->GetString(kFetchedPrefName) ==
             version &&
         IsRecent(kFetchedAtPrefName, kBetweenSameDownloads);
}

std::unique_ptr<network::SimpleURLLoader> LoaderFor(const GURL& address) {
  auto request = std::make_unique<network::ResourceRequest>();
  request->url = address;
  request->credentials_mode = network::mojom::CredentialsMode::kOmit;
  request->load_flags = net::LOAD_BYPASS_CACHE | net::LOAD_DISABLE_CACHE;
  return network::SimpleURLLoader::Create(std::move(request), kTraffic);
}

scoped_refptr<network::SharedURLLoaderFactory> Network() {
  return g_browser_process->system_network_context_manager()
      ->GetSharedURLLoaderFactory();
}

void DeleteLater(const base::FilePath& file) {
  base::ThreadPool::PostTask(
      FROM_HERE, {base::MayBlock(), base::TaskPriority::BEST_EFFORT},
      base::BindOnce(base::IgnoreResult(&base::DeleteFile), file));
}

bool IsTestVersion() {
  return std::string_view(kKiteVersion).find('-') != std::string_view::npos;
}

bool WasUsedBefore() {
  const PrefService* state = g_browser_process->local_state();
#if BUILDFLAG(IS_ANDROID)
  if (WasAppUpdated()) {
    return true;
  }
#endif
  return !state->GetString(kSeenPrefName).empty() ||
         !state->GetTime(kCheckedPrefName).is_null() ||
         !state->GetTime(kFetchedAtPrefName).is_null();
}

bool OpenNews() {
#if BUILDFLAG(IS_ANDROID)
  return ShowWhatsNew();
#else
  BrowserWindowInterface* browser =
      GetLastActiveBrowserWindowInterfaceWithAnyProfile();
  if (!browser ||
      browser->GetType() != BrowserWindowInterface::Type::TYPE_NORMAL ||
      browser->GetProfile()->IsOffTheRecord()) {
    return false;
  }
  ShowSingletonTabOverwritingNTP(browser, GURL("chrome://kite/whats-new"));
  return true;
#endif
}

bool ShowReminder(const std::string& version, bool is_ready) {
#if BUILDFLAG(IS_ANDROID)
  return RemindOfUpdate(version);
#else
  BrowserWindowInterface* browser =
      GetLastActiveBrowserWindowInterfaceWithAnyProfile();
  ToastController* toasts = browser ? ToastController::From(browser) : nullptr;
  if (!toasts) {
    return false;
  }
  ToastParams message(ToastId::kLinkCopied);
  message.body_string_override = base::StrCat(
      {u"Kite ", base::UTF8ToUTF16(version),
       is_ready ? u" is ready. Close Kite and open it again to use it."
                : u" is out. You can get it in Settings, under About."});
  return toasts->MaybeShowToast(std::move(message));
#endif
}

#if BUILDFLAG(IS_ANDROID)
base::FilePath DownloadedFile() {
  base::FilePath folder;
  base::PathService::Get(base::DIR_CACHE, &folder);
  return folder.Append("kite-update.apk");
}
#endif

}  // namespace

UpdateService::UpdateService() = default;

UpdateService::~UpdateService() = default;

UpdateService& UpdateService::Get() {
  static base::NoDestructor<UpdateService> service;
  return *service;
}

void UpdateService::RegisterPrefs(PrefRegistrySimple* registry) {
  registry->RegisterTimePref(kCheckedPrefName, base::Time());
  registry->RegisterStringPref(kFetchedPrefName, std::string());
  registry->RegisterTimePref(kFetchedAtPrefName, base::Time());
  registry->RegisterStringPref(kSeenPrefName, std::string());
  registry->RegisterTimePref(kRemindedPrefName, base::Time());
}

void UpdateService::Start() {
#if BUILDFLAG(IS_ANDROID)
  DeleteLater(DownloadedFile());
  ForgetUpdate();
#endif
  first_check_.Start(FROM_HERE, kFirstCheck,
                     base::BindOnce(&UpdateService::CheckIfDue,
                                    base::Unretained(this)));
  later_checks_.Start(FROM_HERE, kBetweenLooks,
                      base::BindRepeating(&UpdateService::CheckIfDue,
                                          base::Unretained(this)));
  PrefService* state = g_browser_process->local_state();
  if (IsTestVersion() || state->GetString(kSeenPrefName) == kKiteVersion) {
    return;
  }
  if (!WasUsedBefore()) {
    state->SetString(kSeenPrefName, kKiteVersion);
    return;
  }
  news_.Start(FROM_HERE, kBetweenNewsTries,
              base::BindRepeating(&UpdateService::ShowNews,
                                  base::Unretained(this)));
}

void UpdateService::ShowNews() {
  Profile* profile = ProfileManager::GetLastUsedProfileIfLoaded();
  if (!profile || (Wants(kNewsPrefName) && !OpenNews())) {
    return;
  }
  news_.Stop();
  g_browser_process->local_state()->SetString(kSeenPrefName, kKiteVersion);
}

base::CallbackListSubscription UpdateService::AddCallback(
    base::RepeatingClosure callback) {
  return callbacks_.Add(std::move(callback));
}

bool UpdateService::IsOffering() const {
  return state_ == "available" || state_ == kAsksFirst;
}

base::DictValue UpdateService::Snapshot() const {
  base::DictValue result;
  result.Set("state", state_);
  result.Set("problem", problem_);
  result.Set("current", kKiteVersion);
  result.Set("version", version_);
  result.Set("percent", percent_);
  return result;
}

void UpdateService::SetState(const std::string& state,
                             const std::string& problem) {
  state_ = state;
  problem_ = problem;
  callbacks_.Notify();
}

void UpdateService::Fail(const std::string& problem) {
  reading_ = false;
  if (staged_.empty()) {
    if (!quiet_) {
      SetState("problem", problem);
    }
  } else if (wanted_) {
    InstallStaged();
  } else {
    SetState(password_ ? kAsksFirst : "ready");
  }
}

bool UpdateService::IsBusy() const {
  return reading_ || state_ == "checking" || state_ == "downloading" ||
         state_ == "installing" || state_ == "installed";
}

void UpdateService::RemindIfDue() {
  const bool is_ready = state_ == "ready" || state_ == "installed";
  if (!quiet_ || !(is_ready || IsOffering()) || !Wants(kTellPrefName) ||
      IsRecent(kRemindedPrefName, kBetweenReminders)) {
    return;
  }
  if (ShowReminder(version_, is_ready)) {
    g_browser_process->local_state()->SetTime(kRemindedPrefName,
                                              base::Time::Now());
  }
}

void UpdateService::CheckIfDue() {
  RemindIfDue();
  const bool looked_lately =
      !looked_.is_null() && base::TimeTicks::Now() - looked_ < kBetweenChecks;
  if (IsBusy() || looked_lately || !Wants(kTellPrefName) ||
      IsRecent(kCheckedPrefName, kBetweenChecks)) {
    return;
  }
  wanted_ = false;
  quiet_ = true;
  ReadList();
}

void UpdateService::Check() {
  if (reading_ || !IsBusy()) {
    wanted_ = false;
    ReadListNow();
  }
}

void UpdateService::ReadListNow() {
  quiet_ = false;
  SetState("checking");
  if (!reading_) {
    ReadList();
  }
}

void UpdateService::Fetch(
    const GURL& address,
    base::OnceCallback<void(std::optional<std::string>)> done) {
  loader_ = LoaderFor(address);
  loader_->DownloadToString(Network().get(), std::move(done), kMaxList);
}

void UpdateService::ReadList() {
  reading_ = true;
  Fetch(GURL(base::StrCat({kSite, kKiteReleaseList})),
        base::BindOnce(&UpdateService::OnList, base::Unretained(this)));
}

void UpdateService::OnList(std::optional<std::string> list) {
  if (!list) {
    Fail("offline");
    return;
  }
  list_ = *std::move(list);
  Fetch(GURL(base::StrCat({kSite, kKiteReleaseList, ".sig"})),
        base::BindOnce(&UpdateService::OnSignature, base::Unretained(this)));
}

base::DictValue UpdateService::List() const {
  base::DictValue details;
  details.Set("manifest", list_);
  details.Set("signature", signature_);
  details.Set("current", kKiteVersion);
  return details;
}

void UpdateService::OnSignature(std::optional<std::string> signature) {
  loader_.reset();
  if (!signature) {
    Fail("offline");
    return;
  }
  signature_ = *std::move(signature);
  Ask("look", List(),
      base::BindOnce(&UpdateService::OnLooked, weak_factory_.GetWeakPtr()));
}

void UpdateService::OnLooked(const std::string& problem, base::Value result) {
  CloseHelper();
  const base::DictValue* offer = result.GetIfDict();
  if (!problem.empty() || !offer) {
    Fail(problem.empty() ? kHelperProblem : problem);
    return;
  }
  reading_ = false;
  looked_ = base::TimeTicks::Now();
  const bool newer = offer->FindBool("newer").value_or(false);
  if (!BUILDFLAG(IS_ANDROID) || !newer) {
    g_browser_process->local_state()->SetTime(kCheckedPrefName,
                                              base::Time::Now());
  }
  if (!newer) {
    staged_.clear();
    SetState("current");
    return;
  }
  const std::string* version = offer->FindString("version");
  const std::string* address = offer->FindString("url");
  version_ = version ? *version : std::string();
  address_ = address ? *address : std::string();
  size_ = static_cast<int64_t>(offer->FindDouble("size").value_or(0));
  automatic_ = offer->FindBool("automatic").value_or(false);
  password_ = offer->FindBool("password").value_or(false);
  if (version_ == staged_) {
    if (wanted_) {
      InstallStaged();
    } else {
      SetState(password_ ? kAsksFirst : "ready");
    }
    return;
  }
  const bool by_itself =
      automatic_ && Wants(kInstallPrefName) && !WasJustFetched(version_);
  if (by_itself || (wanted_ && (automatic_ || password_))) {
    Download();
    return;
  }
  SetState("available", automatic_ || password_ ? "" : "by_hand");
  RemindIfDue();
}

void UpdateService::Install() {
  if (IsOffering() && (automatic_ || password_)) {
    wanted_ = true;
    ReadListNow();
  }
}

void UpdateService::InstallStaged() {
  wanted_ = false;
  if (!password_) {
    SetState("ready");
    return;
  }
  SetState("installing");
#if BUILDFLAG(IS_ANDROID)
  InstallUpdate(plan_);
#else
  base::DictValue details;
  details.Set("plan", plan_);
  Ask("password", std::move(details),
      base::BindOnce(&UpdateService::OnPassword, weak_factory_.GetWeakPtr()));
#endif
}

void UpdateService::Download() {
  const GURL address(address_);
  if (!address.SchemeIs("https") || address.GetHost() != "github.com" ||
      size_ <= 0) {
    SetState("problem", "bad_manifest");
    return;
  }
  percent_ = 0;
  staged_.clear();
  SetState("downloading");
#if BUILDFLAG(IS_ANDROID)
  if (DownloadUpdate(address_, version_)) {
    download_watch_.Start(FROM_HERE, kBetweenProgress,
                          base::BindRepeating(&UpdateService::WatchDownload,
                                              base::Unretained(this)));
    return;
  }
#endif
  loader_ = LoaderFor(address);
  loader_->SetOnDownloadProgressCallback(base::BindRepeating(
      &UpdateService::OnProgress, base::Unretained(this)));
  auto done =
      base::BindOnce(&UpdateService::OnDownloaded, base::Unretained(this));
#if BUILDFLAG(IS_ANDROID)
  loader_->DownloadToFile(Network().get(), std::move(done), DownloadedFile(),
                          size_);
#else
  loader_->DownloadToTempFile(Network().get(), std::move(done), size_);
#endif
}

#if BUILDFLAG(IS_ANDROID)
void UpdateService::WatchDownload() {
  const int percent = UpdateProgress();
  if (percent >= 0 && percent <= 100) {
    ShowPercent(percent);
    return;
  }
  download_watch_.Stop();
  OnDownloaded(percent < 0 ? base::FilePath() : base::FilePath(UpdateFile()));
}
#endif

void UpdateService::OnProgress(uint64_t received) {
  ShowPercent(static_cast<int>(received * 100 / static_cast<uint64_t>(size_)));
}

void UpdateService::ShowPercent(int percent) {
  if (percent != percent_ && percent <= 100) {
    percent_ = percent;
    callbacks_.Notify();
  }
}

void UpdateService::OnDownloaded(base::FilePath file) {
  loader_.reset();
  if (file.empty()) {
    SetState(wanted_ ? "available" : "problem", "broken_download");
    return;
  }
  g_browser_process->local_state()->SetString(kFetchedPrefName, version_);
  g_browser_process->local_state()->SetTime(kFetchedAtPrefName,
                                            base::Time::Now());
  SetState("installing");
  base::DictValue details = List();
  details.Set("file", file.AsUTF8Unsafe());
  details.Set("browser", static_cast<int>(base::GetCurrentProcId()));
  Ask("stage", std::move(details),
      base::BindOnce(&UpdateService::OnStaged, weak_factory_.GetWeakPtr(),
                     file));
}

void UpdateService::OnStaged(const base::FilePath& file,
                             const std::string& problem,
                             base::Value result) {
  const bool staged = problem.empty() && result.is_string();
  if (!BUILDFLAG(IS_ANDROID) || !staged) {
    DeleteLater(file);
  }
  CloseHelper();
  if (!staged) {
    SetState("problem", problem.empty() ? kHelperProblem : problem);
    return;
  }
  plan_ = result.GetString();
  staged_ = version_;
  if (password_ && !wanted_) {
    SetState(kAsksFirst);
  } else {
    InstallStaged();
  }
}

#if BUILDFLAG(IS_ANDROID)
void UpdateService::OnInstallEnded(bool worked) {
  if (worked) {
    SetState("installed");
  } else {
    SetState(kAsksFirst, "not_allowed");
  }
}

void UpdateService::Restart() {}
#else
void UpdateService::OnPassword(const std::string& problem, base::Value result) {
  CloseHelper();
  if (problem.empty()) {
    SetState("installed");
  } else {
    SetState("password", problem);
  }
}

void UpdateService::Restart() {
  if (state_ == "installed") {
    chrome::AttemptRestart();
  } else if (state_ == "ready") {
    base::DictValue details;
    details.Set("plan", plan_);
    Ask("relaunch", std::move(details),
        base::BindOnce(&UpdateService::OnRelaunchPlanned,
                       weak_factory_.GetWeakPtr()));
  }
}

void UpdateService::OnRelaunchPlanned(const std::string& problem,
                                      base::Value result) {
  CloseHelper();
  if (problem.empty()) {
    chrome::AttemptUserExit();
  } else {
    SetState("ready", problem);
  }
}
#endif

void UpdateService::Ask(const std::string& command,
                        base::DictValue details,
                        HelperProcess::Reply reply) {
  if (!helper_) {
    helper_ = std::make_unique<HelperProcess>(
        "kite-update", base::DoNothing(),
        base::BindOnce(&UpdateService::OnHelperExit,
                       weak_factory_.GetWeakPtr()));
  }
  helper_->Ask(command, std::move(details), std::move(reply));
}

void UpdateService::OnHelperExit() {
  helper_.reset();
}

void UpdateService::CloseHelper() {
  if (helper_) {
    base::SequencedTaskRunner::GetCurrentDefault()->DeleteSoon(
        FROM_HERE, std::move(helper_));
  }
}

}  // namespace kite
