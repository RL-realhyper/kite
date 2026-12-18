#include "chrome/browser/kite/toolbar_buttons.h"

#include <optional>
#include <string>
#include <utility>

#include "base/callback_list.h"
#include "base/functional/bind.h"
#include "base/memory/raw_ptr.h"
#include "base/memory/raw_ref.h"
#include "base/memory/weak_ptr.h"
#include "base/strings/strcat.h"
#include "base/strings/string_number_conversions.h"
#include "base/values.h"
#include "chrome/app/chrome_command_ids.h"
#include "chrome/app/vector_icons/vector_icons.h"
#include "chrome/browser/kite/containers.h"
#include "chrome/browser/kite/kite_panel.h"
#include "chrome/browser/kite/password_lock.h"
#include "chrome/browser/kite/tab_grouping.h"
#include "chrome/browser/kite/vpn_service.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/ui/browser_commands.h"
#include "chrome/browser/ui/browser_window/public/browser_window_interface.h"
#include "chrome/browser/ui/tabs/tab_strip_model.h"
#include "chrome/browser/ui/tabs/tab_strip_model_observer.h"
#include "chrome/browser/ui/views/toolbar/toolbar_button.h"
#include "chrome/common/pref_names.h"
#include "components/password_manager/core/browser/password_store/kite_password_lock.h"
#include "components/prefs/pref_change_registrar.h"
#include "components/prefs/pref_service.h"
#include "components/subresource_filter/content/browser/kite_blocked_count.h"
#include "content/public/browser/web_contents.h"
#include "ui/accessibility/ax_enums.mojom.h"
#include "ui/base/metadata/metadata_header_macros.h"
#include "ui/base/metadata/metadata_impl_macros.h"
#include "ui/base/window_open_disposition_utils.h"
#include "ui/color/color_id.h"
#include "ui/color/color_provider.h"
#include "ui/events/event.h"
#include "ui/gfx/geometry/insets.h"
#include "ui/gfx/vector_icon_types.h"
#include "ui/views/accessibility/view_accessibility.h"
#include "ui/views/layout/flex_layout_types.h"
#include "ui/views/view.h"
#include "ui/views/view_class_properties.h"

namespace kite {

namespace {

constexpr int kFirstToHide = 100;
constexpr int kBesideTabs = 6;

void RunCommand(BrowserWindowInterface* browser,
                int command,
                const ui::Event& event) {
  chrome::ExecuteCommandWithDisposition(
      browser, command, ui::DispositionFromEventFlags(event.flags()));
}

class KitePageButton : public ToolbarButton {
  METADATA_HEADER(KitePageButton, ToolbarButton)

 public:
  KitePageButton(BrowserWindowInterface* browser,
                 int command,
                 const gfx::VectorIcon& icon,
                 const std::u16string& name)
      : ToolbarButton(base::BindRepeating(&RunCommand, browser, command)) {
    SetVectorIcon(icon);
    SetLabelFor(name);
    SetProperty(views::kFlexBehaviorKey,
                views::FlexSpecification(
                    views::LayoutOrientation::kHorizontal,
                    views::MinimumFlexSizeRule::kPreferredSnapToZero,
                    views::MaximumFlexSizeRule::kPreferred)
                    .WithOrder(kFirstToHide));
  }

 protected:
  void SetLabelFor(const std::u16string& name) {
    SetTooltipText(name);
    GetViewAccessibility().SetName(name, ax::mojom::NameFrom::kAttribute);
  }
};

BEGIN_METADATA(KitePageButton)
END_METADATA

class KiteShieldButton : public KitePageButton, public TabStripModelObserver {
  METADATA_HEADER(KiteShieldButton, KitePageButton)

 public:
  explicit KiteShieldButton(BrowserWindowInterface* browser)
      : KitePageButton(browser, IDC_KITE_SHIELD, kKiteShieldIcon, u"Shield"),
        browser_(browser) {
    strip_ = browser->GetTabStripModel();
    strip_->AddObserver(this);
    Follow(strip_->GetActiveWebContents());
  }

  ~KiteShieldButton() override {
    if (strip_) {
      strip_->RemoveObserver(this);
    }
  }

