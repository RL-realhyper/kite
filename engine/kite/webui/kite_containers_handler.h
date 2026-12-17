#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_CONTAINERS_HANDLER_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_CONTAINERS_HANDLER_H_

#include "base/values.h"
#include "content/public/browser/web_ui_message_handler.h"

class BrowserWindowInterface;
class Profile;

class KiteContainersHandler : public content::WebUIMessageHandler {
 public:
  KiteContainersHandler();

  KiteContainersHandler(const KiteContainersHandler&) = delete;
  KiteContainersHandler& operator=(const KiteContainersHandler&) = delete;

  ~KiteContainersHandler() override;

  void RegisterMessages() override;

 private:
  Profile* profile();
  BrowserWindowInterface* window();
  base::DictValue Snapshot();

  void HandleGet(const base::ListValue& args);
  void HandleSave(const base::ListValue& args);
  void HandleRemove(const base::ListValue& args);
  void HandleOpen(const base::ListValue& args);
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_CONTAINERS_HANDLER_H_
