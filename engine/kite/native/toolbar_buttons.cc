#include "chrome/browser/kite/toolbar_buttons.h"

#include <algorithm>
#include <memory>
#include <optional>
#include <set>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

#include "base/callback_list.h"
#include "base/functional/bind.h"
#include "base/location.h"
#include "base/memory/raw_ptr.h"
#include "base/memory/raw_ref.h"
#include "base/memory/weak_ptr.h"
#include "base/strings/strcat.h"
#include "base/strings/string_number_conversions.h"
#include "base/task/sequenced_task_runner.h"
#include "base/time/time.h"
#include "base/timer/timer.h"
#include "base/values.h"
#include "cc/paint/paint_flags.h"
#include "chrome/app/vector_icons/vector_icons.h"
#include "chrome/browser/kite/containers.h"
#include "chrome/browser/kite/kite_panel.h"
#include "chrome/browser/kite/kite_popover.h"
#include "chrome/browser/kite/password_lock.h"
#include "chrome/browser/kite/tab_grouping.h"
#include "chrome/browser/kite/vpn_service.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/ui/browser_window/public/browser_window_interface.h"
#include "chrome/browser/ui/color/chrome_color_id.h"
#include "chrome/browser/ui/color/chrome_color_mixers.h"
#include "chrome/browser/ui/tabs/tab_strip_model.h"
#include "chrome/browser/ui/tabs/tab_strip_model_observer.h"
#include "chrome/browser/ui/views/toolbar/toolbar_button.h"
#include "chrome/browser/ui/webui/kite/kite_prefs_handler.h"
#include "chrome/browser/ui/webui/kite/kite_workspaces_handler.h"
#include "chrome/browser/ui/webui/theme_source.h"
#include "chrome/common/pref_names.h"
#include "components/download/content/public/all_download_item_notifier.h"
#include "components/download/public/common/download_item.h"
#include "components/password_manager/core/browser/password_store/kite_password_lock.h"
#include "components/prefs/pref_change_registrar.h"
#include "components/prefs/pref_service.h"
#include "components/subresource_filter/content/browser/kite_blocked_count.h"
#include "content/public/browser/download_manager.h"
#include "content/public/browser/url_data_source.h"
#include "content/public/browser/web_contents.h"
#include "third_party/skia/include/core/SkColor.h"
#include "ui/accessibility/ax_enums.mojom.h"
#include "ui/base/metadata/metadata_header_macros.h"
#include "ui/base/metadata/metadata_impl_macros.h"
#include "ui/base/models/image_model.h"
#include "ui/color/color_id.h"
#include "ui/color/color_provider.h"
#include "ui/gfx/canvas.h"
#include "ui/gfx/color_utils.h"
#include "ui/gfx/font.h"
#include "ui/gfx/font_list.h"
#include "ui/gfx/geometry/insets.h"
#include "ui/gfx/geometry/point.h"
#include "ui/gfx/geometry/rect.h"
#include "ui/gfx/geometry/rect_f.h"
#include "ui/gfx/geometry/size.h"
#include "ui/gfx/geometry/vector2d.h"
#include "ui/gfx/image/canvas_image_source.h"
#include "ui/gfx/paint_vector_icon.h"
#include "ui/gfx/skia_paint_util.h"
#include "ui/gfx/text_constants.h"
#include "ui/gfx/vector_icon_types.h"
#include "ui/native_theme/native_theme.h"
#include "ui/views/accessibility/view_accessibility.h"
#include "ui/views/kite_glass.h"
#include "ui/views/layout/box_layout.h"
#include "ui/views/layout/flex_layout_types.h"
#include "ui/views/layout/layout_types.h"
#include "ui/views/view.h"
#include "ui/views/view_class_properties.h"

namespace kite {

namespace {

constexpr int kFirstToHide = 100;
constexpr int kBesideTabs = 6;
constexpr int kBetweenButtons = 2;
constexpr base::TimeDelta kNoteTime = base::Seconds(6);
constexpr float kBarWidth = 18.0f;
constexpr float kBarHeight = 3.0f;
constexpr int kTileSize = 24;
constexpr int kTileCorner = 8;
constexpr int kTileIconSize = 14;
constexpr int kChipCorner = 11;
constexpr int kChipSpacing = 8;
constexpr int kWidestChip = 170;
constexpr int kContainerIconSize = 16;
constexpr float kContainerTint = 0.18f;
constexpr float kContainerEdge = 0.45f;
constexpr float kContainerInk = 0.55f;

void OpenPanel(BrowserWindowInterface* browser, const std::string& view) {
  TogglePanel(browser, view);
}

void ToggleSidebar(BrowserWindowInterface* browser) {
  PrefService* prefs = browser->GetProfile()->GetPrefs();
  prefs->SetBoolean(prefs::kVerticalTabsEnabled,
                    !prefs->GetBoolean(prefs::kVerticalTabsEnabled));
}

class KitePageButton : public ToolbarButton {
  METADATA_HEADER(KitePageButton, ToolbarButton)

