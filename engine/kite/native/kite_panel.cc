#include "chrome/browser/kite/kite_panel.h"

#include <algorithm>
#include <memory>
#include <utility>

#include "base/functional/bind.h"
#include "base/memory/weak_ptr.h"
#include "base/strings/strcat.h"
#include "chrome/app/chrome_command_ids.h"
#include "chrome/browser/command_updater.h"
#include "chrome/browser/kite/kite_popover.h"
#include "chrome/browser/kite/page_motion.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/ui/browser_window/public/browser_window_interface.h"
#include "chrome/browser/ui/side_panel/side_panel_entry.h"
#include "chrome/browser/ui/side_panel/side_panel_entry_id.h"
#include "chrome/browser/ui/side_panel/side_panel_entry_key.h"
#include "chrome/browser/ui/side_panel/side_panel_native_view.h"
#include "chrome/browser/ui/side_panel/side_panel_registry.h"
#include "chrome/browser/ui/side_panel/side_panel_ui.h"
#include "chrome/browser/ui/singleton_tabs.h"
#include "chrome/browser/ui/tabs/tab_strip_model.h"
#include "chrome/browser/ui/webui/webui_embedding_context.h"
#include "content/public/browser/web_contents.h"
#include "ui/base/metadata/metadata_header_macros.h"
#include "ui/base/metadata/metadata_impl_macros.h"
#include "ui/views/controls/webview/webview.h"
#include "url/gurl.h"

namespace kite {

namespace {

constexpr int kPanelWidth = 400;
constexpr std::string_view kDocked = "scratchpad";

struct PanelCommand {
  int command;
  std::string_view view;
};

constexpr PanelCommand kPanelCommands[] = {
    {IDC_KITE_WORKSPACES, "workspaces"}, {IDC_KITE_SCRATCHPAD, "scratchpad"},
    {IDC_KITE_SHIELD, "shield"},         {IDC_KITE_VPN, "vpn"},
    {IDC_KITE_SYNC, "sync"},
};

GURL DockedAddress() {
  return GURL(base::StrCat({"chrome://kite/panel#", kDocked}));
}

class KitePanelView : public views::WebView {
  METADATA_HEADER(KitePanelView, views::WebView)

 public:
  explicit KitePanelView(BrowserWindowInterface* browser)
      : views::WebView(browser->GetProfile()) {
    content::WebContents* contents = GetWebContents();
    webui::SetBrowserWindowInterface(contents, browser);
    set_allow_accelerators_deprecated(true);
    LoadInitialURL(DockedAddress());
  }

 protected:
  void AddedToWidget() override {
    views::WebView::AddedToWidget();
    PanelArrives(this);
  }
};

BEGIN_METADATA(KitePanelView)
END_METADATA

SidePanelNativeView CreatePanel(base::WeakPtr<BrowserWindowInterface> browser,
                                SidePanelEntryScope& scope) {
  return std::make_unique<KitePanelView>(browser.get());
}

content::WebContents* PageIn(BrowserWindowInterface* browser) {
  return browser->GetTabStripModel()->GetActiveWebContents();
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
  if (browser->GetType() != BrowserWindowInterface::Type::TYPE_NORMAL) {
    ShowSingletonTab(browser, GURL(base::StrCat({"chrome://kite/", view})));
    return;
  }
  if (view != kDocked) {
    TogglePopover(browser, view);
    return;
  }
  SidePanelUI* side_panel = SidePanelUI::From(browser);
  if (!side_panel) {
    return;
  }
  RegisterPanel(browser);
  if (side_panel->IsSidePanelEntryShowing(PanelKey())) {
    CloseDockedPanel(browser);
    return;
  }
  const bool moves =
      !side_panel->IsSidePanelShowing() && PanelOpensOver(PageIn(browser));
  side_panel->Show(PanelKey(), SidePanelOpenTrigger::kToolbarButton, moves);
}

void CloseDockedPanel(BrowserWindowInterface* browser) {
  SidePanelUI* side_panel = SidePanelUI::From(browser);
  if (side_panel && side_panel->IsSidePanelEntryShowing(PanelKey())) {
    const bool moves = PanelLeavesFrom(PageIn(browser));
    side_panel->Close(SidePanelEntryHideReason::kSidePanelClosed, moves);
  }
}

bool IsPanelCommand(int command) {
  return std::ranges::any_of(kPanelCommands, [command](const PanelCommand& item) {
    return item.command == command;
  });
}

bool RunPanelCommand(BrowserWindowInterface* browser, int command) {
  for (const PanelCommand& item : kPanelCommands) {
    if (item.command == command) {
      TogglePanel(browser, item.view);
      return true;
    }
  }
  return false;
}

void EnablePanelCommands(CommandUpdater* commands, bool enabled) {
  for (const PanelCommand& item : kPanelCommands) {
    commands->UpdateCommandEnabled(item.command, enabled);
  }
}

}  // namespace kite
