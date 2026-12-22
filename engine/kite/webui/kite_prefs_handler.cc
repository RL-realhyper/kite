#include "chrome/browser/ui/webui/kite/kite_prefs_handler.h"

#include <algorithm>
#include <array>
#include <limits>
#include <optional>
#include <string>
#include <string_view>
#include <utility>

#include "base/functional/bind.h"
#include "base/json/json_writer.h"
#include "build/build_config.h"
#include "chrome/browser/browser_process.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/search_engines/template_url_service_factory.h"
#include "components/prefs/pref_service.h"
#include "components/search_engines/template_url.h"
#include "components/search_engines/template_url_service.h"
#include "components/subresource_filter/content/browser/kite_blocked_count.h"
#include "content/public/browser/web_ui.h"

#if !BUILDFLAG(IS_ANDROID)
#include "chrome/browser/themes/theme_service.h"
#include "chrome/browser/themes/theme_service_factory.h"
#endif

namespace {

constexpr size_t kMaxKiteUiBytes = 64 * 1024;

constexpr auto kNativePrefs = std::to_array<std::string_view>({
    "autofill.credit_card_enabled",
    "autofill.profile_enabled",
    "bookmark_bar.show_on_all_tabs",
    "browser.enable_spellchecking",
    "browser.show_home_button",
    "browser.theme.color_scheme2",
    "browser.theme.user_color2",
    "credentials_enable_autosignin",
    "credentials_enable_service",
    "download.prompt_for_download",
    "enable_do_not_track",
    "https_only_mode_enabled",
    "kite.clean_links",
    "kite.fingerprinting_protection",
    "kite.group_tabs",
    "kite.hide_tab_sidebar",
    "kite.translate_automatically",
    "kite.updates.install",
    "kite.updates.tell",
    "net.network_prediction_options",
    "performance_tuning.high_efficiency_mode.state",
    "profile.cookie_controls_mode",
    "search.suggest_enabled",
    "session.restore_on_startup",
    "settings.a11y.caretbrowsing.enabled",
    "settings.a11y.focus_highlight",
    "translate.enabled",
    "vertical_tabs.enabled",
    "vertical_tabs.expand_on_hover",
    "webkit.webprefs.default_font_size",
    "webrtc.ip_handling_policy",
});

constexpr auto kWebRtcPolicies = std::to_array<std::string_view>({
    "default",
    "default_public_and_private_interfaces",
    "default_public_interface_only",
    "disable_non_proxied_udp",
});

struct IntegerRule {
  std::string_view name;
  int min;
  int max;
  int skipped;
};

constexpr auto kIntegerRules = std::to_array<IntegerRule>({
    {"browser.theme.color_scheme2", 0, 2, -1},
    {"browser.theme.user_color2", std::numeric_limits<int>::min(),
     std::numeric_limits<int>::max(), 0},
    {"net.network_prediction_options", 0, 3, 1},
    {"performance_tuning.high_efficiency_mode.state", 0, 2, 1},
    {"profile.cookie_controls_mode", 0, 2, -1},
    {"session.restore_on_startup", 1, 5, 2},
    {"webkit.webprefs.default_font_size", 9, 72, -1},
});

bool IsNativePref(std::string_view name) {
  return std::ranges::find(kNativePrefs, name) != kNativePrefs.end();
}

bool ChangedTheme(Profile* profile,
                  const std::string& name,
                  const base::Value& value) {
#if !BUILDFLAG(IS_ANDROID)
  ThemeService* theme = ThemeServiceFactory::GetForProfile(profile);
  if (theme && name == "browser.theme.color_scheme2") {
    theme->SetBrowserColorScheme(
        static_cast<ThemeService::BrowserColorScheme>(value.GetInt()));
    return true;
  }
  if (theme && name == "browser.theme.user_color2") {
    theme->SetUserColor(static_cast<SkColor>(value.GetInt()));
    return true;
  }
#endif
  return false;
}

bool AcceptsInteger(std::string_view name, int value) {
  for (const IntegerRule& rule : kIntegerRules) {
    if (rule.name == name) {
      if (name == "session.restore_on_startup") {
        return value == 1 || value == 4 || value == 5;
      }
      return value >= rule.min && value <= rule.max && value != rule.skipped;
    }
  }
  return false;
}

}  // namespace

KitePrefsHandler::KitePrefsHandler() = default;

KitePrefsHandler::~KitePrefsHandler() = default;

Profile* KitePrefsHandler::profile() {
  return Profile::FromWebUI(web_ui());
}

PrefService* KitePrefsHandler::prefs() {
  return profile()->GetPrefs();
}

PrefService* KitePrefsHandler::ServiceFor(std::string_view name) {
  if (prefs()->FindPreference(name)) {
    return prefs();
  }
  PrefService* local_state = g_browser_process->local_state();
  if (local_state && local_state->FindPreference(name)) {
    return local_state;
  }
  return nullptr;
}

