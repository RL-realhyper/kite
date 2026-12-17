#include "chrome/browser/ui/webui/kite/kite_translator_handler.h"

#include <optional>
#include <utility>

#include "base/functional/bind.h"
#include "chrome/browser/profiles/profile.h"
#include "content/public/browser/web_ui.h"

KiteTranslatorHandler::KiteTranslatorHandler() = default;

KiteTranslatorHandler::~KiteTranslatorHandler() = default;

void KiteTranslatorHandler::RegisterMessages() {
  web_ui()->RegisterMessageCallback(
      "kiteTranslatorReady",
      base::BindRepeating(&KiteTranslatorHandler::HandleReady,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteTranslatorDone",
      base::BindRepeating(&KiteTranslatorHandler::HandleDone,
                          base::Unretained(this)));
}

kite::TranslatorService& KiteTranslatorHandler::service() {
  return kite::TranslatorService::For(Profile::FromWebUI(web_ui()));
}

void KiteTranslatorHandler::OnJavascriptDisallowed() {
  if (std::exchange(ready_, false)) {
    service().OnPageGone(this);
  }
}

void KiteTranslatorHandler::Translate(int id,
                                      base::ListValue steps,
                                      const std::string& blocks) {
  FireWebUIListener("kite-translate", base::Value(id), steps,
                    base::Value(blocks));
}

void KiteTranslatorHandler::HandleReady(const base::ListValue& args) {
  AllowJavascript();
  ready_ = true;
  service().OnPageReady(web_ui()->GetWebContents(), this);
}

void KiteTranslatorHandler::HandleDone(const base::ListValue& args) {
  if (args.size() != 3 || !args[0].is_int() || !args[1].is_bool() ||
      !args[2].is_string()) {
    return;
  }
  service().OnAnswer(args[0].GetInt(),
                     args[1].GetBool() ? std::make_optional(args[2].GetString())
                                       : std::nullopt);
}
