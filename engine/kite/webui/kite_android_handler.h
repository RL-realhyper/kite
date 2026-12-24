#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_ANDROID_HANDLER_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_ANDROID_HANDLER_H_

#include "base/values.h"
#include "content/public/browser/web_ui_message_handler.h"

class KiteAndroidHandler : public content::WebUIMessageHandler {
 public:
  KiteAndroidHandler();
  KiteAndroidHandler(const KiteAndroidHandler&) = delete;
  KiteAndroidHandler& operator=(const KiteAndroidHandler&) = delete;
  ~KiteAndroidHandler() override;

  void RegisterMessages() override;

 private:
  void HandleOpenSettings(const base::ListValue& args);
  void HandleLook(const base::ListValue& args);
  void HandleSetLook(const base::ListValue& args);
  void HandleGet(const base::ListValue& args);
  void HandleDefault(const base::ListValue& args);
  void HandleSources(const base::ListValue& args);
  void HandleAdd(const base::ListValue& args);
  void HandleUndo(const base::ListValue& args);
  void Answer(const base::Value& callback);
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_ANDROID_HANDLER_H_
