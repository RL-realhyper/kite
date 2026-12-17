import shutil

import kite_features as features
import kite_icons

TAB_STYLE = "chrome/browser/ui/views/tabs/common/horizontal_tab_style_views.cc"
WINDOW_LAYOUT = "chrome/browser/ui/views/frame/layout/browser_view_tabbed_layout_impl.cc"
TOOLBAR = "chrome/browser/ui/views/toolbar"
ICONS = ("kite_key", "kite_shield", "kite_vpn", "kite_workspaces")

SEPARATE_TABS = """  if (path_type == TabStyle::PathType::kHighlight ||
      path_type == TabStyle::PathType::kHitTest) {
"""
ALL_TABS = """  if (path_type == TabStyle::PathType::kHighlight ||
      path_type == TabStyle::PathType::kHitTest ||
      path_type == TabStyle::PathType::kActiveTab ||
      path_type == TabStyle::PathType::kBorder) {
"""
TAB_BOTTOM = "    const int bottom = top + tab_height;\n"
TAB_OUTLINE = """    float bottom = std::floor(top + tab_height);
    if (path_type == TabStyle::PathType::kActiveTab ||
        path_type == TabStyle::PathType::kBorder) {
      const float half_stroke = 0.5f * stroke_thickness * scale;
      left += half_stroke;
      top += half_stroke;
      right -= half_stroke;
      bottom -= half_stroke;
    }
"""

SIZES = [
    (
        "      return 34 + GetLayoutConstant(LayoutConstant::kTabstripToolbarOverlap);\n",
        "      return 36 + GetLayoutConstant(LayoutConstant::kTabstripToolbarOverlap);\n",
    ),
    (
        "    case LayoutConstant::kTabStripPadding:\n      return 6;\n",
        "    case LayoutConstant::kTabStripPadding:\n      return 4;\n",
    ),
    (
        "    case LayoutConstant::kLocationBarHeight:\n      return touch_ui ? 36 : 34;\n",
        "    case LayoutConstant::kLocationBarHeight:\n      return 40;\n",
    ),
]

LAYOUT_STATE = "  WindowState window_state;\n  TabStripType tab_strip_type;\n"
FRAME_STATE = """
  bool has_page_frame() const {
    return tab_strip_type == TabStripType::kHorizontal &&
           (window_state == WindowState::kNormal ||
            window_state == WindowState::kMaximized) &&
           !horizontal_layout.has_side_panel() &&
           !horizontal_layout.is_split_view;
  }
"""
SEPARATORS_DONE = "  return info;\n}\n\nBrowserViewTabbedLayoutImpl::SidePanelContentAnimation\n"
BACKGROUND_SHOWN = "    const bool main_background_visibility = horizontal_layout.has_side_panel();\n"
FRAMED_BACKGROUND_SHOWN = """    const bool main_background_visibility =
        horizontal_layout.has_side_panel() || layout_data_->has_page_frame();
"""
PAGE_PLACED = "  int content_left = params.visual_client_area.x();\n"
FRAMED_PAGE_PLACED = """  if (layout_data_->has_page_frame()) {
    params.Inset(kite::PageInsets(layout_data_->window_state ==
                                  WindowState::kMaximized));
  }
"""
CORNERS_SET = """    views().multi_contents_view->SetBackgroundRadii(content_corners);
  }
"""
PAGE_CORNERS_SET = """    views().multi_contents_view->SetBackgroundRadii(content_corners);
  } else {
    views().multi_contents_view->SetBackgroundRadii(
        layout_data_->has_page_frame()
            ? kite::PageCorners(layout_data_->window_state ==
                                WindowState::kMaximized)
            : gfx::RoundedCornersF());
  }
"""

BATTERY = "  // Only show the Battery Saver button when it is not controlled by the OS. On\n"
BUTTONS = """  for (auto& button : kite::CreateToolbarButtons(browser_)) {
    AddChildView(std::move(button));
  }

"""


