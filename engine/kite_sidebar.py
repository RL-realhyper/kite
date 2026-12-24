import kite_features as features
import kite_updates

REGION = kite_updates.REGION
SOURCE = f"{REGION}.cc"
HEADER = f"{REGION}.h"
VERTICAL = "chrome/browser/ui/views/tabs/vertical"
TOP = f"{VERTICAL}/vertical_tab_strip_top_container"
BOTTOM = f"{VERTICAL}/vertical_tab_strip_bottom_container.cc"
STYLES = "chrome/browser/ui/views/tabs/common"
SIDEBAR_TAB = f"{STYLES}/vertical_tab_style_views.cc"
STRIP_TAB = f"{STYLES}/horizontal_tab_style_views.cc"
SIZES = "chrome/browser/ui/layout_constants.cc"
WINDOW = "chrome/browser/ui/views/frame/layout/browser_view_tabbed_layout_impl.cc"

UPGRADES = [
    [HEADER, kite_updates.WATCHED, kite_updates.WATCHED + kite_updates.MOTION],
    [HEADER, kite_updates.OLD_MEMBERS, kite_updates.MEMBERS],
    [SOURCE, kite_updates.OLD_HIDDEN_WIDTH, kite_updates.HIDDEN_WIDTH],
    [SOURCE, kite_updates.OLD_HIDING, kite_updates.HIDING],
]
REGION_EDITS = [
    [
        SOURCE,
        "  top_button_separator_ = top_button_separator;\n",
        "  top_button_separator->SetVisible(false);\n  top_button_separator_ = top_button_separator;\n",
    ],
    [
        SOURCE,
        "      (hovered.value_or(IsMouseHovered()) ||\n",
        "      ((HidesWhenIdle() ? IsMouseNear()\n"
        "                        : hovered.value_or(IsMouseHovered())) ||\n",
    ],
    [SOURCE, "      (IsMouseHovered() ||\n", "      (IsMouseNear() ||\n"],
    [
        SOURCE,
        "  if (dt <= kVerticalTabsExpandOnHoverVelocityHeuristicEdgeDelay &&\n",
        "  if (!HidesWhenIdle() &&\n      dt <= kVerticalTabsExpandOnHoverVelocityHeuristicEdgeDelay &&\n",
    ],
    [
        SOURCE,
        "void VerticalTabStripRegionView::OnExpandOnHoverEnabledChanged(bool enabled) {\n",
        "void VerticalTabStripRegionView::OnExpandOnHoverEnabledChanged(bool enabled) {\n  WatchMouse();\n",
    ],
    [
        SOURCE,
        "    GetFocusManager()->AddFocusChangeListener(&focus_listener_);\n  }\n",
        "    GetFocusManager()->AddFocusChangeListener(&focus_listener_);\n  }\n  WatchMouse();\n",
    ],
    [
        SOURCE,
        "  paint_as_active_timer_.Stop();\n  paint_as_active_subscription_ = {};\n",
        "  paint_as_active_timer_.Stop();\n  paint_as_active_subscription_ = {};\n  mouse_watch_.reset();\n",
    ],
    [
        SOURCE,
        "  bool collapsed = state != tabs::VerticalTabStripCollapseState::kExpanded;\n",
        "  bool collapsed = state != tabs::VerticalTabStripCollapseState::kExpanded &&\n"
        "                   !HidesWhenIdle();\n",
    ],
    [
        SOURCE,
        "  OnCollapseStateChanged(state_controller_->GetCollapseState());\n}\n",
        "  OnCollapseStateChanged(state_controller_->GetCollapseState());\n"
        "  hide_when_ready_.Start(FROM_HERE, base::TimeDelta(), this,\n"
        "                         &VerticalTabStripRegionView::HideIfWanted);\n}\n",
    ],
    [
        SOURCE,
        "  views::SizeBounds button_available_size = size_bounds;\n  if (blending_with_organizer_tray) {\n",
        """  const bool slides = HidesWhenIdle();
  const int whole_width =
      std::max(tabs::kVerticalTabStripDefaultUncollapsedWidth,
               size_bounds.width().is_bounded() ? size_bounds.width().value()
                                                : 0);
  views::SizeBounds button_available_size = size_bounds;
  if (slides) {
    button_available_size.set_width(whole_width - 2 * horizontal_padding);
  } else if (blending_with_organizer_tray) {
""",
    ],
    [
        SOURCE,
        "  gfx::Rect available(layout.host_size);\n",
        """  gfx::Rect available(layout.host_size);
  const bool shown = !slides || available.width() > kHiddenSidebarWidth;
  if (slides) {
    available.set_x(available.width() - whole_width);
    available.set_width(whole_width);
  }
""",
    ],
    [
        SOURCE,
        "       .visible = true,\n       .bounds = gfx::Rect(\n           horizontal_padding, 0,\n",
        "       .visible = shown,\n       .bounds = gfx::Rect(\n           available.x() + horizontal_padding, 0,\n",
    ],
    [
        SOURCE,
        "       .visible = organizer_panel_show_percent_ < 1.0,\n",
        "       .visible = shown && organizer_panel_show_percent_ < 1.0,\n",
    ],
]