void KitePrefsHandler::RegisterMessages() {
  web_ui()->RegisterMessageCallback(
      "kiteGetPrefs", base::BindRepeating(&KitePrefsHandler::HandleGetPrefs,
                                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteGetBlockedWeek",
      base::BindRepeating(&KitePrefsHandler::HandleGetBlockedWeek,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteSetPref", base::BindRepeating(&KitePrefsHandler::HandleSetPref,
                                         base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteSetKitePrefs",
      base::BindRepeating(&KitePrefsHandler::HandleSetKitePrefs,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteGetSearchEngines",
      base::BindRepeating(&KitePrefsHandler::HandleGetSearchEngines,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteSetSearchEngine",
      base::BindRepeating(&KitePrefsHandler::HandleSetSearchEngine,
                          base::Unretained(this)));
}

void KitePrefsHandler::HandleGetBlockedWeek(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  ResolveJavascriptCallback(
      args[0], subresource_filter::KiteBlockedCount::ThisWeek(prefs()));
}

void KitePrefsHandler::OnJavascriptAllowed() {
  registrar_.Reset();
  local_registrar_.Reset();
  registrar_.Init(prefs());
  PrefService* local_state = g_browser_process->local_state();
  if (local_state) {
    local_registrar_.Init(local_state);
  }
  for (std::string_view name : kNativePrefs) {
    PrefService* service = ServiceFor(name);
    PrefChangeRegistrar* registrar = nullptr;
    if (service == prefs()) {
      registrar = &registrar_;
    } else if (service && service == local_state) {
      registrar = &local_registrar_;
    }
    if (registrar) {
      registrar->Add(name, base::BindRepeating(&KitePrefsHandler::OnPrefChanged,
                                               base::Unretained(this)));
    }
  }
  registrar_.Add(kKiteUiPrefName,
                 base::BindRepeating(&KitePrefsHandler::OnPrefChanged,
                                     base::Unretained(this)));
}

void KitePrefsHandler::OnJavascriptDisallowed() {
  registrar_.Reset();
  local_registrar_.Reset();
}

base::DictValue KitePrefsHandler::Snapshot() {
  base::DictValue native;
  for (std::string_view name : kNativePrefs) {
    PrefService* service = ServiceFor(name);
    const PrefService::Preference* pref =
        service ? service->FindPreference(name) : nullptr;
    if (!pref) {
      continue;
    }
    base::DictValue entry;
    entry.Set("value", pref->GetValue()->Clone());
    entry.Set("editable", pref->IsUserModifiable());
    native.Set(name, std::move(entry));
  }
  base::DictValue result;
  result.Set("native", std::move(native));
  result.Set("kite", prefs()->GetDict(kKiteUiPrefName).Clone());
  return result;
}

bool KitePrefsHandler::AcceptsValue(const std::string& name,
                                    const base::Value& value) {
  if (!IsNativePref(name)) {
    return false;
  }
  PrefService* service = ServiceFor(name);
  const PrefService::Preference* pref =
      service ? service->FindPreference(name) : nullptr;
  if (!pref || !pref->IsUserModifiable() || pref->GetType() != value.type()) {
    return false;
  }
  if (value.is_int()) {
    return AcceptsInteger(name, value.GetInt());
  }
  if (value.is_string()) {
    return name == "webrtc.ip_handling_policy" &&
           std::ranges::find(kWebRtcPolicies, value.GetString()) !=
               kWebRtcPolicies.end();
  }
  return value.is_bool();
}

void KitePrefsHandler::HandleGetPrefs(const base::ListValue& args) {
  if (args.size() != 1 || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KitePrefsHandler::HandleSetPref(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  if (args.size() != 3 || !args[1].is_string() ||
      !AcceptsValue(args[1].GetString(), args[2])) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  const std::string& name = args[1].GetString();
  if (!ChangedTheme(profile(), name, args[2])) {
    ServiceFor(name)->Set(name, args[2].Clone());
  }
  ResolveJavascriptCallback(args[0], base::Value(true));
}

void KitePrefsHandler::HandleSetKitePrefs(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  if (args.size() != 2 || !args[1].is_dict()) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  std::optional<std::string> json = base::WriteJson(args[1]);
  if (!json || json->size() > kMaxKiteUiBytes) {
    RejectJavascriptCallback(args[0], base::Value("too large"));
    return;
  }
  prefs()->SetDict(kKiteUiPrefName, args[1].GetDict().Clone());
  ResolveJavascriptCallback(args[0], base::Value(true));
}

base::ListValue KitePrefsHandler::SearchEngines() {
  base::ListValue list;
  TemplateURLService* service =
      TemplateURLServiceFactory::GetForProfile(profile());
  if (!service) {
    return list;
  }
  if (!service->loaded()) {
    service->Load();
    return list;
  }
  const TemplateURL* current = service->GetDefaultSearchProvider();
  for (TemplateURL* url : service->GetTemplateURLs()) {
    if (url->type() != TemplateURL::NORMAL) {
      continue;
    }
    if (url->prepopulate_id() == 0 && url != current) {
      continue;
    }
    base::DictValue entry;
    entry.Set("id", url->sync_guid());
    entry.Set("name", url->short_name());
    entry.Set("keyword", url->keyword());
    entry.Set("isDefault", url == current);
    entry.Set("canMakeDefault", service->CanMakeDefault(url));
    list.Append(std::move(entry));
  }
  return list;
}

void KitePrefsHandler::HandleGetSearchEngines(const base::ListValue& args) {
  if (args.size() != 1 || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  ResolveJavascriptCallback(args[0], SearchEngines());
}

void KitePrefsHandler::HandleSetSearchEngine(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  TemplateURLService* service =
      TemplateURLServiceFactory::GetForProfile(profile());
  TemplateURL* url = nullptr;
  if (service && service->loaded() && args.size() == 2 && args[1].is_string()) {
    url = service->GetTemplateURLForGUID(args[1].GetString());
  }
  if (!url || url->type() != TemplateURL::NORMAL ||
      !service->CanMakeDefault(url)) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  service->SetUserSelectedDefaultSearchProvider(url);
  ResolveJavascriptCallback(args[0], SearchEngines());
}

void KitePrefsHandler::OnPrefChanged() {
  FireWebUIListener("kite-prefs-changed", Snapshot());
}
