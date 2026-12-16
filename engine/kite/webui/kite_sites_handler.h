#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_SITES_HANDLER_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_SITES_HANDLER_H_

#include "base/values.h"
#include "content/public/browser/web_ui_message_handler.h"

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
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_SITES_HANDLER_H_
