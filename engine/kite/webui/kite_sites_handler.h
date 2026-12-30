#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_SITES_HANDLER_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_SITES_HANDLER_H_

#include <string>

#include "base/values.h"
#include "components/content_settings/core/common/content_settings.h"
#include "components/content_settings/core/common/content_settings_types.h"
#include "content/public/browser/web_ui_message_handler.h"

class GURL;
class HostContentSettingsMap;
class Profile;

class KiteSitesHandler : public content::WebUIMessageHandler {
 public:
  KiteSitesHandler();

  KiteSitesHandler(const KiteSitesHandler&) = delete;
  KiteSitesHandler& operator=(const KiteSitesHandler&) = delete;

  ~KiteSitesHandler() override;

  void RegisterMessages() override;

 private:
  Profile* profile();
  HostContentSettingsMap* settings();
  base::DictValue Snapshot();
  void HandleGet(const base::ListValue& args);
  void HandleSetShield(const base::ListValue& args);
  void HandleSetSiteShield(const base::ListValue& args);
  void HandleSetIdentity(const base::ListValue& args);
  void HandleGetRules(const base::ListValue& args);
  void HandleSetRule(const base::ListValue& args);
  void HandleShowPart(const base::ListValue& args);
  ContentSetting OwnSetting(const GURL& site, ContentSettingsType type);
  bool AcceptsOtherSites(const GURL& site);
  void AcceptOtherSites(const GURL& site, bool accept);
  bool BlocksOtherSitesByDefault();
  bool SetFingerprinting(const std::string& host, bool off);
  bool AllowsCalls(const std::string& host);
  bool AllowCalls(const std::string& host, bool allow);
  base::DictValue Rules(const std::string& host, const GURL& site);
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_SITES_HANDLER_H_
