#include "chrome/browser/ui/webui/kite/kite_panel_handler.h"

#include <optional>
#include <string>
#include <utility>

#include "base/functional/bind.h"
#include "base/location.h"
#include "base/memory/weak_ptr.h"
#include "base/task/single_thread_task_runner.h"
#include "chrome/app/chrome_command_ids.h"
#include "chrome/browser/content_settings/host_content_settings_map_factory.h"
#include "chrome/browser/kite/element_blocker.h"
#include "chrome/browser/kite/kite_panel.h"
#include "chrome/browser/kite/kite_popover.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/ui/browser_commands.h"
#include "chrome/browser/ui/browser_window/public/browser_window_interface.h"
#include "chrome/browser/ui/singleton_tabs.h"
#include "chrome/browser/ui/tabs/tab_strip_model.h"
#include "chrome/browser/ui/webui/webui_embedding_context.h"
#include "components/content_settings/core/browser/host_content_settings_map.h"
#include "components/content_settings/core/common/content_settings.h"
#include "components/content_settings/core/common/content_settings_types.h"
#include "components/subresource_filter/content/browser/kite_blocked_count.h"
#include "content/public/browser/navigation_controller.h"
#include "content/public/browser/navigation_entry.h"
#include "content/public/browser/reload_type.h"
#include "content/public/browser/web_contents.h"
#include "content/public/browser/web_ui.h"
#include "content/public/common/url_constants.h"
#include "url/gurl.h"

KitePanelHandler::KitePanelHandler() = default;

KitePanelHandler::~KitePanelHandler() {
  StopFollowing();
}

BrowserWindowInterface* KitePanelHandler::window() {
  return webui::GetBrowserWindowInterface(web_ui()->GetWebContents());
}