 public:
  KitePageButton(BrowserWindowInterface* browser,
                 const std::string& view,
                 const gfx::VectorIcon& icon,
                 const std::u16string& name)
      : KitePageButton(base::BindRepeating(&OpenPanel, browser, view),
                       icon,
                       name) {
    AnchorPopover(browser, view, this);
  }

  KitePageButton(PressedCallback pressed,
                 const gfx::VectorIcon& icon,
                 const std::u16string& name)
      : ToolbarButton(std::move(pressed)) {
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
      : KitePageButton(browser, "shield", kKiteShieldIcon, u"Shield"),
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
    AnchorPopover(browser, "containers", this);
    SetVectorIcon(kKiteContainersIcon);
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
    if (const ui::ColorProvider* colors = GetColorProvider()) {
      const SkColor own = ContainerColor(browser_->GetProfile(), id);
      const SkColor tint = color_utils::AlphaBlend(
          own, colors->GetColor(kColorToolbar), kContainerTint);
      edge_ = color_utils::AlphaBlend(own, tint, kContainerEdge);
      ink_ = color_utils::BlendForMinContrast(
                 color_utils::AlphaBlend(
                     own, colors->GetColor(kColorToolbarButtonText),
                     kContainerInk),
                 tint)
                 .color;
      SetHighlight(name, tint);
      UpdateIcon();
    }
    const std::u16string label = base::StrCat({u"Container: ", name});
    SetTooltipText(label);
    GetViewAccessibility().SetName(label, ax::mojom::NameFrom::kAttribute);
  }

  std::optional<SkColor> GetHighlightTextColor() const override {
    return ink_;
  }

  std::optional<SkColor> GetHighlightBorderColor() const override {
    return edge_;
  }

  SkColor GetForegroundColor(ButtonState state) const override {
    return ink_;
  }

  int GetIconSize() const override { return kContainerIconSize; }

  const raw_ptr<BrowserWindowInterface> browser_;
  raw_ptr<TabStripModel> strip_ = nullptr;
  SkColor ink_ = SK_ColorBLACK;
  SkColor edge_ = SK_ColorTRANSPARENT;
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
    AnchorPopover(browser, "passwords", this);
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

class GlassSettings {
 public:
  explicit GlassSettings(BrowserWindowInterface* browser) {
    prefs_.Init(browser->GetProfile()->GetPrefs());
    prefs_.Add(kKiteUiPrefName,
               base::BindRepeating(&GlassSettings::Use,
                                   base::Unretained(this)));
    Use();
  }

 private:
  void Use() {
    const base::DictValue& choices = prefs_.prefs()->GetDict(kKiteUiPrefName);
    const std::string* motion = choices.FindString("appearance.motion");
    const bool solid =
        choices.FindBool("a11y.reduceTransparency").value_or(false) ||
        choices.FindBool("a11y.forceHighContrast").value_or(false);
    views::KiteGlass::SetAllowed(
        !solid, !motion || (*motion != "reduced" && *motion != "off"));
    const std::string* theme = choices.FindString("appearance.theme");
    if (UseKiteOledColors(theme && *theme == "oled")) {
      base::SequencedTaskRunner::GetCurrentDefault()->PostTask(
          FROM_HERE, base::BindOnce([] {
            ui::NativeTheme::GetInstanceForNativeUi()
                ->NotifyOnNativeThemeUpdated();
          }));
    }
  }

  PrefChangeRegistrar prefs_;
};

class KiteVpnButton : public KitePageButton {
  METADATA_HEADER(KiteVpnButton, KitePageButton)