def shape_tabs(src):
    style = src / TAB_STYLE
    features.replace_once(style, SEPARATE_TABS, ALL_TABS)
    features.replace_once(style, TAB_BOTTOM, TAB_OUTLINE)
    sizes = src / "chrome/browser/ui/layout_constants.cc"
    for old, new in SIZES:
        features.replace_once(sizes, old, new)
    features.replace_once(
        src / "chrome/browser/ui/tabs/tab_style.cc",
        "int TabStyle::GetTopCornerRadius() const {\n  return 10;\n",
        "int TabStyle::GetTopCornerRadius() const {\n  return 12;\n",
    )


def frame_page(src):
    layout = src / WINDOW_LAYOUT
    features.add_include(
        layout,
        "chrome/browser/ui/views/frame/layout/browser_view_tabbed_layout_impl.h",
        "chrome/browser/kite/page_frame.h",
    )
    features.add_after(layout, LAYOUT_STATE, "  TabStripType tab_strip_type;\n", FRAME_STATE)
    features.replace_once(
        layout,
        SEPARATORS_DONE,
        "  if (layout_data_->has_page_frame()) {\n    info.multi_contents_separator = false;\n  }\n\n" + SEPARATORS_DONE,
    )
    features.replace_once(layout, BACKGROUND_SHOWN, FRAMED_BACKGROUND_SHOWN)
    features.replace_once(layout, PAGE_PLACED, FRAMED_PAGE_PLACED + PAGE_PLACED)
    features.replace_once(layout, CORNERS_SET, PAGE_CORNERS_SET)


SKY = """void ToolbarView::OnPaintBackground(gfx::Canvas* canvas) {
  AccessiblePaneView::OnPaintBackground(canvas);
  if (display_mode_ != DisplayMode::kNormal || !GetColorProvider() ||
      GetThemeProvider()->HasCustomImage(IDR_THEME_TOOLBAR)) {
    return;
  }
  const bool active = !GetWidget() || GetWidget()->ShouldPaintAsActive();
  cc::PaintFlags sky;
  sky.setShader(gfx::CreateGradientShader(
      gfx::Point(), gfx::Point(0, height()),
      GetColorProvider()->GetColor(active ? ui::kColorFrameActive
                                          : ui::kColorFrameInactive),
      GetColorProvider()->GetColor(kColorToolbar)));
  canvas->DrawRect(GetLocalBounds(), sky);
}

"""
LAID_OUT = "void ToolbarView::Layout(PassKey) {\n"


def paint_sky(src):
    header = src / TOOLBAR / "toolbar_view.h"
    declared = "  void Layout(PassKey) override;\n"
    features.replace_once(header, declared, declared + "  void OnPaintBackground(gfx::Canvas* canvas) override;\n")
    view = src / TOOLBAR / "toolbar_view.cc"
    for include in (
        "ui/gfx/skia_paint_util.h",
        "ui/gfx/canvas.h",
        "ui/color/color_provider.h",
        "ui/color/color_id.h",
        "ui/base/theme_provider.h",
        "chrome/grit/theme_resources.h",
        "chrome/browser/ui/color/chrome_color_id.h",
        "cc/paint/paint_flags.h",
    ):
        features.add_include(view, "chrome/browser/ui/views/toolbar/toolbar_view.h", include)
    features.replace_once(view, LAID_OUT, SKY + LAID_OUT)


STRIP = "chrome/browser/ui/views/frame/horizontal_tab_strip_region_view"
STRIP_MEMBER = "  bool tab_strip_set_ = false;\n"
STRIP_ADDED = "  tab_strip_ = AddChildView(CreateTabStrip(this, browser_view));\n"
STRIP_BUTTON = """  if (browser &&
      browser->GetType() == BrowserWindowInterface::Type::TYPE_NORMAL &&
      !browser->GetProfile()->IsOffTheRecord()) {
    kite_button_ = AddChildView(kite::CreateTabStripButton(browser));
  }

"""
STRIP_ORDER = """views::View::Views HorizontalTabStripRegionViewOld::GetChildrenInZOrder() {
  views::View::Views children;

"""
STRIP_BUTTON_ORDER = """  if (kite_button_) {
    children.emplace_back(kite_button_.get());
  }

"""


