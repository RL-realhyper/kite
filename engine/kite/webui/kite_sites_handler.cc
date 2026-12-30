#include "chrome/browser/ui/webui/kite/kite_sites_handler.h"

#include <algorithm>
#include <optional>
#include <string>
#include <utility>

#include "base/functional/bind.h"
#include "chrome/browser/content_settings/cookie_settings_factory.h"
#include "chrome/browser/content_settings/host_content_settings_map_factory.h"
#include "chrome/browser/kite/element_blocker.h"
#include "chrome/browser/kite/farbling_key.h"
#include "chrome/browser/kite/site_identity.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/common/pref_names.h"
#include "components/content_settings/core/browser/cookie_settings.h"
#include "components/content_settings/core/browser/host_content_settings_map.h"
#include "components/content_settings/core/common/content_settings.h"
#include "components/content_settings/core/common/content_settings_pattern.h"
#include "components/content_settings/core/common/content_settings_types.h"
#include "components/prefs/pref_service.h"
#include "components/prefs/scoped_user_pref_update.h"
#include "content/public/browser/web_ui.h"
#include "url/gurl.h"

namespace {

constexpr size_t kMaxRules = 500;
constexpr size_t kMaxHostLength = 253;
constexpr char kCookieModePrefName[] = "profile.cookie_controls_mode";
constexpr int kBlockOtherSitesCookies = 1;
constexpr char kCallsSite[] = "url";
constexpr char kCallsPolicy[] = "handling";
constexpr char kCallsWithPublicAddress[] = "default_public_interface_only";

std::optional<GURL> SiteFrom(const base::Value& value) {
  if (!value.is_string() || value.GetString().size() > kMaxHostLength) {
    return std::nullopt;
  }
  GURL url("https://" + value.GetString() + "/");
  if (!url.is_valid() || url.host() != value.GetString()) {
    return std::nullopt;
  }
  return url;
}

bool IsCallsRuleFor(const base::Value& entry, const std::string& host) {
  const base::DictValue* rule = entry.GetIfDict();
  const std::string* site = rule ? rule->FindString(kCallsSite) : nullptr;
  return site && *site == host;
}

bool LetsOtherSitesIn(const ContentSettingPatternSource& rule,
                      const GURL& site) {
  return rule.primary_pattern == ContentSettingsPattern::Wildcard() &&
         rule.secondary_pattern != ContentSettingsPattern::Wildcard() &&
         rule.secondary_pattern.Matches(site) &&
         rule.GetContentSetting() == CONTENT_SETTING_ALLOW;
}

}  // namespace

KiteSitesHandler::KiteSitesHandler() = default;

KiteSitesHandler::~KiteSitesHandler() = default;

Profile* KiteSitesHandler::profile() {
  return Profile::FromWebUI(web_ui());
}

HostContentSettingsMap* KiteSitesHandler::settings() {
  return HostContentSettingsMapFactory::GetForProfile(profile());
}