 public:
  explicit KiteVpnButton(BrowserWindowInterface* browser)
      : KitePageButton(browser, "vpn", kKiteVpnIcon, u"VPN"),
        glass_(browser) {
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
  GlassSettings glass_;
  base::CallbackListSubscription subscription_;
};

BEGIN_METADATA(KiteVpnButton)
END_METADATA

SkColor WorkspaceColor(std::string_view name) {
  constexpr std::pair<std::string_view, SkColor> kColors[] = {
      {"lavender", SkColorSetRGB(0x7C, 0x5C, 0xFF)},
      {"rose", SkColorSetRGB(0xE0, 0x57, 0x9B)},
      {"gold", SkColorSetRGB(0xE8, 0xA3, 0x3A)},
      {"mint", SkColorSetRGB(0x2D, 0xA3, 0x7A)},
      {"slate", SkColorSetRGB(0x5B, 0x6B, 0x8C)},
  };
  for (const auto& [color_name, color] : kColors) {
    if (color_name == name) {
      return color;
    }
  }
  return SkColorSetRGB(0x4A, 0x8B, 0xFF);
}

const gfx::VectorIcon& WorkspaceIcon(std::string_view name) {
  if (name == "browser") {
    return kKiteSpaceBrowserIcon;
  }
  if (name == "reader") {
    return kKiteSpaceReaderIcon;
  }
  if (name == "sparkle") {
    return kKiteSpaceSparkleIcon;
  }
  if (name == "cloud") {
    return kKiteSyncIcon;
  }
  if (name == "stars") {
    return kKiteSpaceStarsIcon;
  }
  if (name == "camera") {
    return kKiteSpaceCameraIcon;
  }
  if (name == "globe") {
    return kKiteSpaceGlobeIcon;
  }
  return kKiteSpaceHomeIcon;
}

class WorkspaceTile : public gfx::CanvasImageSource {
 public:
  WorkspaceTile(SkColor color, const gfx::VectorIcon& icon)
      : gfx::CanvasImageSource(gfx::Size(kTileSize, kTileSize)),
        color_(color),
        icon_(icon) {}

  void Draw(gfx::Canvas* canvas) override {
    cc::PaintFlags fill;
    fill.setAntiAlias(true);
    fill.setShader(gfx::CreateGradientShader(
        gfx::Point(), gfx::Point(0, kTileSize),
        color_utils::AlphaBlend(color_, SK_ColorWHITE, 0.78f), color_));
    canvas->DrawRoundRect(gfx::Rect(size()), kTileCorner, fill);
    constexpr int kAround = (kTileSize - kTileIconSize) / 2;
    canvas->Translate(gfx::Vector2d(kAround, kAround));
    gfx::PaintVectorIcon(canvas, *icon_, kTileIconSize, SK_ColorWHITE);
  }

 private:
  const SkColor color_;
  const raw_ref<const gfx::VectorIcon> icon_;
};

class KiteWorkspaceChip : public KitePageButton {
  METADATA_HEADER(KiteWorkspaceChip, KitePageButton)

 public:
  explicit KiteWorkspaceChip(BrowserWindowInterface* browser)
      : KitePageButton(browser,
                       "workspaces",
                       kKiteWorkspacesIcon,
                       u"Workspaces"),
        browser_(browser) {
    SetHorizontalAlignment(gfx::ALIGN_LEFT);
    SetImageLabelSpacing(kChipSpacing);
    SetMaxSize(gfx::Size(kWidestChip, 0));
    label()->SetFontList(
        label()->font_list().DeriveWithWeight(gfx::Font::Weight::SEMIBOLD));
    SetLayoutInsets(gfx::Insets::TLBR(5, 5, 5, 7));
    prefs_.Init(browser->GetProfile()->GetPrefs());
    prefs_.Add(kKiteWorkspacesPrefName,
               base::BindRepeating(&KiteWorkspaceChip::ShowWorkspace,
                                   base::Unretained(this)));
  }

  void OnThemeChanged() override {
    KitePageButton::OnThemeChanged();
    ShowWorkspace();
  }

  void UpdateIcon() override {
    const WorkspaceLook look = LookOfWorkspace(browser_);
    const ui::ImageModel tile = ui::ImageModel::FromImageSkia(
        gfx::CanvasImageSource::MakeImageSkia<WorkspaceTile>(
            WorkspaceColor(look.color), WorkspaceIcon(look.icon)));
    for (ButtonState state :
         {STATE_NORMAL, STATE_HOVERED, STATE_PRESSED, STATE_DISABLED}) {
      SetImageModel(state, tile);
    }
  }

