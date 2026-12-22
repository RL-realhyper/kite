#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_PREFS_HANDLER_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_PREFS_HANDLER_H_

#include <string>
#include <string_view>

#include "base/values.h"
#include "components/prefs/pref_change_registrar.h"
#include "content/public/browser/web_ui_message_handler.h"

class PrefService;
class Profile;

inline constexpr char kKiteUiPrefName[] = "kite.ui";

class KitePrefsHandler : public content::WebUIMessageHandler {
 public:
  KitePrefsHandler();

  KitePrefsHandler(const KitePrefsHandler&) = delete;
  KitePrefsHandler& operator=(const KitePrefsHandler&) = delete;

  ~KitePrefsHandler() override;

  void RegisterMessages() override;
  void OnJavascriptAllowed() override;
  void OnJavascriptDisallowed() override;

 private:
  Profile* profile();
  PrefService* prefs();
  PrefService* ServiceFor(std::string_view name);
  base::DictValue Snapshot();
  base::ListValue SearchEngines();
  bool AcceptsValue(const std::string& name, const base::Value& value);
  bool ChangedZoom(const std::string& name, const base::Value& value);
  void HandleGetPrefs(const base::ListValue& args);
  void HandleGetBlockedWeek(const base::ListValue& args);
  void HandleRestart(const base::ListValue& args);
  void HandleSetPref(const base::ListValue& args);
  void HandleSetKitePrefs(const base::ListValue& args);
  void HandleGetSearchEngines(const base::ListValue& args);
  void HandleSetSearchEngine(const base::ListValue& args);
  void OnPrefChanged();

  PrefChangeRegistrar registrar_;
  PrefChangeRegistrar local_registrar_;
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_PREFS_HANDLER_H_
