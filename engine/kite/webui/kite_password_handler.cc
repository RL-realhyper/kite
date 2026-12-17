#include "chrome/browser/ui/webui/kite/kite_password_handler.h"

#include <optional>
#include <string>
#include <string_view>
#include <utility>

#include "base/functional/bind.h"
#include "chrome/browser/kite/password_lock.h"
#include "chrome/browser/profiles/profile.h"
#include "components/password_manager/core/browser/password_store/kite_password_lock.h"
#include "content/public/browser/web_ui.h"

namespace {

using password_manager::KitePasswordLock;

constexpr size_t kShortest = 8;
constexpr size_t kLongest = 1024;

std::string_view NameOf(KitePasswordLock::State state) {
  switch (state) {
    case KitePasswordLock::State::kUnknown:
      return "unknown";
    case KitePasswordLock::State::kOff:
      return "off";
    case KitePasswordLock::State::kLocked:
      return "locked";
    case KitePasswordLock::State::kOpen:
      return "open";
  }
}

std::optional<KitePasswordLock::Action> ActionFrom(const std::string& name) {
  for (const auto& [action, text] :
       {std::pair{KitePasswordLock::Action::kUnlock, "unlock"},
        std::pair{KitePasswordLock::Action::kLock, "lock"},
        std::pair{KitePasswordLock::Action::kSet, "set"},
        std::pair{KitePasswordLock::Action::kChange, "change"},
        std::pair{KitePasswordLock::Action::kRemove, "remove"},
        std::pair{KitePasswordLock::Action::kErase, "erase"}}) {
    if (name == text) {
      return action;
    }
  }
  return std::nullopt;
}

bool IsGoodLength(const std::string& password) {
  return password.size() >= kShortest && password.size() <= kLongest;
}

}  // namespace

KitePasswordHandler::KitePasswordHandler() = default;

KitePasswordHandler::~KitePasswordHandler() = default;

void KitePasswordHandler::RegisterMessages() {
  web_ui()->RegisterMessageCallback(
      "kiteGetPasswordLock",
      base::BindRepeating(&KitePasswordHandler::HandleGet,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kiteRunPasswordLock",
      base::BindRepeating(&KitePasswordHandler::HandleRun,
                          base::Unretained(this)));
}

void KitePasswordHandler::OnJavascriptDisallowed() {
  subscription_ = {};
  weak_factory_.InvalidateWeakPtrs();
}

base::DictValue KitePasswordHandler::Snapshot() {
  const KitePasswordLock& lock =
      kite::PasswordLockFor(Profile::FromWebUI(web_ui()));
  base::DictValue result;
  result.Set("state", NameOf(lock.state()));
  result.Set("wanted", lock.wanted());
  return result;
}

void KitePasswordHandler::Tell() {
  if (IsJavascriptAllowed()) {
    FireWebUIListener("kite-password-lock-changed", Snapshot());
  }
}

void KitePasswordHandler::HandleGet(const base::ListValue& args) {
  if (args.size() != 1 || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  if (!subscription_) {
    subscription_ =
        kite::PasswordLockFor(Profile::FromWebUI(web_ui()))
            .AddCallback(base::BindRepeating(&KitePasswordHandler::Tell,
                                             base::Unretained(this)));
  }
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KitePasswordHandler::HandleRun(const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  if (args.size() != 4 || !args[1].is_string() || !args[2].is_string() ||
      !args[3].is_string()) {
    ResolveJavascriptCallback(args[0], base::Value(false));
    return;
  }
  const std::optional<KitePasswordLock::Action> action =
      ActionFrom(args[1].GetString());
  const std::string& password = args[2].GetString();
  const std::string& fresh = args[3].GetString();
  if (!action || password.size() > kLongest ||
      (*action == KitePasswordLock::Action::kSet && !IsGoodLength(password)) ||
      (*action == KitePasswordLock::Action::kChange && !IsGoodLength(fresh))) {
    ResolveJavascriptCallback(args[0], base::Value(false));
    return;
  }
  kite::PasswordLockFor(Profile::FromWebUI(web_ui()))
      .Run(*action, password, fresh,
           base::BindOnce(&KitePasswordHandler::Answer,
                          weak_factory_.GetWeakPtr(), args[0].Clone()));
}

void KitePasswordHandler::Answer(base::Value callback_id, bool done) {
  if (IsJavascriptAllowed()) {
    ResolveJavascriptCallback(callback_id, base::Value(done));
  }
}
