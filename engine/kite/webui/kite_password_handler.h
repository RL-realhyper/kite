#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_PASSWORD_HANDLER_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_PASSWORD_HANDLER_H_

#include "base/callback_list.h"
#include "base/memory/weak_ptr.h"
#include "base/values.h"
#include "content/public/browser/web_ui_message_handler.h"

class KitePasswordHandler : public content::WebUIMessageHandler {
 public:
  KitePasswordHandler();

  KitePasswordHandler(const KitePasswordHandler&) = delete;
  KitePasswordHandler& operator=(const KitePasswordHandler&) = delete;

  ~KitePasswordHandler() override;

  void RegisterMessages() override;
  void OnJavascriptDisallowed() override;

 private:
  base::DictValue Snapshot();
  void Tell();
  void HandleGet(const base::ListValue& args);
  void HandleRun(const base::ListValue& args);
  void Answer(base::Value callback_id, bool done);

  base::CallbackListSubscription subscription_;
  base::WeakPtrFactory<KitePasswordHandler> weak_factory_{this};
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_PASSWORD_HANDLER_H_