TOP_LAYOUT = """views::ProposedLayout VerticalTabStripTopContainer::CalculateProposedLayout(
    const views::SizeBounds& size_bounds) const {
  views::ProposedLayout layout;
"""
KITE_TOP_LAYOUT = """views::ProposedLayout VerticalTabStripTopContainer::LayOutKiteButtons(
    const views::SizeBounds& size_bounds) const {
  const int width = size_bounds.width().is_bounded()
                        ? size_bounds.width().value()
                        : parent()->width();
  const bool narrow = width < tabs::kVerticalTabStripCollapseSnapWidth;
  const gfx::Size buttons = kite_buttons_->GetPreferredSize();
  const gfx::Size arrow = collapse_button_->GetPreferredSize();
  const int row = std::max({toolbar_height_, buttons.height(), arrow.height()});
  const bool below =
      caption_button_width_ > 0 &&
      caption_button_width_ + (narrow ? arrow : buttons).width() > width;
  const int start = below ? 0 : caption_button_width_;
  const int left =
      narrow ? start + std::max(0, (width - start - arrow.width()) / 2) : start;
  const int top = below ? toolbar_height_ : 0;
  const gfx::Size size =
      narrow ? arrow
             : gfx::Size(std::max(0, std::min(buttons.width(), width - left)),
                         buttons.height());
  const gfx::Rect place(gfx::Point(left, top + (row - size.height()) / 2),
                        size);

  views::ProposedLayout layout;
  layout.child_layouts.emplace_back(kite_buttons_.get(), /*visible=*/!narrow,
                                    narrow ? gfx::Rect() : place);
  layout.child_layouts.emplace_back(collapse_button_.get(), /*visible=*/narrow,
                                    narrow ? place : gfx::Rect());
  layout.child_layouts.emplace_back(combo_button_.get(), /*visible=*/false);
  layout.host_size = gfx::Size(width, top + row);
  return layout;
}

""" + TOP_LAYOUT.replace(
    "  views::ProposedLayout layout;\n",
    "  if (kite_buttons_) {\n    return LayOutKiteButtons(size_bounds);\n  }\n  views::ProposedLayout layout;\n",
)
COMBO_READY = """  combo_button_->SetOrientation(
      combo_button_orientation_ = state_controller->IsCollapsed()
                                      ? views::LayoutOrientation::kVertical
                                      : views::LayoutOrientation::kHorizontal);
"""
KITE_BUTTONS_ADDED = """
  if (browser_->GetType() == BrowserWindowInterface::Type::TYPE_NORMAL) {
    kite_buttons_ = AddChildView(kite::CreateSidebarButtons(browser_));
  }
"""
CAPTION_CHECK = """bool VerticalTabStripTopContainer::IsPositionInWindowCaption(
    const gfx::Point& point) {
"""
KITE_CAPTION_CHECK = """  if (kite_buttons_ && kite_buttons_->GetVisible() &&
      IsHitInView(kite_buttons_, point)) {
    return false;
  }

"""
TOP_EDITS = [
    [
        f"{TOP}.h",
        "  raw_ptr<views::LabelButton> collapse_button_ = nullptr;\n",
        "  raw_ptr<views::LabelButton> collapse_button_ = nullptr;\n  raw_ptr<views::View> kite_buttons_ = nullptr;\n",
    ],
    [
        f"{TOP}.h",
        " private:\n  void OnCollapseButtonContextMenuClosed();\n",
        " private:\n  views::ProposedLayout LayOutKiteButtons(\n      const views::SizeBounds& size_bounds) const;\n"
        "  void OnCollapseButtonContextMenuClosed();\n",
    ],
    [
        f"{TOP}.cc",
        '#include "base/time/time.h"\n#include "chrome/browser/profiles/profile.h"\n',
        '#include <algorithm>\n\n#include "base/time/time.h"\n#include "chrome/browser/kite/toolbar_buttons.h"\n'
        '#include "chrome/browser/profiles/profile.h"\n',
    ],
    [f"{TOP}.cc", COMBO_READY, COMBO_READY + KITE_BUTTONS_ADDED],
    [f"{TOP}.cc", TOP_LAYOUT, KITE_TOP_LAYOUT],
    [f"{TOP}.cc", CAPTION_CHECK, CAPTION_CHECK + KITE_CAPTION_CHECK],
]

