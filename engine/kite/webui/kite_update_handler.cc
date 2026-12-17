#include "chrome/browser/ui/webui/kite/kite_update_handler.h"

#include "base/functional/bind.h"
#include "chrome/browser/kite/update_service.h"
#include "content/public/browser/web_ui.h"

KiteUpdateHandler::KiteUpdateHandler() = default;

KiteUpdateHandler::~KiteUpdateHandler() = default;

void KiteUpdateHandler::RegisterMessages() {
  web_ui()->RegisterMessageCallback(
      "kiteUpdateGet", base::BindRepeating(&KiteUpdateHandler::HandleGet,
                                           base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteUpdateCheck", base::BindRepeating(&KiteUpdateHandler::HandleCheck,
                                             base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteUpdateInstall",
      base::BindRepeating(&KiteUpdateHandler::HandleInstall,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteUpdateRestart",
      base::BindRepeating(&KiteUpdateHandler::HandleRestart,
                          base::Unretained(this)));
}

void KiteUpdateHandler::OnJavascriptAllowed() {
  subscription_ = kite::UpdateService::Get().AddCallback(base::BindRepeating(
      &KiteUpdateHandler::SendSnapshot, base::Unretained(this)));
}

void KiteUpdateHandler::OnJavascriptDisallowed() {
  subscription_ = {};
}

void KiteUpdateHandler::SendSnapshot() {
  FireWebUIListener("kite-update-changed",
                    kite::UpdateService::Get().Snapshot());
}

void KiteUpdateHandler::HandleGet(const base::ListValue& args) {
  if (args.size() != 1 || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  ResolveJavascriptCallback(args[0], kite::UpdateService::Get().Snapshot());
}

void KiteUpdateHandler::HandleCheck(const base::ListValue& args) {
  kite::UpdateService::Get().Check();
}

void KiteUpdateHandler::HandleInstall(const base::ListValue& args) {
  kite::UpdateService::Get().Install();
}

void KiteUpdateHandler::HandleRestart(const base::ListValue& args) {
  kite::UpdateService::Get().Restart();
}
