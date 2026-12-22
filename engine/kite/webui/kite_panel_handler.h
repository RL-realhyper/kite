#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_PANEL_HANDLER_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_PANEL_HANDLER_H_

#include "base/callback_list.h"
#include "base/memory/raw_ptr.h"
#include "base/values.h"
#include "chrome/browser/ui/tabs/tab_strip_model_observer.h"
#include "content/public/browser/web_contents_observer.h"
#include "content/public/browser/web_ui_message_handler.h"

class BrowserWindowInterface;
class TabStripModel;

class KitePanelHandler : public content::WebUIMessageHandler,
                         public content::WebContentsObserver,
                         public TabStripModelObserver {
 public:
  KitePanelHandler();
  KitePanelHandler(const KitePanelHandler&) = delete;
  KitePanelHandler& operator=(const KitePanelHandler&) = delete;
  ~KitePanelHandler() override;

  void RegisterMessages() override;
  void OnJavascriptDisallowed() override;

  void OnTabStripModelChanged(
      TabStripModel* tab_strip_model,
      const TabStripModelChange& change,
      const TabStripSelectionChange& selection) override;
  void OnTabStripModelDestroyed(TabStripModel* tab_strip_model) override;

  void PrimaryPageChanged(content::Page& page) override;
  void TitleWasSet(content::NavigationEntry* entry) override;

 private:
  BrowserWindowInterface* window();
  void Follow(content::WebContents* contents);
  void StopFollowing();
  base::DictValue Snapshot();
  void Tell();

  void HandleGet(const base::ListValue& args);
  void HandleReload(const base::ListValue& args);
  void HandleOpen(const base::ListValue& args);
  void HandleScreenshot(const base::ListValue& args);
  void HandleBlockElement(const base::ListValue& args);
  void HandleHeight(const base::ListValue& args);
  void HandleClose(const base::ListValue& args);

  raw_ptr<TabStripModel> strip_ = nullptr;
  base::CallbackListSubscription count_subscription_;
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_PANEL_HANDLER_H_
