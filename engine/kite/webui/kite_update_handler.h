#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_UPDATE_HANDLER_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_UPDATE_HANDLER_H_

#include "base/callback_list.h"
#include "base/values.h"
#include "content/public/browser/web_ui_message_handler.h"

class KiteUpdateHandler : public content::WebUIMessageHandler {
 public:
  KiteUpdateHandler();

  KiteUpdateHandler(const KiteUpdateHandler&) = delete;
  KiteUpdateHandler& operator=(const KiteUpdateHandler&) = delete;

  ~KiteUpdateHandler() override;

  void RegisterMessages() override;
  void OnJavascriptAllowed() override;
  void OnJavascriptDisallowed() override;

 private:
  void HandleGet(const base::ListValue& args);
  void HandleCheck(const base::ListValue& args);
  void HandleInstall(const base::ListValue& args);
  void HandleRestart(const base::ListValue& args);
  void SendSnapshot();

  base::CallbackListSubscription subscription_;
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_UPDATE_HANDLER_H_
