#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_VPN_HANDLER_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_VPN_HANDLER_H_

#include <string>

#include "base/callback_list.h"
#include "base/memory/weak_ptr.h"
#include "base/values.h"
#include "content/public/browser/web_ui_message_handler.h"

class KiteVpnHandler : public content::WebUIMessageHandler {
 public:
  KiteVpnHandler();

  KiteVpnHandler(const KiteVpnHandler&) = delete;
  KiteVpnHandler& operator=(const KiteVpnHandler&) = delete;

  ~KiteVpnHandler() override;

  void RegisterMessages() override;
  void OnJavascriptAllowed() override;
  void OnJavascriptDisallowed() override;

 private:
  void HandleGet(const base::ListValue& args);
  void HandleLocations(const base::ListValue& args);
  void HandleSignIn(const base::ListValue& args);
  void HandleSignOut(const base::ListValue& args);
  void HandleConnect(const base::ListValue& args);
  void HandleDisconnect(const base::ListValue& args);
  void Answer(base::Value callback_id,
              const std::string& problem,
              base::Value result);
  void SendSnapshot();

  base::CallbackListSubscription subscription_;
  base::WeakPtrFactory<KiteVpnHandler> weak_factory_{this};
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_VPN_HANDLER_H_
