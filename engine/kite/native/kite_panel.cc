#include "chrome/browser/kite/kite_panel.h"

#include <memory>
#include <string>
#include <utility>
#include <vector>

#include "base/functional/bind.h"
#include "base/logging.h"
#include "base/memory/weak_ptr.h"
#include "base/no_destructor.h"
#include "base/strings/strcat.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/ui/browser_window/public/browser_window_interface.h"
#include "chrome/browser/ui/side_panel/side_panel_entry.h"
#include "chrome/browser/ui/side_panel/side_panel_entry_id.h"
#include "chrome/browser/ui/side_panel/side_panel_entry_key.h"
#include "chrome/browser/ui/side_panel/side_panel_native_view.h"
#include "chrome/browser/ui/side_panel/side_panel_registry.h"
#include "chrome/browser/ui/side_panel/side_panel_ui.h"
#include "chrome/browser/ui/singleton_tabs.h"
#include "chrome/browser/ui/webui/webui_embedding_context.h"
#include "content/public/browser/navigation_controller.h"
#include "content/public/browser/web_contents.h"
#include "content/public/common/referrer.h"
#include "ui/base/metadata/metadata_header_macros.h"
#include "ui/base/metadata/metadata_impl_macros.h"
#include "ui/base/page_transition_types.h"
#include "ui/views/controls/webview/webview.h"
#include "url/gurl.h"

namespace kite {

namespace {

constexpr int kPanelWidth = 400;

struct OpenPanel {
  base::WeakPtr<BrowserWindowInterface> browser;
  base::WeakPtr<content::WebContents> contents;
};

std::vector<OpenPanel>& OpenPanels() {
  static base::NoDestructor<std::vector<OpenPanel>> panels;
  std::erase_if(*panels, [](const OpenPanel& panel) {
    return !panel.browser || !panel.contents;
  });
  return *panels;
}

std::string& NextView() {
  static base::NoDestructor<std::string> view("shield");
  return *view;
}

GURL AddressOf(std::string_view view) {
  return GURL(base::StrCat({"chrome://kite/panel#", view}));
}

content::WebContents* ContentsIn(BrowserWindowInterface* browser) {
  for (const OpenPanel& panel : OpenPanels()) {
    if (panel.browser.get() == browser) {
      return panel.contents.get();
    }
  }
  return nullptr;
}

class KitePanelView : public views::WebView {
  METADATA_HEADER(KitePanelView, views::WebView)

 public:
  explicit KitePanelView(BrowserWindowInterface* browser)
      : views::WebView(browser->GetProfile()) {
    content::WebContents* contents = GetWebContents();
    webui::SetBrowserWindowInterface(contents, browser);
    set_allow_accelerators_deprecated(true);
    OpenPanels().push_back({browser->GetWeakPtr(), contents->GetWeakPtr()});
    LoadInitialURL(AddressOf(NextView()));
    LOG(WARNING) << "Kite panel: page created for " << NextView();
  }
};

BEGIN_METADATA(KitePanelView)
END_METADATA

SidePanelNativeView CreatePanel(base::WeakPtr<BrowserWindowInterface> browser,
                                SidePanelEntryScope& scope) {
  LOG(WARNING) << "Kite panel: creating the view, window " << bool(browser);
  return std::make_unique<KitePanelView>(browser.get());
}

SidePanelEntryKey PanelKey() {
  return SidePanelEntryKey(SidePanelEntryId::kKite);
}

void RegisterPanel(BrowserWindowInterface* browser) {
  SidePanelRegistry* registry = SidePanelRegistry::From(browser);
  if (registry->GetEntryForKey(PanelKey())) {
    return;
  }
  auto entry = std::make_unique<SidePanelEntry>(
      PanelKey(), base::BindRepeating(&CreatePanel, browser->GetWeakPtr()),
      base::BindRepeating([]() { return kPanelWidth; }));
  entry->set_should_show_header(false);
  entry->set_should_show_ephemerally_in_toolbar(false);
  registry->Register(std::move(entry));
}

}  // namespace

void TogglePanel(BrowserWindowInterface* browser, std::string_view view) {
  SidePanelUI* side_panel = SidePanelUI::From(browser);
  LOG(WARNING) << "Kite panel: toggle " << view << ", side panel "
               << bool(side_panel) << ", window type "
               << static_cast<int>(browser->GetType());
  if (!side_panel ||
      browser->GetType() != BrowserWindowInterface::Type::TYPE_NORMAL) {
    ShowSingletonTab(browser, GURL(base::StrCat({"chrome://kite/", view})));
    return;
  }
  RegisterPanel(browser);
  NextView() = std::string(view);
  content::WebContents* contents = ContentsIn(browser);
  if (contents && side_panel->IsSidePanelEntryShowing(PanelKey())) {
    const GURL address = AddressOf(view);
    if (contents->GetLastCommittedURL() == address) {
      side_panel->Close();
      return;
    }
    contents->GetController().LoadURL(address, content::Referrer(),
                                      ui::PAGE_TRANSITION_AUTO_TOPLEVEL,
                                      std::string());
    return;
  }
  LOG(WARNING) << "Kite panel: showing, registered "
               << bool(SidePanelRegistry::From(browser)->GetEntryForKey(
                      PanelKey()));
  side_panel->Show(PanelKey(), SidePanelOpenTrigger::kToolbarButton);
  LOG(WARNING) << "Kite panel: shown "
               << side_panel->IsSidePanelEntryShowing(PanelKey());
}

void ClosePanel(BrowserWindowInterface* browser) {
  SidePanelUI* side_panel = SidePanelUI::From(browser);
  if (side_panel && side_panel->IsSidePanelEntryShowing(PanelKey())) {
    side_panel->Close();
  }
}

}  // namespace kite