 protected:
  bool ShouldPaintBorder() const override { return false; }

  int GetRoundedCornerRadius() const override { return kChipCorner; }

 private:
  void ShowWorkspace() {
    if (!GetColorProvider()) {
      return;
    }
    UpdateIcon();
    const std::u16string name = LookOfWorkspace(browser_).name;
    SetText(name);
    SetLabelFor(base::StrCat({u"Workspace: ", name}));
  }

  const raw_ptr<BrowserWindowInterface> browser_;
  PrefChangeRegistrar prefs_;
};

BEGIN_METADATA(KiteWorkspaceChip)
END_METADATA

class KiteWhenSidebarIsOpen {
 public:
  KiteWhenSidebarIsOpen(BrowserWindowInterface* browser, views::View* button)
      : button_(button) {
    prefs_.Init(browser->GetProfile()->GetPrefs());
    prefs_.Add(prefs::kVerticalTabsEnabled,
               base::BindRepeating(&KiteWhenSidebarIsOpen::Update,
                                   base::Unretained(this)));
    Update();
  }

 private:
  void Update() {
    button_->SetVisible(
        prefs_.prefs()->GetBoolean(prefs::kVerticalTabsEnabled));
  }

  const raw_ptr<views::View> button_;
  PrefChangeRegistrar prefs_;
};

class KiteSidebarButton : public KitePageButton {
  METADATA_HEADER(KiteSidebarButton, KitePageButton)

 public:
  KiteSidebarButton(BrowserWindowInterface* browser, bool in_toolbar)
      : KitePageButton(base::BindRepeating(&ToggleSidebar, browser),
                       kKiteSidebarIcon,
                       u"Tabs in a sidebar") {
    if (in_toolbar) {
      visibility_.emplace(browser, this);
    }
  }

 private:
  std::optional<KiteWhenSidebarIsOpen> visibility_;
};

BEGIN_METADATA(KiteSidebarButton)
END_METADATA

class KiteSidebarWorkspacesButton : public KitePageButton {
  METADATA_HEADER(KiteSidebarWorkspacesButton, KitePageButton)

 public:
  explicit KiteSidebarWorkspacesButton(BrowserWindowInterface* browser)
      : KitePageButton(browser,
                       "workspaces",
                       kKiteWorkspacesIcon,
                       u"Workspaces"),
        visibility_(browser, this) {}

