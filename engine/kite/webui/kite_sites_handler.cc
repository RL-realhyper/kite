#include "chrome/browser/ui/webui/kite/kite_sites_handler.h"

#include <optional>
#include <string>
#include <utility>

#include "base/functional/bind.h"
#include "chrome/browser/content_settings/host_content_settings_map_factory.h"
#include "chrome/browser/kite/site_identity.h"
#include "chrome/browser/profiles/profile.h"
#include "components/content_settings/core/browser/host_content_settings_map.h"
#include "components/content_settings/core/common/content_settings.h"
#include "components/content_settings/core/common/content_settings_types.h"
#include "components/prefs/pref_service.h"
#include "components/prefs/scoped_user_pref_update.h"
#include "content/public/browser/web_ui.h"
#include "url/gurl.h"

namespace {

constexpr size_t kMaxRules = 500;
constexpr size_t kMaxHostLength = 253;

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