BOTTOM_EDITS = [
    [
        BOTTOM,
        '#include "chrome/browser/ui/browser_element_identifiers.h"\n',
        '#include "chrome/browser/profiles/profile.h"\n#include "chrome/browser/ui/browser_element_identifiers.h"\n',
    ],
    [
        BOTTOM,
        '#include "ui/actions/actions.h"\n',
        '#include "components/prefs/pref_service.h"\n#include "ui/actions/actions.h"\n',
    ],
    [
        BOTTOM,
        "  UpdateButtonStyles(state != tabs::VerticalTabStripCollapseState::kExpanded);\n",
        "  UpdateButtonStyles(state != tabs::VerticalTabStripCollapseState::kExpanded &&\n"
        "                     !browser_->GetProfile()->GetPrefs()->GetBoolean(\n"
        '                         "kite.hide_tab_sidebar"));\n',
    ],
    [
        BOTTOM,
        "                                  : views::LayoutAlignment::kStart);\n",
        "                                  : views::LayoutAlignment::kEnd);\n",
    ],
    [
        BOTTOM,
        "          collapsed ? views::MaximumFlexSizeRule::kPreferred\n"
        "                    : views::MaximumFlexSizeRule::kUnbounded,\n",
        "          views::MaximumFlexSizeRule::kPreferred,\n",
    ],
    [
        BOTTOM,
        "  new_tab_button_->SetInsets(GetLayoutInsets(\n"
        "      collapsed ? LayoutInset::VERTICAL_TAB_STRIP_BOTTOM_BUTTON_COLLAPSED\n"
        "                : LayoutInset::VERTICAL_TAB_STRIP_BOTTOM_BUTTON_UNCOLLAPSED));\n",
        "  new_tab_button_->SetInsets(gfx::Insets());\n",
    ],
]

SIZE_EDITS = [
    [
        "chrome/browser/ui/tabs/vertical_tab_strip_state.h",
        "inline constexpr int kVerticalTabStripDefaultUncollapsedWidth = 240;\n",
        "inline constexpr int kVerticalTabStripDefaultUncollapsedWidth = 260;\n",
    ],
    [
        SIZES,
        "    case LayoutConstant::kVerticalTabStripHorizontalPadding:\n      return 12;\n",
        "    case LayoutConstant::kVerticalTabStripHorizontalPadding:\n      return 8;\n",
    ],
    [
        SIZES,
        "    case LayoutConstant::kToolbarCornerRadius:\n    case LayoutConstant::kVerticalTabCornerRadius:\n      return 8;\n",
        "    case LayoutConstant::kToolbarCornerRadius:\n      return 8;\n"
        "    case LayoutConstant::kVerticalTabCornerRadius:\n      return 12;\n",
    ],
    [
        SIZES,
        "    case LayoutConstant::kVerticalTabHeight:\n      return 30;\n    case LayoutConstant::kVerticalTabPinnedHeight:\n      return 32;\n",
        "    case LayoutConstant::kVerticalTabHeight:\n      return 36;\n    case LayoutConstant::kVerticalTabPinnedHeight:\n      return 36;\n",
    ],
]

