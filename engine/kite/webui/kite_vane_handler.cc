#include "chrome/browser/ui/webui/kite/kite_vane_handler.h"

#include "base/functional/bind.h"
#include "chrome/browser/kite/vane_account.h"
#include "chrome/browser/profiles/profile.h"
#include "content/public/browser/web_ui.h"

KiteVaneHandler::KiteVaneHandler() = default;

KiteVaneHandler::~KiteVaneHandler() = default;

void KiteVaneHandler::RegisterMessages() {
  On("kiteVaneGet", nullptr);
  On("kiteVaneAdd", &kite::VaneAccount::Add);
  On("kiteVaneCancel", &kite::VaneAccount::Cancel);
  On("kiteVaneRemove", &kite::VaneAccount::Remove);
}

void KiteVaneHandler::On(const char* message, Action action) {
  web_ui()->RegisterMessageCallback(
      message, base::BindRepeating(&KiteVaneHandler::Handle,
                                   base::Unretained(this), action));
}

void KiteVaneHandler::OnJavascriptAllowed() {
  if (kite::VaneAccount* account = Account()) {
    subscription_ = account->AddCallback(base::BindRepeating(
        &KiteVaneHandler::SendSnapshot, base::Unretained(this)));
  }
}

void KiteVaneHandler::OnJavascriptDisallowed() {
  subscription_ = {};
}

void KiteVaneHandler::Handle(Action action, const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  kite::VaneAccount* account = Account();
  if (action && account) {
    (account->*action)();
  }
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KiteVaneHandler::SendSnapshot() {
  FireWebUIListener("kite-vane-changed", Snapshot());
}

base::DictValue KiteVaneHandler::Snapshot() {
  if (kite::VaneAccount* account = Account()) {
    return account->Snapshot();
  }
  base::DictValue nothing;
  nothing.Set("available", false);
  return nothing;
}

kite::VaneAccount* KiteVaneHandler::Account() {
  return kite::VaneAccount::For(Profile::FromWebUI(web_ui()));
}
