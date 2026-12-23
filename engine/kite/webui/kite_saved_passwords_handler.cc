#include "chrome/browser/ui/webui/kite/kite_saved_passwords_handler.h"

#include <algorithm>
#include <optional>
#include <set>
#include <utility>

#include "base/functional/bind.h"
#include "base/location.h"
#include "base/strings/strcat.h"
#include "base/strings/string_number_conversions.h"
#include "base/strings/utf_string_conversions.h"
#include "base/time/time.h"
#include "build/build_config.h"
#include "chrome/browser/device_reauth/chrome_device_authenticator_factory.h"
#include "chrome/browser/password_manager/factories/profile_password_store_factory.h"
#include "chrome/browser/profiles/profile.h"
#include "components/device_reauth/device_authenticator.h"
#include "components/device_reauth/device_reauth_metrics_util.h"
#include "components/keyed_service/core/service_access_type.h"
#include "components/password_manager/core/browser/password_form.h"
#include "components/password_manager/core/browser/password_store/password_form_converters.h"
#include "components/password_manager/core/browser/password_string.h"
#include "content/public/browser/web_contents.h"
#include "content/public/browser/web_ui.h"
#include "ui/base/clipboard/clipboard_buffer.h"
#include "ui/base/clipboard/scoped_clipboard_writer.h"
#include "ui/gfx/native_ui_types.h"
#include "url/gurl.h"
#include "url/origin.h"

namespace {

using password_manager::PasswordForm;
using password_manager::PasswordString;
using password_manager::StoredCredential;

constexpr size_t kLongestAddress = 2048;
constexpr size_t kLongestText = 1000;
constexpr size_t kMostImported = 20000;
constexpr base::TimeDelta kStaysUnlocked = base::Minutes(1);
constexpr char kChanged[] = "kite-saved-passwords-changed";

std::string IdOf(const StoredCredential& login) {
  return login.primary_key ? base::NumberToString(login.primary_key->value())
                           : std::string();
}

GURL WebsiteFrom(const std::string& typed) {
  if (typed.empty() || typed.size() > kLongestAddress) {
    return GURL();
  }
  GURL address(typed);
  if (!address.is_valid() || !address.SchemeIsHTTPOrHTTPS()) {
    address = GURL(base::StrCat({"https://", typed}));
  }
  if (!address.is_valid() || !address.SchemeIsHTTPOrHTTPS() ||
      !address.has_host()) {
    return GURL();
  }
  GURL::Replacements extras;
  extras.ClearUsername();
  extras.ClearPassword();
  extras.ClearQuery();
  extras.ClearRef();
  return address.ReplaceComponents(extras);
}

const std::string* TextAt(const base::ListValue& args,
                          size_t index,
                          size_t longest) {
  const std::string* text =
      index < args.size() ? args[index].GetIfString() : nullptr;
  return text && text->size() <= longest ? text : nullptr;
}

std::optional<StoredCredential> LoginFrom(const base::ListValue& row,
                                          size_t first) {
  const std::string* typed = TextAt(row, first, kLongestAddress);
  const std::string* username = TextAt(row, first + 1, kLongestText);
  const std::string* password = TextAt(row, first + 2, kLongestText);
  const GURL address = typed ? WebsiteFrom(*typed) : GURL();
  if (!address.is_valid() || !username || !password || password->empty()) {
    return std::nullopt;
  }
  StoredCredential login;
  login.scheme = PasswordForm::Scheme::kHtml;
  login.type = PasswordForm::Type::kManuallyAdded;
  login.in_store = PasswordForm::Store::kProfileStore;
  login.url = address;
  login.signon_realm = url::Origin::Create(address).GetURL().spec();
  login.username_value = base::UTF8ToUTF16(*username);
  login.password_value = PasswordString(base::UTF8ToUTF16(*password));
  login.date_created = base::Time::Now();
  login.date_password_modified = login.date_created;
  return login;
}

std::string SiteOf(const StoredCredential& login) {
  const GURL realm(login.signon_realm);
  return realm.has_host() ? realm.GetHost() : login.signon_realm;
}

}  // namespace

KiteSavedPasswordsHandler::KiteSavedPasswordsHandler() = default;

KiteSavedPasswordsHandler::~KiteSavedPasswordsHandler() {
  Forget();
}