 private:
  KiteWhenSidebarIsOpen visibility_;
};

BEGIN_METADATA(KiteSidebarWorkspacesButton)
END_METADATA

class KiteDownloadsButton : public KitePageButton,
                            public download::AllDownloadItemNotifier::Observer {
  METADATA_HEADER(KiteDownloadsButton, KitePageButton)

 public:
  explicit KiteDownloadsButton(BrowserWindowInterface* browser)
      : KitePageButton(browser,
                       "downloads",
                       kKiteDownloadsIcon,
                       u"Downloads"),
        notifier_(browser->GetProfile()->GetDownloadManager(), this) {}

  void OnDownloadCreated(content::DownloadManager* manager,
                         download::DownloadItem* item) override {
    Measure();
  }

  void OnDownloadUpdated(content::DownloadManager* manager,
                         download::DownloadItem* item) override {
    Measure();
    if (item->IsTransient() || !running_.contains(item->GetGuid())) {
      if (item->GetState() == download::DownloadItem::IN_PROGRESS &&
          !item->IsTransient()) {
        running_.insert(item->GetGuid());
      }
      return;
    }
    if (item->GetState() != download::DownloadItem::IN_PROGRESS) {
      running_.erase(item->GetGuid());
      if (item->GetState() == download::DownloadItem::COMPLETE) {
        Announce(u"Done");
      }
    } else if (item->IsDangerous() || item->IsInsecure()) {
      running_.erase(item->GetGuid());
      Announce(u"Check");
    }
  }

 protected:
  void PaintButtonContents(gfx::Canvas* canvas) override {
    KitePageButton::PaintButtonContents(canvas);
    if (!part_done_ || !GetColorProvider()) {
      return;
    }
    const gfx::RectF track(width() / 2.0f - kBarWidth / 2.0f,
                           height() - kBarHeight - 2.0f, kBarWidth, kBarHeight);
    cc::PaintFlags flags;
    flags.setAntiAlias(true);
    flags.setColor(SkColorSetA(
        GetColorProvider()->GetColor(ui::kColorSysOnSurfaceSubtle), 0x55));
    canvas->DrawRoundRect(track, kBarHeight / 2.0f, flags);
    gfx::RectF done = track;
    done.set_width(std::max(kBarHeight, track.width() * *part_done_));
    flags.setColor(GetColorProvider()->GetColor(ui::kColorSysPrimary));
    canvas->DrawRoundRect(done, kBarHeight / 2.0f, flags);
  }

 private:
  void Measure() {
    std::optional<float> part;
    if (content::DownloadManager* manager = notifier_.GetManager()) {
      content::DownloadManager::DownloadVector items;
      manager->GetAllDownloads(&items);
      double received = 0;
      double total = 0;
      for (const download::DownloadItem* item : items) {
        if (item->GetState() == download::DownloadItem::IN_PROGRESS &&
            !item->IsTransient()) {
          part = 0.0f;
          if (item->GetTotalBytes() > 0) {
            received += item->GetReceivedBytes();
            total += item->GetTotalBytes();
          }
        }
      }
      if (total > 0) {
        part = static_cast<float>(std::min(1.0, received / total));
      }
    }
    if (part.has_value() != part_done_.has_value()) {
      SetLabelFor(part ? u"Downloads in progress" : u"Downloads");
    }
    if (part != part_done_) {
      part_done_ = part;
      SchedulePaint();
    }
  }

  void Announce(const std::u16string& note) {
    if (!GetColorProvider()) {
      return;
    }
    SetHighlight(note, std::nullopt);
    timer_.Start(FROM_HERE, kNoteTime,
                 base::BindOnce(&KiteDownloadsButton::ClearNote,
                                base::Unretained(this)));
  }

  void ClearNote() { SetHighlight(std::u16string(), std::nullopt); }

  download::AllDownloadItemNotifier notifier_;
  std::optional<float> part_done_;
  std::set<std::string> running_;
  base::OneShotTimer timer_;
};

BEGIN_METADATA(KiteDownloadsButton)
END_METADATA

class KiteStripStart : public views::View {
  METADATA_HEADER(KiteStripStart, views::View)

 public:
  explicit KiteStripStart(BrowserWindowInterface* browser) {
    SetLayoutManager(std::make_unique<views::BoxLayout>(
                         views::BoxLayout::Orientation::kHorizontal,
                         gfx::Insets(), kBetweenButtons))
        ->set_cross_axis_alignment(views::LayoutAlignment::kCenter);
    AddChildView(std::make_unique<KiteSidebarButton>(browser, false));
    AddChildView(std::make_unique<KiteWorkspaceChip>(browser));
    AddChildView(std::make_unique<KitePageButton>(
        browser, "scratchpad", kKiteNoteIcon, u"Scratchpad"));
    SetProperty(views::kCrossAxisAlignmentKey, views::LayoutAlignment::kCenter);
    SetProperty(views::kMarginsKey, gfx::Insets::TLBR(0, kBesideTabs, 0, 2));
  }
};

BEGIN_METADATA(KiteStripStart)
END_METADATA

}  // namespace

std::unique_ptr<views::View> CreateTabStripButtons(
    BrowserWindowInterface* browser) {
  return std::make_unique<KiteStripStart>(browser);
}

std::unique_ptr<views::View> CreateShieldButton(
    BrowserWindowInterface* browser) {
  return std::make_unique<KiteShieldButton>(browser);
}

std::unique_ptr<views::View> CreateDownloadsButton(
    BrowserWindowInterface* browser) {
  return std::make_unique<KiteDownloadsButton>(browser);
}

std::vector<std::unique_ptr<ToolbarButton>> CreateToolbarButtons(
    BrowserWindowInterface* browser) {
  Profile* profile = browser->GetProfile();
  content::URLDataSource::Add(profile, std::make_unique<ThemeSource>(profile));
  std::vector<std::unique_ptr<ToolbarButton>> buttons;
  buttons.push_back(std::make_unique<KiteContainerButton>(browser));
  buttons.push_back(std::make_unique<KiteUnlockButton>(browser));
  buttons.push_back(std::make_unique<KiteSidebarButton>(browser, true));
  buttons.push_back(std::make_unique<KiteSidebarWorkspacesButton>(browser));
  buttons.push_back(std::make_unique<KiteVpnButton>(browser));
  return buttons;
}

}  // namespace kite
