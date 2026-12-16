#include "chrome/browser/ui/webui/kite/kite_vpn_handler.h"

#include <utility>

#include "base/functional/bind.h"
#include "chrome/browser/kite/vpn_service.h"
#include "content/public/browser/web_ui.h"

namespace {

bool HasId(const base::ListValue& args) {
  return !args.empty() && args[0].is_string();
}

}  // namespace

KiteVpnHandler::KiteVpnHandler() = default;

KiteVpnHandler::~KiteVpnHandler() = default;

void KiteVpnHandler::RegisterMessages() {
  web_ui()->RegisterMessageCallback(
      "kiteVpnGet", base::BindRepeating(&KiteVpnHandler::HandleGet,
                                        base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteVpnLocations", base::BindRepeating(&KiteVpnHandler::HandleLocations,
                                              base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteVpnSignIn", base::BindRepeating(&KiteVpnHandler::HandleSignIn,
                                           base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteVpnSignOut", base::BindRepeating(&KiteVpnHandler::HandleSignOut,
                                            base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteVpnConnect", base::BindRepeating(&KiteVpnHandler::HandleConnect,
                                            base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteVpnDisconnect",
      base::BindRepeating(&KiteVpnHandler::HandleDisconnect,
                          base::Unretained(this)));
}

void KiteVpnHandler::OnJavascriptAllowed() {
  subscription_ = kite::VpnService::Get().AddCallback(base::BindRepeating(
      &KiteVpnHandler::SendSnapshot, base::Unretained(this)));
}

void KiteVpnHandler::OnJavascriptDisallowed() {
  subscription_ = {};
  weak_factory_.InvalidateWeakPtrs();
}

void KiteVpnHandler::SendSnapshot() {
  FireWebUIListener("kite-vpn-changed", kite::VpnService::Get().Snapshot());
}

void KiteVpnHandler::Answer(base::Value callback_id,
                            const std::string& problem,
                            base::Value result) {
  if (problem.empty()) {
    ResolveJavascriptCallback(callback_id, result);
  } else {
    RejectJavascriptCallback(callback_id, base::Value(problem));
  }
}

void KiteVpnHandler::HandleGet(const base::ListValue& args) {
  if (!HasId(args)) {
    return;
  }
  AllowJavascript();
  ResolveJavascriptCallback(args[0], kite::VpnService::Get().Snapshot());
}

void KiteVpnHandler::HandleLocations(const base::ListValue& args) {
  if (!HasId(args)) {
    return;
  }
  AllowJavascript();
  kite::VpnService::Get().Locations(
      base::BindOnce(&KiteVpnHandler::Answer, weak_factory_.GetWeakPtr(),
                     args[0].Clone()));
}

void KiteVpnHandler::HandleSignIn(const base::ListValue& args) {
  if (!HasId(args) || args.size() != 2 || !args[1].is_string()) {
    return;
  }
  AllowJavascript();
  kite::VpnService::Get().SignIn(
      args[1].GetString(),
      base::BindOnce(&KiteVpnHandler::Answer, weak_factory_.GetWeakPtr(),
                     args[0].Clone()));
}

void KiteVpnHandler::HandleSignOut(const base::ListValue& args) {
  if (!HasId(args)) {
    return;
  }
  AllowJavascript();
  kite::VpnService::Get().SignOut(
      base::BindOnce(&KiteVpnHandler::Answer, weak_factory_.GetWeakPtr(),
                     args[0].Clone()));
}

void KiteVpnHandler::HandleConnect(const base::ListValue& args) {
  if (!HasId(args) || args.size() != 2 || !args[1].is_dict()) {
    return;
  }
  AllowJavascript();
  const bool started = kite::VpnService::Get().Connect(args[1].GetDict());
  Answer(args[0].Clone(), started ? std::string() : "refused", base::Value());
}

void KiteVpnHandler::HandleDisconnect(const base::ListValue& args) {
  if (!HasId(args)) {
    return;
  }
  AllowJavascript();
  kite::VpnService::Get().Disconnect();
  Answer(args[0].Clone(), std::string(), base::Value());
}