void KiteSavedPasswordsHandler::RegisterMessages() {
  Listen("kiteGetSavedPasswords", &KiteSavedPasswordsHandler::HandleGet, false);
  Listen("kiteShowPassword", &KiteSavedPasswordsHandler::HandleShow, true);
  Listen("kiteCopyPassword", &KiteSavedPasswordsHandler::HandleCopy, true);
  Listen("kiteAddPassword", &KiteSavedPasswordsHandler::HandleAdd, false);
  Listen("kiteEditPassword", &KiteSavedPasswordsHandler::HandleEdit, true);
  Listen("kiteRemovePassword", &KiteSavedPasswordsHandler::HandleRemove, false);
  Listen("kiteUndoRemovePassword", &KiteSavedPasswordsHandler::HandleUndo,
         false);
  Listen("kiteImportPasswords", &KiteSavedPasswordsHandler::HandleImport,
         false);
  Listen("kiteExportPasswords", &KiteSavedPasswordsHandler::HandleExport, true);
}

void KiteSavedPasswordsHandler::Listen(const std::string& message,
                                       Listener listener,
                                       bool unlocked) {
  web_ui()->RegisterMessageCallback(
      message,
      base::BindRepeating(&KiteSavedPasswordsHandler::OnMessage,
                          base::Unretained(this), listener, unlocked));
}

