#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_VANE_HANDLER_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_VANE_HANDLER_H_

#include "base/callback_list.h"
#include "base/values.h"
#include "content/public/browser/web_ui_message_handler.h"

namespace kite {
class VaneAccount;
}

class KiteVaneHandler : public content::WebUIMessageHandler {
 public:
  KiteVaneHandler();

  KiteVaneHandler(const KiteVaneHandler&) = delete;
  KiteVaneHandler& operator=(const KiteVaneHandler&) = delete;

  ~KiteVaneHandler() override;

  void RegisterMessages() override;
  void OnJavascriptAllowed() override;
  void OnJavascriptDisallowed() override;

 private:
  using Action = void (kite::VaneAccount::*)();

  void On(const char* message, Action action);
  void Handle(Action action, const base::ListValue& args);
  void SendSnapshot();
  base::DictValue Snapshot();
  kite::VaneAccount* Account();

  base::CallbackListSubscription subscription_;
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_VANE_HANDLER_H_