void KitePanelHandler::RegisterMessages() {
  web_ui()->RegisterMessageCallback(
      "kitePanelGet", base::BindRepeating(&KitePanelHandler::HandleGet,
                                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kitePanelReload", base::BindRepeating(&KitePanelHandler::HandleReload,
                                             base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kitePanelOpen", base::BindRepeating(&KitePanelHandler::HandleOpen,
                                           base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kitePanelScreenshot",
      base::BindRepeating(&KitePanelHandler::HandleScreenshot,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kitePanelBlockElement",
      base::BindRepeating(&KitePanelHandler::HandleBlockElement,
                          base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kitePanelHeight", base::BindRepeating(&KitePanelHandler::HandleHeight,
                                             base::Unretained(this)));
  web_ui()->RegisterMessageCallback(
      "kitePanelClose", base::BindRepeating(&KitePanelHandler::HandleClose,
                                            base::Unretained(this)));
}

void KitePanelHandler::OnJavascriptDisallowed() {
  StopFollowing();
}

void KitePanelHandler::Follow(content::WebContents* contents) {
  count_subscription_ = {};
  Observe(contents);
  if (contents) {
    count_subscription_ =
        subresource_filter::KiteBlockedCount::For(contents)->AddCallback(
            base::BindRepeating(&KitePanelHandler::Tell,
                                base::Unretained(this)));
  }
}

void KitePanelHandler::StopFollowing() {
  count_subscription_ = {};
  Observe(nullptr);
  if (strip_) {
    strip_->RemoveObserver(this);
    strip_ = nullptr;
  }
}

base::DictValue KitePanelHandler::Snapshot() {
  base::DictValue result;
  content::WebContents* page = web_contents();
  const GURL address = page ? page->GetLastCommittedURL() : GURL();
  const bool is_website = address.SchemeIsHTTPOrHTTPS();
  result.Set("site", is_website ? address.GetHost() : std::string());
  result.Set("blocked",
             page ? subresource_filter::KiteBlockedCount::For(page)->count()
                  : 0);
  HostContentSettingsMap* settings =
      HostContentSettingsMapFactory::GetForProfile(
          Profile::FromWebUI(web_ui()));
  result.Set("shield",
             settings->GetDefaultContentSetting(ContentSettingsType::ADS) !=
                 CONTENT_SETTING_ALLOW);
  result.Set("protected",
             is_website &&
                 settings->GetContentSetting(address, address,
                                             ContentSettingsType::ADS) !=
                     CONTENT_SETTING_ALLOW);
  return result;
}

void KitePanelHandler::Tell() {
  if (IsJavascriptAllowed()) {
    FireWebUIListener("kite-panel-changed", Snapshot());
  }
}

void KitePanelHandler::OnTabStripModelChanged(
    TabStripModel* tab_strip_model,
    const TabStripModelChange& change,
    const TabStripSelectionChange& selection) {
  if (selection.active_tab_changed()) {
    Follow(tab_strip_model->GetActiveWebContents());
    Tell();
  }
}

void KitePanelHandler::OnTabStripModelDestroyed(
    TabStripModel* tab_strip_model) {
  StopFollowing();
}

void KitePanelHandler::PrimaryPageChanged(content::Page& page) {
  Tell();
}

void KitePanelHandler::TitleWasSet(content::NavigationEntry* entry) {
  Tell();
}

void KitePanelHandler::HandleGet(const base::ListValue& args) {
  if (args.size() != 1 || !args[0].is_string()) {
    return;
  }
  AllowJavascript();
  if (BrowserWindowInterface* browser = window(); browser && !strip_) {
    strip_ = browser->GetTabStripModel();
    strip_->AddObserver(this);
    Follow(strip_->GetActiveWebContents());
  }
  ResolveJavascriptCallback(args[0], Snapshot());
}

void KitePanelHandler::HandleReload(const base::ListValue& args) {
  if (content::WebContents* page = web_contents()) {
    page->GetController().Reload(content::ReloadType::NORMAL, false);
  }
}

void KitePanelHandler::HandleOpen(const base::ListValue& args) {
  BrowserWindowInterface* browser = window();
  if (!browser || args.size() != 1 || !args[0].is_string()) {
    return;
  }
  const GURL address(args[0].GetString());
  if (address.is_valid() &&
      (address.SchemeIsHTTPOrHTTPS() ||
       (address.SchemeIs(content::kChromeUIScheme) &&
        (address.GetHost() == "kite" || address.GetHost() == "settings" ||
         address.GetHost() == "extensions")))) {
    ShowSingletonTab(browser, address);
  }
}

void KitePanelHandler::HandleScreenshot(const base::ListValue& args) {
  if (BrowserWindowInterface* browser = window()) {
    chrome::ExecuteCommand(browser, IDC_SHARING_HUB_SCREENSHOT);
  }
}

void KitePanelHandler::HandleBlockElement(const base::ListValue& args) {
  content::WebContents* page = web_contents();
  if (!kite::ElementBlocker::WorksOn(page)) {
    return;
  }
  kite::ElementBlocker::Start(page, std::nullopt);
  page->Focus();
  HandleClose(base::ListValue());
}

void KitePanelHandler::HandleHeight(const base::ListValue& args) {
  BrowserWindowInterface* browser = window();
  if (browser && args.size() == 1 && args[0].is_int()) {
    kite::ResizePopover(browser, args[0].GetInt());
  }
}

void KitePanelHandler::HandleClose(const base::ListValue& args) {
  BrowserWindowInterface* browser = window();
  if (!browser) {
    return;
  }
  const bool docked = args.size() == 1 && args[0].is_bool() && args[0].GetBool();
  base::SingleThreadTaskRunner::GetCurrentDefault()->PostTask(
      FROM_HERE, base::BindOnce(
                     [](base::WeakPtr<BrowserWindowInterface> target,
                        bool is_docked) {
                       if (!target) {
                         return;
                       }
                       if (is_docked) {
                         kite::CloseDockedPanel(target.get());
                       } else {
                         kite::ClosePopover(target.get());
                       }
                     },
                     browser->GetWeakPtr(), docked));
}
