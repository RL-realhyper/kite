#include "chrome/browser/kite/sync_service.h"

#include <array>
#include <optional>
#include <string_view>
#include <utility>

#include "base/auto_reset.h"
#include "base/files/file_path.h"
#include "base/functional/bind.h"
#include "base/functional/callback_helpers.h"
#include "base/json/json_reader.h"
#include "base/json/json_writer.h"
#include "base/location.h"
#include "base/strings/utf_string_conversions.h"
#include "base/time/time.h"
#include "build/build_config.h"
#include "chrome/browser/bookmarks/bookmark_model_factory.h"
#include "chrome/browser/kite/sync_bookmarks.h"
#include "chrome/browser/ui/tab_contents/tab_contents_iterator.h"
#include "components/prefs/pref_registry_simple.h"
#include "components/prefs/pref_service.h"
#include "components/tabs/public/tab_interface.h"
#include "content/public/browser/web_contents.h"
#include "url/gurl.h"

#if BUILDFLAG(IS_ANDROID)
#include "base/system/sys_info.h"
#include "chrome/browser/kite/android_bridge.h"
#else
#include "chrome/browser/themes/theme_service.h"
#include "chrome/browser/themes/theme_service_factory.h"
#include "net/base/network_interfaces.h"
#include "third_party/skia/include/core/SkColor.h"
#endif