void KiteSitesHandler::RegisterMessages() {
  web_ui()->RegisterMessageCallback(
      "kiteGetSites", base::BindRepeating(&KiteSitesHandler::HandleGet,
                                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteSetShield", base::BindRepeating(&KiteSitesHandler::HandleSetShield,
                                           base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteSetSiteShield",
      base::BindRepeating(&KiteSitesHandler::HandleSetSiteShield,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteSetIdentity",
      base::BindRepeating(&KiteSitesHandler::HandleSetIdentity,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteGetSiteRules",
      base::BindRepeating(&KiteSitesHandler::HandleGetRules,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteSetSiteRule", base::BindRepeating(&KiteSitesHandler::HandleSetRule,
                                             base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteShowPart", base::BindRepeating(&KiteSitesHandler::HandleShowPart,
                                          base::Unretained(this)));
}

base::DictValue KiteSitesHandler::Snapshot() {
  base::ListValue allowed;
  for (const ContentSettingPatternSource& rule :
       settings()->GetSettingsForOneType(ContentSettingsType::ADS)) {
    const std::string host = rule.primary_pattern.GetHost();
    if (!host.empty() && rule.GetContentSetting() == CONTENT_SETTING_ALLOW) {
      allowed.Append(host);
    }
  }
  base::DictValue result;
  result.Set("shield",
             settings()->GetDefaultContentSetting(ContentSettingsType::ADS) !=
                 CONTENT_SETTING_ALLOW);
  result.Set("allowed", std::move(allowed));
  result.Set(
      "identities",
      profile()->GetPrefs()->GetDict(kite::kSiteIdentityPrefName).Clone());
  result.Set(
      "hidden",
      profile()->GetPrefs()->GetDict(kite::kHiddenPartsPrefName).Clone());
  return result;
}

void KiteSitesHandler::HandleGet(const base::ListValue& args) {
  if (args.size() != 1 || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KiteSitesHandler::HandleSetShield(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  if (args.size() != 2 || !args[1].is_bool() ||
      profile()->IsOffTheRecord()) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  settings()->SetDefaultContentSetting(
      ContentSettingsType::ADS,
      args[1].GetBool() ? CONTENT_SETTING_BLOCK : CONTENT_SETTING_ALLOW);
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KiteSitesHandler::HandleSetSiteShield(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  std::optional<GURL> site =
      args.size() == 3 ? SiteFrom(args[1]) : std::nullopt;
  if (!site || !args[2].is_bool()) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  settings()->SetContentSettingDefaultScope(
      *site, GURL(), ContentSettingsType::ADS,
      args[2].GetBool() ? CONTENT_SETTING_DEFAULT : CONTENT_SETTING_ALLOW);
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KiteSitesHandler::HandleSetIdentity(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  std::optional<GURL> site =
      args.size() == 4 ? SiteFrom(args[1]) : std::nullopt;
  if (!site || !args[2].is_string() || !args[3].is_string()) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  const std::string& host = args[1].GetString();
  const std::string& preset = args[2].GetString();
  const std::string& value = args[3].GetString();
  {
    ScopedDictPrefUpdate update(profile()->GetPrefs(),
                                kite::kSiteIdentityPrefName);
    if (value.empty()) {
      update->Remove(host);
    } else if (kite::IsValidUserAgent(value) && preset.size() <= 32 &&
               (update->size() < kMaxRules || update->contains(host))) {
      base::DictValue rule;
      rule.Set("preset", preset);
      rule.Set("value", value);
      update->Set(host, std::move(rule));
    } else {
      RejectJavascriptCallback(args[0], base::Value("refused"));
      return;
    }
  }
  ResolveJavascriptCallback(args[0], Snapshot());
}

ContentSetting KiteSitesHandler::OwnSetting(const GURL& site,
                                            ContentSettingsType type) {
  const ContentSetting setting =
      settings()->GetContentSetting(site, site, type);
  return setting == settings()->GetDefaultContentSetting(type)
             ? CONTENT_SETTING_DEFAULT
             : setting;
}

bool KiteSitesHandler::AcceptsOtherSites(const GURL& site) {
  return std::ranges::any_of(
      settings()->GetSettingsForOneType(ContentSettingsType::COOKIES),
      [&site](const ContentSettingPatternSource& rule) {
        return LetsOtherSitesIn(rule, site);
      });
}

void KiteSitesHandler::AcceptOtherSites(const GURL& site, bool accept) {
  for (const ContentSettingPatternSource& rule :
       settings()->GetSettingsForOneType(ContentSettingsType::COOKIES)) {
    if (LetsOtherSitesIn(rule, site)) {
      settings()->SetContentSettingCustomScope(
          rule.primary_pattern, rule.secondary_pattern,
          ContentSettingsType::COOKIES, CONTENT_SETTING_DEFAULT);
    }
  }
  if (accept) {
    settings()->SetContentSettingCustomScope(
        ContentSettingsPattern::Wildcard(),
        ContentSettingsPattern::FromURLNoWildcard(site),
        ContentSettingsType::COOKIES, CONTENT_SETTING_ALLOW);
  }
}

bool KiteSitesHandler::BlocksOtherSitesByDefault() {
  return CookieSettingsFactory::GetForProfile(profile())
      ->ShouldBlockThirdPartyCookies();
}

base::DictValue KiteSitesHandler::Rules(const std::string& host,
                                        const GURL& site) {
  const bool scripts =
      OwnSetting(site, ContentSettingsType::JAVASCRIPT) ==
      CONTENT_SETTING_BLOCK;
  const ContentSetting cookies = OwnSetting(site, ContentSettingsType::COOKIES);
  const bool open = AcceptsOtherSites(site);
  const base::DictValue* identity =
      profile()->GetPrefs()->GetDict(kite::kSiteIdentityPrefName).FindDict(host);
  const std::string* preset =
      identity ? identity->FindString("preset") : nullptr;
  const bool traceable =
      profile()->GetPrefs()->GetDict(kite::kFarblingOffPrefName).contains(host);
  const bool calls = AllowsCalls(host);
  const base::ListValue* hidden =
      profile()->GetPrefs()->GetDict(kite::kHiddenPartsPrefName).FindList(host);
  base::DictValue rules;
  rules.Set("hidden", hidden ? static_cast<int>(hidden->size()) : 0);
  rules.Set("scripts", scripts);
  rules.Set("fingerprint", !traceable);
  rules.Set("calls", !calls);
  rules.Set("cookies", cookies == CONTENT_SETTING_BLOCK ? "all"
                       : open                           ? "none"
                                                        : "default");
  rules.Set("thirdParty", cookies == CONTENT_SETTING_BLOCK ||
                              (!open && BlocksOtherSitesByDefault()));
  rules.Set("forget", cookies == CONTENT_SETTING_SESSION_ONLY);
  rules.Set("identity", preset ? *preset : "default");
  rules.Set("custom", scripts || open || preset || traceable || calls ||
                          cookies == CONTENT_SETTING_BLOCK ||
                          cookies == CONTENT_SETTING_SESSION_ONLY);
  return rules;
}

bool KiteSitesHandler::SetFingerprinting(const std::string& host, bool off) {
  ScopedDictPrefUpdate update(profile()->GetPrefs(),
                              kite::kFarblingOffPrefName);
  if (!off) {
    update->Remove(host);
    return true;
  }
  if (update->size() >= kMaxRules && !update->contains(host)) {
    return false;
  }
  update->Set(host, true);
  return true;
}

bool KiteSitesHandler::AllowsCalls(const std::string& host) {
  return std::ranges::any_of(
      profile()->GetPrefs()->GetList(prefs::kWebRTCIPHandlingUrl),
      [&host](const base::Value& entry) { return IsCallsRuleFor(entry, host); });
}

bool KiteSitesHandler::AllowCalls(const std::string& host, bool allow) {
  ScopedListPrefUpdate update(profile()->GetPrefs(),
                              prefs::kWebRTCIPHandlingUrl);
  update->EraseIf(
      [&host](const base::Value& entry) { return IsCallsRuleFor(entry, host); });
  if (!allow) {
    return true;
  }
  if (update->size() >= kMaxRules) {
    return false;
  }
  base::DictValue rule;
  rule.Set(kCallsSite, host);
  rule.Set(kCallsPolicy, kCallsWithPublicAddress);
  update->Append(std::move(rule));
  return true;
}

void KiteSitesHandler::HandleGetRules(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  std::optional<GURL> site =
      args.size() == 2 ? SiteFrom(args[1]) : std::nullopt;
  if (!site) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  ResolveJavascriptCallback(args[0], Rules(args[1].GetString(), *site));
}

void KiteSitesHandler::HandleSetRule(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  std::optional<GURL> site =
      args.size() == 4 ? SiteFrom(args[1]) : std::nullopt;
  if (!site || !args[2].is_string() || !args[3].is_string()) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  const std::string& rule = args[2].GetString();
  const std::string& choice = args[3].GetString();
  const auto set = [&](ContentSettingsType type, ContentSetting setting) {
    settings()->SetContentSettingDefaultScope(*site, GURL(), type, setting);
  };
  if (rule == "scripts") {
    set(ContentSettingsType::JAVASCRIPT, choice == "block"
                                             ? CONTENT_SETTING_BLOCK
                                             : CONTENT_SETTING_DEFAULT);
  } else if (rule == "thirdParty") {
    const bool allow = choice == "allow";
    AcceptOtherSites(*site, allow);
    if (allow && OwnSetting(*site, ContentSettingsType::COOKIES) ==
                     CONTENT_SETTING_BLOCK) {
      set(ContentSettingsType::COOKIES, CONTENT_SETTING_DEFAULT);
    }
    if (!allow && !BlocksOtherSitesByDefault()) {
      profile()->GetPrefs()->SetInteger(kCookieModePrefName,
                                        kBlockOtherSitesCookies);
    }
  } else if (rule == "cookies") {
    if (choice == "all") {
      AcceptOtherSites(*site, false);
    }
    set(ContentSettingsType::COOKIES,
        choice == "all" ? CONTENT_SETTING_BLOCK : CONTENT_SETTING_DEFAULT);
  } else if (rule == "forget") {
    set(ContentSettingsType::COOKIES, choice == "on"
                                          ? CONTENT_SETTING_SESSION_ONLY
                                          : CONTENT_SETTING_DEFAULT);
  } else if (rule == "fingerprint") {
    if (!SetFingerprinting(args[1].GetString(), choice == "off")) {
      RejectJavascriptCallback(args[0], base::Value("refused"));
      return;
    }
  } else if (rule == "calls") {
    if (!AllowCalls(args[1].GetString(), choice == "allow")) {
      RejectJavascriptCallback(args[0], base::Value("refused"));
      return;
    }
  } else if (rule == "hidden") {
    kite::ElementBlocker::ShowAllAgain(profile()->GetPrefs(),
                                       args[1].GetString());
  } else if (rule == "all") {
    SetFingerprinting(args[1].GetString(), false);
    AllowCalls(args[1].GetString(), false);
    AcceptOtherSites(*site, false);
    set(ContentSettingsType::JAVASCRIPT, CONTENT_SETTING_DEFAULT);
    set(ContentSettingsType::COOKIES, CONTENT_SETTING_DEFAULT);
    ScopedDictPrefUpdate update(profile()->GetPrefs(),
                                kite::kSiteIdentityPrefName);
    update->Remove(args[1].GetString());
  } else {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  ResolveJavascriptCallback(args[0], Rules(args[1].GetString(), *site));
}

void KiteSitesHandler::HandleShowPart(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  if (args.size() != 3 || !SiteFrom(args[1]) || !args[2].is_string()) {
    RejectJavascriptCallback(args[0], base::Value("refused"));
    return;
  }
  kite::ElementBlocker::ShowAgain(profile()->GetPrefs(), args[1].GetString(),
                                  args[2].GetString());
  ResolveJavascriptCallback(args[0], Snapshot());
}
