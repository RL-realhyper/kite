#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_WORKSPACES_HANDLER_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_WORKSPACES_HANDLER_H_

#include <string>

#include "base/values.h"
#include "content/public/browser/web_ui_message_handler.h"

class BrowserWindowInterface;
class Profile;

inline constexpr char kKiteWorkspacesPrefName[] = "kite.workspaces";

namespace kite {

struct WorkspaceLook {
  WorkspaceLook();
  WorkspaceLook(const WorkspaceLook&);
  ~WorkspaceLook();

  std::u16string name;
  std::string color;
  std::string icon;
};

WorkspaceLook LookOfWorkspace(BrowserWindowInterface* window);

}  // namespace kite

class KiteWorkspacesHandler : public content::WebUIMessageHandler {
 public:
  KiteWorkspacesHandler();

  KiteWorkspacesHandler(const KiteWorkspacesHandler&) = delete;
  KiteWorkspacesHandler& operator=(const KiteWorkspacesHandler&) = delete;

  ~KiteWorkspacesHandler() override;

  void RegisterMessages() override;

 private:
  Profile* profile();
  BrowserWindowInterface* window();
  base::DictValue Snapshot();
  void HandleGet(const base::ListValue& args);
  void HandleSave(const base::ListValue& args);
  void HandleRemove(const base::ListValue& args);
  void HandleSwitch(const base::ListValue& args);
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_WORKSPACES_HANDLER_H_