RIM = '#include "ui/views/kite_tab_motion.h"\n'
SIDEBAR_TAB_FILLED = """                         delegate_->GetView()->GetLocalBounds(), scale),
                     flags);
  }

  if (fill_id.has_value()) {
"""
STRIP_TAB_FILLED = """  if (hovered) {
    PaintBackgroundHover(canvas, scale);
  }
}
"""
SIDEBAR_TAB_RIM = """  if (selection_state == TabStyle::TabSelectionState::kActive &&
      !fill_id.has_value()) {
    views::PaintKiteTabRim(canvas, fill_path, scale,
                           GetCurrentTabBackgroundColor(selection_state));
  }

"""
TAB_EDITS = [
    [SIDEBAR_TAB, '#include "ui/views/widget/widget.h"\n', RIM + '#include "ui/views/widget/widget.h"\n'],
    [SIDEBAR_TAB, SIDEBAR_TAB_FILLED, SIDEBAR_TAB_FILLED.replace("  if (fill_id", SIDEBAR_TAB_RIM + "  if (fill_id")],
    [STRIP_TAB, '#include "ui/views/controls/separator.h"\n', '#include "ui/views/controls/separator.h"\n' + RIM],
    [
        STRIP_TAB,
        STRIP_TAB_FILLED,
        SIDEBAR_TAB_RIM.replace("GetCurrentTabBackgroundColor(selection_state)", "GetCurrentTabBackgroundColor(selection_state, false)")
        + STRIP_TAB_FILLED,
    ],
    [
        STRIP_TAB,
        "  PaintBackgroundStroke(canvas, group_color.value_or(tab_stroke_color));\n  PaintSeparators(canvas);\n",
        "  PaintBackgroundStroke(canvas, group_color.value_or(tab_stroke_color));\n",
    ],
]

BLACK_SIDEBAR = """      const auto* const colors = views().browser_view->GetColorProvider();
      if (colors && colors->GetColor(kColorToolbar) == SK_ColorBLACK) {
        vertical_tabs_background->SetPrimaryColor(
            CustomCornersBackground::ToolbarTheme());
      } else {
        vertical_tabs_background->SetPrimaryColor(frame_color);
      }
"""
WINDOW_EDITS = [
    [
        WINDOW,
        f"    double {place}_corner = vertical_tab_strip_animation.{place}_corner;\n",
        f"    double {place}_corner =\n        std::min(0.0, vertical_tab_strip_animation.{place}_corner);\n",
    ]
    for place in ("top", "bottom")
] + [
    [
        WINDOW,
        "            gfx::Insets::TLBR(0, tabs::kVerticalTabStripCollapsedWidth, 0, 0));\n",
        "            gfx::Insets::TLBR(0,\n"
        "                              std::min(tabs::kVerticalTabStripCollapsedWidth,\n"
        "                                       horizontal_layout.vertical_tab_strip_width),\n"
        "                              0, 0));\n",
    ],
    [
        WINDOW,
        '#include "ui/base/ui_base_features.h"\n',
        '#include "third_party/skia/include/core/SkColor.h"\n'
        '#include "ui/base/ui_base_features.h"\n'
        '#include "ui/color/color_provider.h"\n',
    ],
    [WINDOW, "      vertical_tabs_background->SetPrimaryColor(frame_color);\n", BLACK_SIDEBAR],
    [
        WINDOW,
        "    vertical_tabs_outline.trailing = true;\n",
        "    vertical_tabs_outline.trailing = false;\n",
    ],
]

EDITS = REGION_EDITS + TOP_EDITS + BOTTOM_EDITS + SIZE_EDITS + TAB_EDITS + WINDOW_EDITS


def apply(src, kite):
    for path, before, after in EDITS:
        features.replace_once(src / path, before, after)