void KiteSavedPasswordsHandler::OnMessage(Listener listener,
                                          bool unlocked,
                                          const base::ListValue& args) {
  if (args.empty() || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  if (!OpenStore()) {
    Refuse(args[0].GetString(), "unavailable");
    return;
  }
  if (unlocked) {
    screen_lock_ = ScreenLock();
    if (!screen_lock_) {
      Refuse(args[0].GetString(), "unavailable");
      return;
    }
    if (screen_lock_->CanAuthenticateWithBiometricOrScreenLock()) {
      screen_lock_->AuthenticateWithMessage(
          std::u16string(),
          base::BindOnce(&KiteSavedPasswordsHandler::OnUnlocked,
                         weak_factory_.GetWeakPtr(), listener, args.Clone()));
      return;
    }
  }
  (this->*listener)(args[0].GetString(), args);
}

void KiteSavedPasswordsHandler::OnUnlocked(Listener listener,
                                           base::ListValue args,
                                           bool worked) {
  if (!IsJavascriptAllowed()) {
    return;
  }
  if (!worked) {
    Refuse(args[0].GetString(), "locked");
    return;
  }
  (this->*listener)(args[0].GetString(), args);
}

void KiteSavedPasswordsHandler::OnJavascriptDisallowed() {
  Forget();
}

Profile* KiteSavedPasswordsHandler::profile() {
  return Profile::FromWebUI(web_ui());
}

bool KiteSavedPasswordsHandler::OpenStore() {
  if (profile()->IsOffTheRecord()) {
    return false;
  }
  if (!store_) {
    store_ = ProfilePasswordStoreFactory::GetForProfile(
        profile(), ServiceAccessType::EXPLICIT_ACCESS);
    if (store_) {
      store_->AddObserver(this);
    }
  }
  return store_ != nullptr;
}

void KiteSavedPasswordsHandler::Forget() {
  weak_factory_.InvalidateWeakPtrs();
  cancelable_task_tracker()->TryCancelAll();
  if (screen_lock_) {
    screen_lock_->Cancel();
    screen_lock_.reset();
  }
  if (store_) {
    store_->RemoveObserver(this);
    store_.reset();
  }
  logins_.clear();
  removed_.clear();
  loaded_ = false;
}

void KiteSavedPasswordsHandler::Read() {
  store_->GetAllLogins(weak_factory_.GetWeakPtr());
}

void KiteSavedPasswordsHandler::OnLoginsChanged(
    password_manager::PasswordStoreInterface* store,
    const password_manager::PasswordStoreChangeList& changes) {
  Read();
}

void KiteSavedPasswordsHandler::OnLoginsRetained(
    password_manager::PasswordStoreInterface* store,
    const std::vector<StoredCredential>& retained_credentials) {
  Read();
}

void KiteSavedPasswordsHandler::OnGetPasswordStoreResultsOrErrorFrom(
    password_manager::PasswordStoreInterface* store,
    base::expected<std::vector<StoredCredential>,
                   password_manager::PasswordStoreBackendError>
        results_or_error) {
  failed_ = !results_or_error.has_value();
  loaded_ = true;
  logins_ = failed_ ? std::vector<Login>() : std::move(*results_or_error);
  if (IsJavascriptAllowed()) {
    FireWebUIListener(kChanged, Snapshot());
  }
}

std::unique_ptr<device_reauth::DeviceAuthenticator>
KiteSavedPasswordsHandler::ScreenLock() {
  const gfx::NativeWindow window =
      web_ui()->GetWebContents()->GetTopLevelNativeWindow();
  if (!window) {
    return nullptr;
  }
  return ChromeDeviceAuthenticatorFactory::GetForProfile(
      profile(), window,
      device_reauth::DeviceAuthParams(
          kStaysUnlocked, device_reauth::DeviceAuthSource::kPasswordManager));
}

base::DictValue KiteSavedPasswordsHandler::Snapshot() {
  base::ListValue items;
  base::ListValue never;
  std::set<std::pair<std::string, std::u16string>> seen;
  for (const Login& login : logins_) {
    if (login.blocked_by_user) {
      base::DictValue site;
      site.Set("id", IdOf(login));
      site.Set("site", SiteOf(login));
      never.Append(std::move(site));
      continue;
    }
    if (!seen.emplace(login.signon_realm, login.username_value).second) {
      continue;
    }
    base::DictValue item;
    item.Set("id", IdOf(login));
    item.Set("site", SiteOf(login));
    item.Set("address", login.url.is_valid() ? login.url.spec() : "");
    item.Set("username", login.username_value);
    item.Set("through", login.federation_origin.IsValid()
                            ? login.federation_origin.host()
                            : std::string());
    items.Append(std::move(item));
  }
  const auto screen_lock = ScreenLock();
  base::DictValue result;
  result.Set("loaded", loaded_);
  result.Set("failed", failed_);
  result.Set("screenLock",
             screen_lock &&
                 screen_lock->CanAuthenticateWithBiometricOrScreenLock());
  result.Set("undo", !removed_.empty());
  result.Set("items", std::move(items));
  result.Set("never", std::move(never));
  return result;
}

const StoredCredential* KiteSavedPasswordsHandler::Find(
    const base::ListValue& args) const {
  const std::string* id = TextAt(args, 1, 32);
  if (!id || id->empty()) {
    return nullptr;
  }
  const auto found = std::ranges::find(logins_, *id, &IdOf);
  return found == logins_.end() ? nullptr : &*found;
}

std::vector<const StoredCredential*> KiteSavedPasswordsHandler::TwinsOf(
    const Login& login) const {
  std::vector<const Login*> twins;
  for (const Login& other : logins_) {
    if (other.signon_realm == login.signon_realm &&
        other.username_value == login.username_value &&
        other.blocked_by_user == login.blocked_by_user) {
      twins.push_back(&other);
    }
  }
  return twins;
}

bool KiteSavedPasswordsHandler::IsTaken(const std::string& realm,
                                        const std::u16string& username) const {
  return std::ranges::any_of(logins_, [&](const Login& login) {
    return !login.blocked_by_user && login.signon_realm == realm &&
           login.username_value == username;
  });
}

void KiteSavedPasswordsHandler::Refuse(const std::string& reply,
                                       const char* reason) {
  RejectJavascriptCallback(base::Value(reply), base::Value(reason));
}

void KiteSavedPasswordsHandler::HandleGet(const std::string& reply,
                                          const base::ListValue& args) {
  Read();
  ResolveJavascriptCallback(base::Value(reply), Snapshot());
}

void KiteSavedPasswordsHandler::HandleShow(const std::string& reply,
                                           const base::ListValue& args) {
  const Login* login = Find(args);
  if (!login) {
    Refuse(reply, "missing");
    return;
  }
  ResolveJavascriptCallback(base::Value(reply),
                            base::Value(login->password_value.value()));
}

void KiteSavedPasswordsHandler::HandleCopy(const std::string& reply,
                                           const base::ListValue& args) {
  const Login* login = Find(args);
  if (!login) {
    Refuse(reply, "missing");
    return;
  }
  {
    ui::ScopedClipboardWriter clipboard(ui::ClipboardBuffer::kCopyPaste);
    clipboard.WriteText(login->password_value.value());
    clipboard.MarkAsConfidential();
  }
  ResolveJavascriptCallback(base::Value(reply), base::Value(true));
}

void KiteSavedPasswordsHandler::HandleAdd(const std::string& reply,
                                          const base::ListValue& args) {
  std::optional<Login> login = LoginFrom(args, 1);
  if (!login) {
    Refuse(reply, "invalid");
    return;
  }
  if (IsTaken(login->signon_realm, login->username_value)) {
    Refuse(reply, "taken");
    return;
  }
  store_->AddLogin(std::move(*login));
  ResolveJavascriptCallback(base::Value(reply), base::Value(true));
}

void KiteSavedPasswordsHandler::HandleEdit(const std::string& reply,
                                           const base::ListValue& args) {
  const Login* login = Find(args);
  const std::string* username = TextAt(args, 2, kLongestText);
  const std::string* password = TextAt(args, 3, kLongestText);
  if (!login || login->blocked_by_user || !username || !password) {
    Refuse(reply, login ? "invalid" : "missing");
    return;
  }
  const std::u16string new_username = base::UTF8ToUTF16(*username);
  const bool renamed = new_username != login->username_value;
  if (renamed && IsTaken(login->signon_realm, new_username)) {
    Refuse(reply, "taken");
    return;
  }
  for (const Login* old : TwinsOf(*login)) {
    Login changed = password_manager::CloneStoredCredential(*old);
    changed.username_value = new_username;
    if (!password->empty()) {
      changed.password_value = PasswordString(base::UTF8ToUTF16(*password));
      changed.date_password_modified = base::Time::Now();
      changed.password_issues.clear();
    }
    if (renamed) {
      store_->UpdateLoginWithPrimaryKey(std::move(changed), *old);
    } else {
      store_->UpdateLogin(std::move(changed));
    }
  }
  ResolveJavascriptCallback(base::Value(reply), base::Value(true));
}

void KiteSavedPasswordsHandler::HandleRemove(const std::string& reply,
                                             const base::ListValue& args) {
  const Login* login = Find(args);
  if (!login) {
    Refuse(reply, "missing");
    return;
  }
  removed_.clear();
  for (const Login* twin : TwinsOf(*login)) {
    if (!twin->blocked_by_user) {
      removed_.push_back(password_manager::CloneStoredCredential(*twin));
      removed_.back().primary_key.reset();
    }
    store_->RemoveLogin(FROM_HERE, *twin);
  }
  ResolveJavascriptCallback(base::Value(reply), base::Value(true));
}

void KiteSavedPasswordsHandler::HandleUndo(const std::string& reply,
                                           const base::ListValue& args) {
  store_->AddLogins(std::exchange(removed_, {}));
  ResolveJavascriptCallback(base::Value(reply), base::Value(true));
}

void KiteSavedPasswordsHandler::HandleImport(const std::string& reply,
                                             const base::ListValue& args) {
  const base::ListValue* rows = args.size() == 2 ? args[1].GetIfList() : nullptr;
  if (!rows || rows->size() > kMostImported || !loaded_) {
    Refuse(reply, "invalid");
    return;
  }
  std::vector<Login> fresh;
  std::set<std::pair<std::string, std::u16string>> seen;
  int skipped = 0;
  int unreadable = 0;
  for (const base::Value& row : *rows) {
    std::optional<Login> login =
        row.is_list() ? LoginFrom(row.GetList(), 0) : std::nullopt;
    if (!login) {
      ++unreadable;
    } else if (IsTaken(login->signon_realm, login->username_value) ||
               !seen.emplace(login->signon_realm, login->username_value)
                    .second) {
      ++skipped;
    } else {
      fresh.push_back(std::move(*login));
    }
  }
  base::DictValue result;
  result.Set("added", static_cast<int>(fresh.size()));
  result.Set("skipped", skipped);
  result.Set("unreadable", unreadable);
  if (!fresh.empty()) {
    store_->AddLogins(std::move(fresh));
  }
  ResolveJavascriptCallback(base::Value(reply), result);
}

void KiteSavedPasswordsHandler::HandleExport(const std::string& reply,
                                             const base::ListValue& args) {
  base::ListValue rows;
  for (const Login& login : logins_) {
    if (login.blocked_by_user || login.federation_origin.IsValid()) {
      continue;
    }
    base::ListValue row;
    row.Append(SiteOf(login));
    row.Append(login.url.is_valid() ? login.url.spec() : login.signon_realm);
    row.Append(login.username_value);
    row.Append(login.password_value.value());
    rows.Append(std::move(row));
  }
  ResolveJavascriptCallback(base::Value(reply), rows);
}