  void OnTabStripModelChanged(
      TabStripModel* tab_strip_model,
      const TabStripModelChange& change,
      const TabStripSelectionChange& selection) override {
    if (selection.active_tab_changed()) {
      Follow(tab_strip_model->GetActiveWebContents());
    }
    if (change.type() == TabStripModelChange::kInserted &&
        change.GetInsert()->contents.size() == 1) {
      GroupWithRelatedTabs(browser_, change.GetInsert()->contents[0].contents);
    }
  }

  void OnTabStripModelDestroyed(TabStripModel* tab_strip_model) override {
    subscription_ = {};
    strip_->RemoveObserver(this);
    strip_ = nullptr;
  }

  void OnThemeChanged() override {
    KitePageButton::OnThemeChanged();
    ShowCount();
  }

 private:
  void Follow(content::WebContents* page) {
    subscription_ = {};
    page_ = page ? page->GetWeakPtr() : nullptr;
    if (page) {
      subscription_ =
          subresource_filter::KiteBlockedCount::For(page)->AddCallback(
              base::BindRepeating(&KiteShieldButton::ShowCount,
                                  base::Unretained(this)));
    }
    ShowCount();
  }

  void ShowCount() {
    if (!GetColorProvider()) {
      return;
    }
    const int count =
        page_ ? subresource_filter::KiteBlockedCount::For(page_.get())->count()
              : 0;
    const std::u16string text =
        count > 99 ? u"99+" : count ? base::NumberToString16(count) : u"";
    SetHighlight(text, std::nullopt);
    SetLabelFor(count ? base::StrCat({u"Shield: ", text, u" stopped"})
                      : u"Shield");
  }

  const raw_ptr<BrowserWindowInterface> browser_;
  raw_ptr<TabStripModel> strip_ = nullptr;
  base::WeakPtr<content::WebContents> page_;
  base::CallbackListSubscription subscription_;
};

BEGIN_METADATA(KiteShieldButton)
END_METADATA

class KiteContainerButton : public ToolbarButton, public TabStripModelObserver {
  METADATA_HEADER(KiteContainerButton, ToolbarButton)

 public:
  explicit KiteContainerButton(BrowserWindowInterface* browser)
      : ToolbarButton(base::BindRepeating(
            [](BrowserWindowInterface* window) {
              TogglePanel(window, "containers");
            },
            browser)),
        browser_(browser) {
    strip_ = browser->GetTabStripModel();
    strip_->AddObserver(this);
    Show(strip_->GetActiveWebContents());
  }

  ~KiteContainerButton() override {
    if (strip_) {
      strip_->RemoveObserver(this);
    }
  }

  void OnTabStripModelChanged(
      TabStripModel* tab_strip_model,
      const TabStripModelChange& change,
      const TabStripSelectionChange& selection) override {
    Show(tab_strip_model->GetActiveWebContents());
  }

  void OnTabStripModelDestroyed(TabStripModel* tab_strip_model) override {
    strip_->RemoveObserver(this);
    strip_ = nullptr;
  }

  void OnThemeChanged() override {
    ToolbarButton::OnThemeChanged();
    if (strip_) {
      Show(strip_->GetActiveWebContents());
    }
  }

 private:
  void Show(content::WebContents* page) {
    const std::string id = ContainerOf(page);
    SetVisible(!id.empty());
    if (id.empty()) {
      return;
    }
    const std::u16string name = ContainerName(browser_->GetProfile(), id);
    if (GetColorProvider()) {
      SetHighlight(name, ContainerColor(browser_->GetProfile(), id));
    }
    const std::u16string label = base::StrCat({u"Container: ", name});
    SetTooltipText(label);
    GetViewAccessibility().SetName(label, ax::mojom::NameFrom::kAttribute);
  }

  const raw_ptr<BrowserWindowInterface> browser_;
  raw_ptr<TabStripModel> strip_ = nullptr;
};

BEGIN_METADATA(KiteContainerButton)
END_METADATA

class KiteUnlockButton : public ToolbarButton {
  METADATA_HEADER(KiteUnlockButton, ToolbarButton)

