#include "chrome/browser/kite/kite_menu_rows.h"

#include <memory>
#include <optional>
#include <string>
#include <utility>
#include <vector>

#include "base/functional/bind.h"
#include "base/memory/raw_ptr.h"
#include "base/memory/weak_ptr.h"
#include "cc/paint/paint_flags.h"
#include "chrome/browser/kite/vpn_route.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/ui/browser_window/public/browser_window_interface.h"
#include "chrome/browser/ui/tabs/vertical_tab_strip_state_controller.h"
#include "chrome/common/pref_names.h"
#include "components/prefs/pref_service.h"
#include "ui/accessibility/ax_enums.mojom.h"
#include "ui/base/metadata/metadata_header_macros.h"
#include "ui/base/metadata/metadata_impl_macros.h"
#include "ui/color/color_id.h"
#include "ui/color/color_provider.h"
#include "ui/gfx/canvas.h"
#include "ui/gfx/color_utils.h"
#include "ui/gfx/font.h"
#include "ui/gfx/font_list.h"
#include "ui/gfx/geometry/insets.h"
#include "ui/gfx/geometry/rect_f.h"
#include "ui/views/accessibility/view_accessibility.h"
#include "ui/views/border.h"
#include "ui/views/controls/button/label_button.h"
#include "ui/views/controls/label.h"
#include "ui/views/controls/menu/menu_config.h"
#include "ui/views/controls/menu/menu_item_view.h"
#include "ui/views/layout/box_layout.h"
#include "ui/views/layout/box_layout_view.h"
#include "ui/views/view.h"

namespace kite {

namespace {

enum class Sidebar { kOn, kAutohide, kOff };

constexpr char kHideSidebar[] = "kite.hide_tab_sidebar";
constexpr int kRowEnd = 6;
constexpr int kPillEnd = 12;

Sidebar GetSidebar(BrowserWindowInterface* browser) {
  const PrefService* prefs = browser->GetProfile()->GetPrefs();
  if (!prefs->GetBoolean(prefs::kVerticalTabsEnabled)) {
    return Sidebar::kOff;
  }
  return prefs->GetBoolean(prefs::kVerticalTabsExpandOnHoverEnabled) &&
                 prefs->GetBoolean(kHideSidebar)
             ? Sidebar::kAutohide
             : Sidebar::kOn;
}

void SetSidebar(BrowserWindowInterface* browser, Sidebar choice) {
  PrefService* prefs = browser->GetProfile()->GetPrefs();
  prefs->SetBoolean(prefs::kVerticalTabsEnabled, choice != Sidebar::kOff);
  if (choice == Sidebar::kOff) {
    return;
  }
  const bool autohide = choice == Sidebar::kAutohide;
  prefs->SetBoolean(prefs::kVerticalTabsExpandOnHoverEnabled, autohide);
  prefs->SetBoolean(kHideSidebar, autohide);
  auto* sidebar = tabs::VerticalTabStripStateController::From(browser);
  if (sidebar && sidebar->IsCollapsed() != autohide) {
    sidebar->RequestCollapse(autohide);
  }
}

gfx::FontList SmallFont() {
  return views::MenuConfig::instance().font_list.Derive(
      -1, gfx::Font::NORMAL, gfx::Font::Weight::MEDIUM);
}

bool IsDark(const views::View* view) {
  return color_utils::IsDark(
      view->GetColorProvider()->GetColor(ui::kColorMenuBackground));
}

void FillPill(gfx::Canvas* canvas, const views::View* view, SkColor color) {
  const gfx::RectF bounds(view->GetLocalBounds());
  cc::PaintFlags flags;
  flags.setAntiAlias(true);
  flags.setColor(color);
  canvas->DrawRoundRect(bounds, bounds.height() / 2, flags);
}

SkColor SunkenColor(const views::View* view) {
  return SkColorSetA(
      view->GetColorProvider()->GetColor(ui::kColorMenuItemForeground), 0x14);
}

class ChoiceButton : public views::LabelButton {
  METADATA_HEADER(ChoiceButton, views::LabelButton)

 public:
  ChoiceButton(PressedCallback callback, const std::u16string& text)
      : views::LabelButton(std::move(callback), text) {
    SetFocusBehavior(FocusBehavior::ALWAYS);
    SetBorder(views::CreateEmptyBorder(gfx::Insets::VH(4, 10)));
    label()->SetFontList(SmallFont());
    label()->SetAutoColorReadabilityEnabled(false);
    GetViewAccessibility().SetRole(ax::mojom::Role::kMenuItemRadio);
    SetChosen(false);
  }

  void SetChosen(bool chosen) {
    chosen_ = chosen;
    for (ButtonState state : {STATE_NORMAL, STATE_HOVERED, STATE_PRESSED}) {
      SetTextColor(state, chosen || state != STATE_NORMAL
                              ? ui::kColorMenuItemForeground
                              : ui::kColorMenuItemForegroundSecondary);
    }
    GetViewAccessibility().SetCheckedState(
        chosen ? ax::mojom::CheckedState::kTrue
               : ax::mojom::CheckedState::kFalse);
    SchedulePaint();
  }

