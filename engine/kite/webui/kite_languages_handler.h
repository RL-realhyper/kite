#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_LANGUAGES_HANDLER_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_LANGUAGES_HANDLER_H_

#include "base/values.h"
#include "content/public/browser/web_ui_message_handler.h"

class Profile;

class KiteLanguagesHandler : public content::WebUIMessageHandler {
 public:
  KiteLanguagesHandler();

  KiteLanguagesHandler(const KiteLanguagesHandler&) = delete;
  KiteLanguagesHandler& operator=(const KiteLanguagesHandler&) = delete;

  ~KiteLanguagesHandler() override;

  void RegisterMessages() override;

 private:
  Profile* profile();
  base::DictValue Snapshot();

  void HandleGet(const base::ListValue& args);
  void HandleSetRead(const base::ListValue& args);
  void HandleSetKite(const base::ListValue& args);
  void HandleSetSpelling(const base::ListValue& args);
  void HandleSetWord(const base::ListValue& args);
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_LANGUAGES_HANDLER_H_