 public:
  explicit KiteUnlockButton(BrowserWindowInterface* browser)
      : ToolbarButton(base::BindRepeating(
            [](BrowserWindowInterface* window) {
              TogglePanel(window, "passwords");
            },
            browser)),
        lock_(PasswordLockFor(browser->GetProfile())) {
    const std::u16string label = u"Unlock your saved passwords";
    SetVectorIcon(kKiteKeyIcon);
    SetTooltipText(label);
    GetViewAccessibility().SetName(label, ax::mojom::NameFrom::kAttribute);
    subscription_ = lock_->AddCallback(base::BindRepeating(
        &KiteUnlockButton::Update, base::Unretained(this)));
    Update();
  }

 private:
  void Update() { SetVisible(lock_->wanted()); }

  const raw_ref<password_manager::KitePasswordLock> lock_;
  base::CallbackListSubscription subscription_;
};

BEGIN_METADATA(KiteUnlockButton)
END_METADATA

class KiteVpnButton : public KitePageButton {
  METADATA_HEADER(KiteVpnButton, KitePageButton)

 public:
  explicit KiteVpnButton(BrowserWindowInterface* browser)
      : KitePageButton(browser, IDC_KITE_VPN, kKiteVpnIcon, u"VPN") {
    subscription_ = VpnService::Get().AddCallback(base::BindRepeating(
        &KiteVpnButton::OnVpnChanged, base::Unretained(this)));
    OnVpnChanged();
  }

 protected:
  SkColor GetForegroundColor(ButtonState state) const override {
    if (connected_ && state != STATE_DISABLED && GetColorProvider()) {
      return GetColorProvider()->GetColor(ui::kColorSysPrimary);
    }
    return ToolbarButton::GetForegroundColor(state);
  }

 private:
  void OnVpnChanged() {
    const base::DictValue state = VpnService::Get().Snapshot();
    const bool on = state.FindBool("on").value_or(false);
    connected_ = on && state.FindBool("verified").value_or(false);
    SetLabelFor(connected_ ? u"VPN is on" : on ? u"VPN is connecting" : u"VPN");
    if (GetColorProvider()) {
      UpdateIcon();
    }
  }

  bool connected_ = false;
  base::CallbackListSubscription subscription_;
};

BEGIN_METADATA(KiteVpnButton)
END_METADATA

class KiteSidebarWorkspacesButton : public KitePageButton {
  METADATA_HEADER(KiteSidebarWorkspacesButton, KitePageButton)

 public:
  explicit KiteSidebarWorkspacesButton(BrowserWindowInterface* browser)
      : KitePageButton(browser,
                       IDC_KITE_WORKSPACES,
                       kKiteWorkspacesIcon,
                       u"Workspaces") {
    prefs_.Init(browser->GetProfile()->GetPrefs());
    prefs_.Add(prefs::kVerticalTabsEnabled,
               base::BindRepeating(&KiteSidebarWorkspacesButton::Update,
                                   base::Unretained(this)));
    Update();
  }

 private:
  void Update() {
    SetVisible(prefs_.prefs()->GetBoolean(prefs::kVerticalTabsEnabled));
  }

  PrefChangeRegistrar prefs_;
};

BEGIN_METADATA(KiteSidebarWorkspacesButton)
END_METADATA

}  // namespace

std::unique_ptr<views::View> CreateTabStripButton(
    BrowserWindowInterface* browser) {
  auto button = std::make_unique<KitePageButton>(
      browser, IDC_KITE_WORKSPACES, kKiteWorkspacesIcon, u"Workspaces");
  button->SetProperty(views::kCrossAxisAlignmentKey,
                      views::LayoutAlignment::kCenter);
  button->SetProperty(views::kMarginsKey,
                      gfx::Insets::TLBR(0, kBesideTabs, 0, 0));
  return button;
}

std::vector<std::unique_ptr<ToolbarButton>> CreateToolbarButtons(
    BrowserWindowInterface* browser) {
  std::vector<std::unique_ptr<ToolbarButton>> buttons;
  buttons.push_back(std::make_unique<KiteContainerButton>(browser));
  buttons.push_back(std::make_unique<KiteUnlockButton>(browser));
  buttons.push_back(std::make_unique<KiteShieldButton>(browser));
  buttons.push_back(std::make_unique<KiteVpnButton>(browser));
  buttons.push_back(std::make_unique<KiteSidebarWorkspacesButton>(browser));
  return buttons;
}

}  // namespace kite