  void OnPaintBackground(gfx::Canvas* canvas) override {
    if (chosen_) {
      FillPill(canvas, this,
               IsDark(this) ? SkColorSetA(SK_ColorWHITE, 0x2E)
                            : SkColorSetA(SK_ColorWHITE, 0xF2));
    } else if (GetState() == STATE_HOVERED) {
      FillPill(canvas, this, SunkenColor(this));
    }
  }

 private:
  bool chosen_ = false;
};

BEGIN_METADATA(ChoiceButton)
END_METADATA

class ChoiceGroup : public views::BoxLayoutView {
  METADATA_HEADER(ChoiceGroup, views::BoxLayoutView)

 public:
  explicit ChoiceGroup(BrowserWindowInterface* browser)
      : browser_(browser->GetWeakPtr()) {
    SetInsideBorderInsets(gfx::Insets(3));
    SetBetweenChildSpacing(2);
    GetViewAccessibility().SetRole(ax::mojom::Role::kGroup);
    GetViewAccessibility().SetName(std::u16string(u"Sidebar"));
    const Sidebar now = GetSidebar(browser);
    for (const auto& [choice, text] :
         {std::pair{Sidebar::kOn, u"On"},
          std::pair{Sidebar::kAutohide, u"Autohide"},
          std::pair{Sidebar::kOff, u"Off"}}) {
      buttons_.push_back(AddChildView(std::make_unique<ChoiceButton>(
          base::BindRepeating(&ChoiceGroup::Choose, base::Unretained(this),
                              choice),
          text)));
      buttons_.back()->SetChosen(choice == now);
    }
  }

  ~ChoiceGroup() override { buttons_.clear(); }

  void OnPaintBackground(gfx::Canvas* canvas) override {
    FillPill(canvas, this, SunkenColor(this));
  }

 private:
  void Choose(Sidebar choice) {
    if (!browser_) {
      return;
    }
    for (size_t place = 0; place < buttons_.size(); ++place) {
      buttons_[place]->SetChosen(place == static_cast<size_t>(choice));
    }
    SetSidebar(browser_.get(), choice);
  }

  const base::WeakPtr<BrowserWindowInterface> browser_;
  std::vector<raw_ptr<ChoiceButton>> buttons_;
};

BEGIN_METADATA(ChoiceGroup)
END_METADATA

class StatePill : public views::Label {
  METADATA_HEADER(StatePill, views::Label)

 public:
  StatePill(const std::u16string& text, bool on) : on_(on) {
    SetText(text);
    SetFontList(SmallFont());
    SetAutoColorReadabilityEnabled(false);
    SetSubpixelRenderingEnabled(false);
    SetBorder(views::CreateEmptyBorder(gfx::Insets::VH(3, 9)));
  }

  void OnThemeChanged() override {
    views::Label::OnThemeChanged();
    if (on_) {
      SetEnabledColor(IsDark(this) ? SkColorSetRGB(0x7E, 0xE0, 0xBC)
                                   : SkColorSetRGB(0x1E, 0x7A, 0x5A));
    } else {
      SetEnabledColor(ui::kColorMenuItemForegroundSecondary);
    }
  }

  void OnPaintBackground(gfx::Canvas* canvas) override {
    FillPill(canvas, this,
             on_ ? SkColorSetARGB(0x2E, 0x2D, 0xA3, 0x7A) : SunkenColor(this));
  }

 private:
  const bool on_;
};

BEGIN_METADATA(StatePill)
END_METADATA

void PutAtEnd(views::MenuItemView* row,
              std::unique_ptr<views::View> view,
              int space) {
  auto holder = std::make_unique<views::BoxLayoutView>();
  holder->SetCrossAxisAlignment(
      views::BoxLayout::CrossAxisAlignment::kCenter);
  holder->SetInsideBorderInsets(gfx::Insets::TLBR(0, 0, 0, space));
  holder->AddChildView(std::move(view));
  row->AddChildView(std::move(holder));
  row->set_children_use_full_width(true);
}

}  // namespace

void AddSidebarSwitch(views::MenuItemView* row,
                      BrowserWindowInterface* browser) {
  PutAtEnd(row, std::make_unique<ChoiceGroup>(browser), kRowEnd);
}

void AddVpnState(views::MenuItemView* row) {
  const bool on = VpnIsOn();
  const std::u16string state = on ? u"Protected" : u"Off";
  PutAtEnd(row, std::make_unique<StatePill>(state, on), kPillEnd);
  row->SetHighlightWhenSelectedWithChildViews(true);
  row->SetTriggerActionWithNonIconChildViews(true);
  row->GetViewAccessibility().SetName(
      views::MenuItemView::GetAccessibleNameForMenuItem(row->title(), state,
                                                        std::nullopt));
}

}  // namespace kite
