#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_SAVED_PASSWORDS_HANDLER_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_SAVED_PASSWORDS_HANDLER_H_

#include <memory>
#include <string>
#include <vector>

#include "base/functional/callback.h"
#include "base/memory/scoped_refptr.h"
#include "base/memory/weak_ptr.h"
#include "base/types/expected.h"
#include "base/values.h"
#include "components/password_manager/core/browser/password_store/password_store_consumer.h"
#include "components/password_manager/core/browser/password_store/password_store_interface.h"
#include "components/password_manager/core/browser/password_store/stored_credential.h"
#include "content/public/browser/web_ui_message_handler.h"

class Profile;

namespace device_reauth {
class DeviceAuthenticator;
}

class KiteSavedPasswordsHandler
    : public content::WebUIMessageHandler,
      public password_manager::PasswordStoreInterface::Observer,
      public password_manager::PasswordStoreConsumer {
 public:
  KiteSavedPasswordsHandler();

  KiteSavedPasswordsHandler(const KiteSavedPasswordsHandler&) = delete;
  KiteSavedPasswordsHandler& operator=(const KiteSavedPasswordsHandler&) =
      delete;

  ~KiteSavedPasswordsHandler() override;

  void RegisterMessages() override;
  void OnJavascriptDisallowed() override;

  void OnLoginsChanged(
      password_manager::PasswordStoreInterface* store,
      const password_manager::PasswordStoreChangeList& changes) override;
  void OnLoginsRetained(password_manager::PasswordStoreInterface* store,
                        const std::vector<password_manager::StoredCredential>&
                            retained_credentials) override;
  void OnGetPasswordStoreResultsOrErrorFrom(
      password_manager::PasswordStoreInterface* store,
      base::expected<std::vector<password_manager::StoredCredential>,
                     password_manager::PasswordStoreBackendError>
          results_or_error) override;

 private:
  using Login = password_manager::StoredCredential;
  using Listener = void (KiteSavedPasswordsHandler::*)(const std::string&,
                                                       const base::ListValue&);

  void Listen(const std::string& message, Listener listener, bool unlocked);
  void OnMessage(Listener listener, bool unlocked, const base::ListValue& args);
  void OnUnlocked(Listener listener, base::ListValue args, bool worked);

  Profile* profile();
  bool OpenStore();
  void Forget();
  void Read();
  base::DictValue Snapshot();
  std::unique_ptr<device_reauth::DeviceAuthenticator> ScreenLock();
  const Login* Find(const base::ListValue& args) const;
  std::vector<const Login*> TwinsOf(const Login& login) const;
  bool IsTaken(const std::string& realm, const std::u16string& username) const;
  void Refuse(const std::string& reply, const char* reason);

  void HandleGet(const std::string& reply, const base::ListValue& args);
  void HandleShow(const std::string& reply, const base::ListValue& args);
  void HandleCopy(const std::string& reply, const base::ListValue& args);
  void HandleAdd(const std::string& reply, const base::ListValue& args);
  void HandleEdit(const std::string& reply, const base::ListValue& args);
  void HandleRemove(const std::string& reply, const base::ListValue& args);
  void HandleUndo(const std::string& reply, const base::ListValue& args);
  void HandleImport(const std::string& reply, const base::ListValue& args);
  void HandleExport(const std::string& reply, const base::ListValue& args);

  scoped_refptr<password_manager::PasswordStoreInterface> store_;
  std::unique_ptr<device_reauth::DeviceAuthenticator> screen_lock_;
  std::vector<Login> logins_;
  std::vector<Login> removed_;
  bool loaded_ = false;
  bool failed_ = false;
  base::WeakPtrFactory<KiteSavedPasswordsHandler> weak_factory_{this};
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_SAVED_PASSWORDS_HANDLER_H_
