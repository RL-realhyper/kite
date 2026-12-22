#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_PROFILES_HANDLER_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_PROFILES_HANDLER_H_

#include <string>

#include "base/memory/weak_ptr.h"
#include "base/scoped_observation.h"
#include "base/values.h"
#include "chrome/browser/profiles/profile_attributes_storage.h"
#include "chrome/browser/profiles/profile_attributes_storage_observer.h"
#include "content/public/browser/web_ui_message_handler.h"

class ProfileAttributesEntry;

namespace base {
class FilePath;
}

class KiteProfilesHandler : public content::WebUIMessageHandler,
                            public ProfileAttributesStorageObserver {
 public:
  KiteProfilesHandler();

  KiteProfilesHandler(const KiteProfilesHandler&) = delete;
  KiteProfilesHandler& operator=(const KiteProfilesHandler&) = delete;

  ~KiteProfilesHandler() override;

  void RegisterMessages() override;
  void OnJavascriptAllowed() override;
  void OnJavascriptDisallowed() override;

  void OnProfileAdded(const base::FilePath& path) override;
  void OnProfileWasRemoved(const base::FilePath& path,
                           const std::u16string& name) override;
  void OnProfileNameChanged(const base::FilePath& path,
                            const std::u16string& old_name) override;
  void OnProfileThemeColorsChanged(const base::FilePath& path) override;

 private:
  base::FilePath current();
  base::DictValue Snapshot();
  ProfileAttributesEntry* Find(const base::ListValue& args);

  void HandleGet(const base::ListValue& args);
  void HandleCreate(const base::ListValue& args);
  void HandleOpen(const base::ListValue& args);
  void HandleRemove(const base::ListValue& args);
  void OnCreated(const std::string& callback, bool created);
  void Tell();

  base::ScopedObservation<ProfileAttributesStorage,
                          ProfileAttributesStorageObserver>
      watching_{this};
  base::WeakPtrFactory<KiteProfilesHandler> weak_factory_{this};
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_PROFILES_HANDLER_H_
