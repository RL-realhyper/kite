#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_TRANSLATOR_HANDLER_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_TRANSLATOR_HANDLER_H_

#include <string>

#include "base/values.h"
#include "chrome/browser/kite/translator_service.h"
#include "content/public/browser/web_ui_message_handler.h"

class KiteTranslatorHandler : public content::WebUIMessageHandler,
                              public kite::TranslatorPage {
 public:
  KiteTranslatorHandler();

  KiteTranslatorHandler(const KiteTranslatorHandler&) = delete;
  KiteTranslatorHandler& operator=(const KiteTranslatorHandler&) = delete;

  ~KiteTranslatorHandler() override;

  void RegisterMessages() override;
  void OnJavascriptDisallowed() override;

  void Translate(int id,
                 base::ListValue steps,
                 const std::string& blocks) override;

 private:
  kite::TranslatorService& service();
  void HandleReady(const base::ListValue& args);
  void HandleDone(const base::ListValue& args);

  bool ready_ = false;
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_TRANSLATOR_HANDLER_H_