namespace kite {

namespace {

constexpr char kSecretPref[] = "kite.sync.secret";
constexpr char kOptionsPref[] = "kite.sync.options";
constexpr char kServiceKey[] = "kite-sync-service";
constexpr char kSchemePref[] = "browser.theme.color_scheme2";
constexpr char kColorPref[] = "browser.theme.user_color2";
constexpr char kFontPref[] = "webkit.webprefs.default_font_size";
constexpr size_t kLargestLook = 64 * 1024;
constexpr base::TimeDelta kSettle = base::Milliseconds(1500);
constexpr base::TimeDelta kRestart = base::Seconds(5);
constexpr base::TimeDelta kTabsEvery = base::Minutes(1);

constexpr auto kSyncedPrefs = std::to_array<const char*>({
    "bookmark_bar.show_on_all_tabs",
    "browser.show_home_button",
    kSchemePref,
    kColorPref,
    "enable_do_not_track",
    "https_only_mode_enabled",
    "kite.clean_links",
    "kite.fingerprinting_protection",
    "kite.ui",
    "profile.cookie_controls_mode",
    "search.suggest_enabled",
    kFontPref,
});

constexpr char kSystemName[] =
#if BUILDFLAG(IS_WIN)
    "Windows";
#elif BUILDFLAG(IS_MAC)
    "macOS";
#elif BUILDFLAG(IS_ANDROID)
    "Android";
#else
    "Linux";
#endif

#if BUILDFLAG(IS_ANDROID)
constexpr bool kSharesFolders = false;

std::string DeviceName() {
  return base::SysInfo::HardwareModelName();
}

void LookNearby(bool wanted) {
  SetLookingNearby(wanted);
}

bool ChangedTheme(Profile* profile,
                  std::string_view name,
                  const base::Value& value) {
  return false;
}
#else
constexpr bool kSharesFolders = true;

std::string DeviceName() {
  return net::GetHostName();
}

void LookNearby(bool wanted) {}

bool ChangedTheme(Profile* profile,
                  std::string_view name,
                  const base::Value& value) {
  ThemeService* theme = ThemeServiceFactory::GetForProfile(profile);
  if (theme && name == kSchemePref) {
    theme->SetBrowserColorScheme(
        static_cast<ThemeService::BrowserColorScheme>(value.GetInt()));
    return true;
  }
  if (theme && name == kColorPref) {
    theme->SetUserColor(static_cast<SkColor>(value.GetInt()));
    return true;
  }
  return false;
}
#endif

bool IsAcceptable(std::string_view name, const base::Value& value) {
  if (value.is_dict()) {
    std::optional<std::string> json = base::WriteJson(value);
    return json && json->size() <= kLargestLook;
  }
  if (!value.is_int() || name == kColorPref) {
    return value.is_bool() || value.is_int();
  }
  const int number = value.GetInt();
  return name == kFontPref ? number >= 9 && number <= 72
                           : number >= 0 && number <= 2;
}

base::DictValue DefaultOptions() {
  base::DictValue options;
  options.Set("folder", "");
  options.Set("nearby", true);
  options.Set("bookmarks", true);
  options.Set("settings", true);
  options.Set("tabs", true);
  return options;
}

}  // namespace

SyncService* SyncService::For(Profile* profile) {
  if (!profile->IsRegularProfile()) {
    return nullptr;
  }
  if (!profile->GetUserData(kServiceKey)) {
    profile->SetUserData(kServiceKey, std::make_unique<SyncService>(profile));
  }
  return static_cast<SyncService*>(profile->GetUserData(kServiceKey));
}

void SyncService::RegisterPrefs(PrefRegistrySimple* registry) {
  registry->RegisterStringPref(kSecretPref, std::string());
  registry->RegisterDictionaryPref(kOptionsPref, DefaultOptions());
}

SyncService::SyncService(Profile* profile) : profile_(profile) {
  profile_observation_.Observe(profile);
  secrets_.Prepare(base::BindOnce(&SyncService::OnSecretsReady,
                                  weak_factory_.GetWeakPtr()));
}

SyncService::~SyncService() = default;

PrefService* SyncService::prefs() const {
  return profile_->GetPrefs();
}

bool SyncService::Wants(const std::string& kind) const {
  return prefs()->GetDict(kOptionsPref).FindBool(kind).value_or(true);
}

void SyncService::OnProfileWillBeDestroyed(Profile* profile) {
  weak_factory_.InvalidateWeakPtrs();
  End();
  ready_ = false;
  profile_observation_.Reset();
  profile_ = nullptr;
}

void SyncService::OnSecretsReady() {
  ready_ = true;
  if (const std::optional<std::string> opened =
          secrets_.Open(prefs()->GetString(kSecretPref))) {
    std::optional<base::DictValue> saved =
        base::JSONReader::ReadDict(*opened, base::JSON_PARSE_RFC);
    const std::string* code = saved ? saved->FindString("code") : nullptr;
    const std::string* device = saved ? saved->FindString("device") : nullptr;
    if (code && device) {
      code_ = *code;
      device_ = *device;
      first_ = saved->FindBool("first").value_or(false);
      Begin();
    }
  }
  Changed();
}

bool SyncService::SaveCode() {
  base::DictValue saved;
  saved.Set("code", code_);
  saved.Set("device", device_);
  saved.Set("first", first_);
  const std::optional<std::string> opened = base::WriteJson(saved);
  const std::optional<std::string> locked =
      opened ? secrets_.Lock(*opened) : std::nullopt;
  if (!locked) {
    return false;
  }
  prefs()->SetString(kSecretPref, *locked);
  prefs()->CommitPendingWrite();
  return true;
}

void SyncService::Forget() {
  code_.clear();
  device_.clear();
  first_ = false;
  waiting_ = false;
  problem_.clear();
  devices_.clear();
  synced_ = 0;
  prefs()->ClearPref(kSecretPref);
  prefs()->CommitPendingWrite();
}

void SyncService::Ask(const std::string& command,
                      base::DictValue details,
                      Reply reply) {
  if (!helper_) {
    helper_ = std::make_unique<HelperProcess>(
        "kite-sync",
        base::BindRepeating(&SyncService::OnEvent, weak_factory_.GetWeakPtr()),
        base::BindOnce(&SyncService::OnHelperExit, weak_factory_.GetWeakPtr()));
  }
  helper_->Ask(command, std::move(details), std::move(reply));
}

void SyncService::Create(Reply reply) {
  if (!ready_ || !code_.empty()) {
    std::move(reply).Run(kHelperProblem, base::Value());
    return;
  }
  Ask("create", base::DictValue(),
      base::BindOnce(&SyncService::OnCode, weak_factory_.GetWeakPtr(), true,
                     std::move(reply)));
}

void SyncService::Join(const std::string& code, Reply reply) {
  if (!ready_ || !code_.empty() || code.size() > 400) {
    std::move(reply).Run(code.size() > 400 ? "wrong_code" : kHelperProblem,
                         base::Value());
    return;
  }
  base::DictValue details;
  details.Set("code", code);
  Ask("join", std::move(details),
      base::BindOnce(&SyncService::OnCode, weak_factory_.GetWeakPtr(), false,
                     std::move(reply)));
}

void SyncService::OnCode(bool created,
                         Reply reply,
                         const std::string& problem,
                         base::Value result) {
  const std::string* code =
      result.is_dict() ? result.GetDict().FindString("code") : nullptr;
  const std::string* device =
      result.is_dict() ? result.GetDict().FindString("device") : nullptr;
  if (!problem.empty() || !code || !device) {
    helper_.reset();
    std::move(reply).Run(problem.empty() ? kHelperProblem : problem,
                         base::Value());
    return;
  }
  code_ = *code;
  device_ = *device;
  first_ = created;
  if (!SaveCode()) {
    Forget();
    std::move(reply).Run("store_problem", base::Value());
    return;
  }
  Begin();
  Changed();
  std::move(reply).Run(std::string(), base::Value());
}

void SyncService::Begin() {
  const base::DictValue& options = prefs()->GetDict(kOptionsPref);
  const std::string* folder = options.FindString("folder");
  base::DictValue setup;
  setup.Set("code", code_);
  setup.Set("device", device_);
  setup.Set("name", DeviceName());
  setup.Set("system", kSystemName);
  setup.Set("joined", first_);
  setup.Set("store", profile_->GetPath()
                         .AppendASCII("Kite Sync")
                         .AppendASCII("store")
                         .AsUTF8Unsafe());
  setup.Set("folder", folder ? *folder : std::string());
  const bool nearby = options.FindBool("nearby").value_or(true);
  setup.Set("nearby", nearby);
  LookNearby(nearby);
  base::DictValue details;
  details.Set("setup", std::move(setup));
  begun_ = false;
  Ask("start", std::move(details),
      base::BindOnce(&SyncService::OnBegun, weak_factory_.GetWeakPtr()));
}

void SyncService::OnBegun(const std::string& problem, base::Value result) {
  problem_ = problem;
  if (problem.empty()) {
    begun_ = true;
    Watch();
    SendContents();
    SendTabs();
  }
  Changed();
}

void SyncService::Watch() {
  registrar_.Reset();
  registrar_.Init(prefs());
  for (const char* name : kSyncedPrefs) {
    if (prefs()->FindPreference(name)) {
      registrar_.Add(name, base::BindRepeating(&SyncService::Later,
                                               base::Unretained(this)));
    }
  }
  bookmarks_.Reset();
  if (bookmarks::BookmarkModel* model =
          BookmarkModelFactory::GetForBrowserContext(profile_)) {
    bookmarks_.Observe(model);
  }
  tabs_.Start(FROM_HERE, kTabsEvery,
              base::BindRepeating(&SyncService::SendTabs,
                                  base::Unretained(this)));
}

void SyncService::End() {
  LookNearby(false);
  begun_ = false;
  later_.Stop();
  restart_.Stop();
  tabs_.Stop();
  registrar_.Reset();
  bookmarks_.Reset();
  helper_.reset();
}

void SyncService::BookmarkModelChanged() {
  Later();
}

void SyncService::BookmarkModelLoaded(bool ids_reassigned) {
  SendContents();
}

void SyncService::BookmarkModelBeingDeleted() {
  bookmarks_.Reset();
}

void SyncService::Later() {
  if (begun_ && !applying_) {
    later_.Start(FROM_HERE, kSettle,
                 base::BindOnce(&SyncService::SendContents,
                                base::Unretained(this)));
  }
}

void SyncService::SendContents() {
  bookmarks::BookmarkModel* model = bookmarks_.GetSource();
  if (!begun_ || !model || !model->loaded()) {
    return;
  }
  base::DictValue contents;
  if (Wants("bookmarks")) {
    BookmarkContents read = ReadBookmarks(model);
    contents.Set("bookmarks", std::move(read.bookmarks));
    contents.Set("order", std::move(read.order));
  }
  if (Wants("settings")) {
    base::DictValue settings;
    for (const char* name : kSyncedPrefs) {
      if (prefs()->FindPreference(name)) {
        settings.Set(name, prefs()->GetValue(name).Clone());
      }
    }
    contents.Set("settings", std::move(settings));
  }
  base::DictValue details;
  details.Set("contents", std::move(contents));
  Ask("snapshot", std::move(details), base::DoNothing());
}

void SyncService::SendTabs() {
  if (!begun_) {
    return;
  }
  base::ListValue open;
  if (Wants("tabs")) {
    tabs::ForEachTabInterface([this, &open](tabs::TabInterface* tab) {
      content::WebContents* contents = tab->GetContents();
      if (!contents) {
        return true;
      }
      const GURL& url = contents->GetLastCommittedURL();
      if (contents->GetBrowserContext() == profile_ &&
          url.SchemeIsHTTPOrHTTPS()) {
        base::DictValue item;
        item.Set("title", base::UTF16ToUTF8(contents->GetTitle()));
        item.Set("url", url.spec());
        open.Append(std::move(item));
      }
      return true;
    });
  }
  base::DictValue details;
  details.Set("tabs", std::move(open));
  Ask("tabs", std::move(details), base::DoNothing());
}

void SyncService::OnEvent(base::DictValue event) {
  const base::DictValue* news = event.FindDict("event");
  if (!news) {
    return;
  }
  if (const base::DictValue* changes = news->FindDict("changes")) {
    Apply(*changes);
  }
  if (const base::ListValue* devices = news->FindList("devices")) {
    devices_ = devices->Clone();
    waiting_ = news->FindBool("waiting").value_or(false);
    synced_ = news->FindDouble("synced").value_or(synced_);
    if (const std::string* problem = news->FindString("problem")) {
      problem_ = *problem;
    }
    Changed();
  }
}

void SyncService::Apply(const base::DictValue& changes) {
  bool changed = false;
  {
    base::AutoReset<bool> applying(&applying_, true);
    bookmarks::BookmarkModel* model = bookmarks_.GetSource();
    if (Wants("bookmarks") && model && model->loaded()) {
      changed = ApplyBookmarks(model, changes.FindDict("bookmarks"),
                               changes.FindDict("order"));
    }
    const base::DictValue* settings = changes.FindDict("settings");
    for (const char* name : kSyncedPrefs) {
      const base::Value* value = settings ? settings->Find(name) : nullptr;
      const PrefService::Preference* pref = prefs()->FindPreference(name);
      if (!Wants("settings") || !value || !pref ||
          !pref->IsUserModifiable() || pref->GetType() != value->type() ||
          !IsAcceptable(name, *value) || *pref->GetValue() == *value) {
        continue;
      }
      if (!ChangedTheme(profile_, name, *value)) {
        prefs()->Set(name, *value);
      }
      changed = true;
    }
  }
  if (changed) {
    SendContents();
  }
}

void SyncService::OnHelperExit() {
  End();
  if (code_.empty()) {
    return;
  }
  problem_ = kHelperProblem;
  restart_.Start(FROM_HERE, kRestart,
                 base::BindOnce(&SyncService::Begin, base::Unretained(this)));
  Changed();
}

bool SyncService::SetOptions(const base::DictValue& options) {
  base::DictValue chosen = prefs()->GetDict(kOptionsPref).Clone();
  for (const auto [name, value] : options) {
    const base::Value* known = chosen.Find(name);
    if (!known || known->type() != value.type()) {
      return false;
    }
    chosen.Set(name, value.Clone());
  }
  prefs()->SetDict(kOptionsPref, std::move(chosen));
  if (!code_.empty()) {
    Begin();
  }
  Changed();
  return true;
}

void SyncService::Leave(Reply reply) {
  if (code_.empty()) {
    std::move(reply).Run(std::string(), base::Value());
    return;
  }
  Ask("leave", base::DictValue(),
      base::BindOnce(
          [](base::WeakPtr<SyncService> self, Reply done,
             const std::string& problem, base::Value result) {
            if (self) {
              self->End();
              self->Forget();
              self->Changed();
            }
            std::move(done).Run(problem, base::Value());
          },
          weak_factory_.GetWeakPtr(), std::move(reply)));
}

base::DictValue SyncService::Snapshot() const {
  base::DictValue result;
  result.Set("ready", ready_);
  result.Set("on", !code_.empty());
  result.Set("waiting", waiting_);
  result.Set("problem", problem_);
  result.Set("synced", synced_);
  result.Set("folders", kSharesFolders);
  result.Set("devices", devices_.Clone());
  result.Set("options", prefs()->GetDict(kOptionsPref).Clone());
  return result;
}

base::CallbackListSubscription SyncService::AddCallback(
    base::RepeatingClosure callback) {
  return callbacks_.Add(std::move(callback));
}

void SyncService::Changed() {
  callbacks_.Notify();
}

}  // namespace kite