def add_strip_button(src):
    features.replace_once(
        src / f"{STRIP}.h", STRIP_MEMBER, STRIP_MEMBER + "  raw_ptr<views::View> kite_button_ = nullptr;\n"
    )
    code = src / f"{STRIP}.cc"
    features.add_include(code, "chrome/browser/ui/views/frame/horizontal_tab_strip_region_view.h", "chrome/browser/kite/toolbar_buttons.h")
    features.add_include(code, "chrome/browser/kite/toolbar_buttons.h", "chrome/browser/profiles/profile.h")
    features.replace_once(code, STRIP_ADDED, STRIP_BUTTON + STRIP_ADDED)
    features.replace_once(code, STRIP_ORDER, STRIP_ORDER + STRIP_BUTTON_ORDER)


def add_buttons(src, kite):
    icons = src / "chrome/app/vector_icons"
    for name in ICONS:
        (icons / f"{name}.icon").parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(kite / "engine/kite/icons" / f"{name}.icon", icons / f"{name}.icon")
    first = '    # go/keep-sorted start\n    "account_add_chrome_refresh_old.icon",\n'
    features.replace_once(
        icons / "BUILD.gn", first, "".join(f'    "{name}.icon",\n' for name in ICONS) + first
    )
    build = src / TOOLBAR / "BUILD.gn"
    features.replace_once(build, '    "toolbar_view.cc",\n', '    "toolbar_view.cc",\n    "//chrome/browser/kite/containers.cc",\n    "//chrome/browser/kite/kite_panel.cc",\n    "//chrome/browser/kite/password_lock.cc",\n    "//chrome/browser/kite/tab_grouping.cc",\n    "//chrome/browser/kite/toolbar_buttons.cc",\n')
    view = src / TOOLBAR / "toolbar_view.cc"
    features.add_include(view, "chrome/browser/ui/views/toolbar/toolbar_view.h", "chrome/browser/kite/toolbar_buttons.h")
    features.replace_once(view, BATTERY, BUTTONS + BATTERY)


def quiet_window(src):
    features.replace_once(
        src / "chrome/browser/ui/browser_view_prefs.cc",
        "  registry->RegisterBooleanPref(prefs::kUseCustomChromeFrame,\n                                GetCustomFramePrefDefault());\n",
        "  registry->RegisterBooleanPref(prefs::kUseCustomChromeFrame, true);\n",
    )
    features.replace_once(
        src / "chrome/browser/ui/browser_view_prefs.cc",
        "bool GetCustomFramePrefDefault() {\n",
        "[[maybe_unused]] bool GetCustomFramePrefDefault() {\n",
    )
    features.replace_once(
        src / "chrome/browser/ui/tabs/tab_strip_prefs.cc",
        "  registry->RegisterBooleanPref(prefs::kTabSearchPinnedToTabstrip, true);\n",
        "  registry->RegisterBooleanPref(prefs::kTabSearchPinnedToTabstrip, false);\n",
    )
    features.replace_once(
        src / TOOLBAR / "toolbar_view.cc",
        "        AvatarToolbarButtonInterface::CanShowForProfile(browser_->GetProfile());\n",
        "        browser_->GetProfile()->IsOffTheRecord() &&\n"
        "        AvatarToolbarButtonInterface::CanShowForProfile(browser_->GetProfile());\n",
    )


def apply(src, kite):
    shape_tabs(src)
    frame_page(src)
    add_buttons(src, kite)
    add_strip_button(src)
    quiet_window(src)
    paint_sky(src)
    kite_icons.apply(src, kite)
