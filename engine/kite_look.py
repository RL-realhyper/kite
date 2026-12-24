import shutil

import kite_address
import kite_dialogs
import kite_features as features
import kite_glass
import kite_icons
import kite_messages
import kite_pages

TAB_STYLE = "chrome/browser/ui/views/tabs/common/horizontal_tab_style_views.cc"
WINDOW_LAYOUT = "chrome/browser/ui/views/frame/layout/browser_view_tabbed_layout_impl.cc"
TOOLBAR = "chrome/browser/ui/views/toolbar"
TOOLTIP = "ui/views/corewm/tooltip_view_aura.cc"
TOOLTIP_WINDOW = "ui/views/corewm/tooltip_aura.cc"
ICONS = ("kite_key", "kite_shield", "kite_vpn", "kite_workspaces")
DRAWN_ICONS = {
    "kite_bookmarks": "bookmarks",
    "kite_containers": "chip",
    "kite_downloads": "downloads",
    "kite_extensions": "extensions",
    "kite_file": "file",
    "kite_find": "find",
    "kite_fullscreen": "fullscreen",
    "kite_history": "history",
    "kite_info": "info",
    "kite_mark": "kite",
    "kite_minus": "minus",
    "kite_new_tab": "tab-new",
    "kite_note": "note",
    "kite_open_outside": "external-link",
    "kite_plus": "plus",
    "kite_exit": "exit",
    "kite_printer": "printer",
    "kite_private": "private",
    "kite_profile": "profile",
    "kite_settings": "settings",
    "kite_sidebar": "sidebar",
    "kite_space_browser": "browser",
    "kite_space_camera": "camera",
    "kite_space_globe": "globe",
    "kite_space_home": "home",
    "kite_space_reader": "reader",
    "kite_space_sparkle": "sparkle",
    "kite_space_stars": "stars",
    "kite_sync": "cloud",
    "kite_tools": "command",
    "kite_trash": "trash",
    "kite_window": "window",
    "kite_zoom": "search",
}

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
BACKDROP_STATE = """
  bool has_page_backdrop() const {
    return (tab_strip_type == TabStripType::kHorizontal ||
            tab_strip_type == TabStripType::kVertical) &&
           (window_state == WindowState::kNormal ||
            window_state == WindowState::kMaximized) &&
           !horizontal_layout.is_split_view;
  }
"""
BACKGROUND_SHOWN = "    const bool main_background_visibility = horizontal_layout.has_side_panel();\n"
PANEL_FRAME = """      info.shadow_box =
          has_side_panel && (has_infobar || !is_split_view || !is_force_to_top);
"""
NO_PANEL_FRAME = "      info.shadow_box = false;\n"
BACKDROP_SHOWN = """    const bool main_background_visibility =
        horizontal_layout.has_side_panel() || layout_data_->has_page_backdrop();
"""

EXTENSIONS_ADDED = "  if (extensions_container) {\n    extensions_container_ = AddChildView(std::move(extensions_container));\n"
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


def fill_window_with_page(src):
    layout = src / WINDOW_LAYOUT
    features.add_after(layout, LAYOUT_STATE, "  TabStripType tab_strip_type;\n", BACKDROP_STATE)
    features.replace_once(layout, BACKGROUND_SHOWN, BACKDROP_SHOWN)
    features.replace_once(layout, PANEL_FRAME, NO_PANEL_FRAME)


DOWNLOADS_BUTTON = """  AddChildView(kite::CreateDownloadsButton(browser_));

"""
DIVIDER_HIDDEN = ".SetViewHidden(toolbar_divider_, !extensions_container_->GetVisible());"
NO_EXTENSIONS = """  if (!toolbar_view_model_->HasAnyExtensions()) {
    return false;
  }

  // All other display modes are constantly visible.
"""
EXTENSIONS_BUTTON = [
    "chrome/browser/ui/views/extensions/extensions_toolbar_desktop.cc",
    NO_EXTENSIONS,
    "  // All other display modes are constantly visible.\n",
]

DOWNLOAD_BUBBLE_START = """void DownloadToolbarUIController::ShowBubble(
    DownloadBubbleMode mode,
    std::optional<ContentId> content_id) {
"""

LOCATION_BAR = "chrome/browser/ui/views/location_bar/location_bar_view"
BLOCKED_ICONS = "chrome/browser/ui/content_settings/content_setting_image_model.cc"
BLOCKED_ICON_SHOWN = """bool ContentSettingBlockedImageModel::UpdateAndGetVisibility(
    WebContents* web_contents) {
  const ContentSettingsType type = content_type();
"""
ADS_ICON_LEFT_OUT = """  if (type == ContentSettingsType::ADS) {
    return false;
  }
"""
COOKIE_ICON = "chrome/browser/ui/views/location_bar/cookie_controls/cookie_controls_page_action_controller.cc"
COOKIE_ICON_SHOWN = """  if (!ShouldShowIcon()) {
    page_action_controller_->Hide(kActionShowCookieControls);
    return;
  }
  page_action_controller_->Show(kActionShowCookieControls);
"""
COOKIE_ICON_LEFT_OUT = "  page_action_controller_->Hide(kActionShowCookieControls);\n  return;\n"
LOCATION_MEMBER = "  const raw_ptr<BrowserWindowInterface> browser_;\n"
LOCATION_FILLED = "  auto clear_all_button = views::CreateVectorImageButton(base::BindRepeating(\n"
SHIELD_ADDED = """  if (browser_ &&
      browser_->GetType() == BrowserWindowInterface::Type::TYPE_NORMAL) {
    kite_shield_ = AddChildView(kite::CreateShieldButton(browser_));
  }

"""
LOCATION_HINT = "  add_trailing_decoration(ai_mode_hint_label_, /*intra_item_padding=*/0,\n"
SHIELD_PLACED = """  if (kite_shield_) {
    add_trailing_decoration(kite_shield_, /*intra_item_padding=*/0,
                            /*edge_padding=*/trailing_decorations_edge_padding);
  }
"""
LOCATION_MINIMUM = "  int trailing_width = IncrementalMinimumWidth(page_action_container_);\n"
SHIELD_MINIMUM = """  if (kite_shield_) {
    trailing_width += IncrementalMinimumWidth(kite_shield_);
  }
"""

MENU_SIZES = """MenuConfig::MenuConfig() {
  InitCommon();
  InitPlatform();
}
"""
KITE_MENU_SIZES = """MenuConfig::MenuConfig() {
  InitCommon();
  InitPlatform();
  corner_radius = 20;
  auxiliary_corner_radius = 16;
  item_corner_radius = 12;
  item_vertical_margin = 8;
  menu_horizontal_border_size = 6;
  submenu_horizontal_overlap = -6;
  separator_height = 11;
  separator_horizontal_border_padding = 10;
  rounded_menu_vertical_border_size = 6;
#if !BUILDFLAG(IS_MAC)
  use_bubble_border = true;
#endif
}
"""

SCROLL_ARROW = """    // The background.
    const auto* const color_provider = GetColorProvider();
    GetNativeTheme()->Paint(
        canvas->sk_canvas(), color_provider,
        ui::NativeTheme::kMenuItemBackground, ui::NativeTheme::kNormal,
        GetLocalBounds(),
        ui::NativeTheme::ExtraParams(
            std::in_place_type<ui::NativeTheme::MenuItemExtraParams>));
"""
TOOLBAR_VIEW = "chrome/browser/ui/views/toolbar/toolbar_view.cc"
EXTENSIONS_PLACE = """    extensions_container_->SetProperty(views::kFlexBehaviorKey,
                                       extensions_flex_rule);
"""
SAME_ROW = """    extensions_container_->SetProperty(
        views::kMarginsKey,
        gfx::Insets::VH(
            std::max(0, (GetLayoutConstant(LayoutConstant::kLocationBarHeight) -
                         GetLayoutConstant(LayoutConstant::kToolbarButtonHeight)) /
                            2),
            default_margin));
"""
SOFT_EDITS = [
    [TOOLBAR_VIEW, EXTENSIONS_PLACE, EXTENSIONS_PLACE + SAME_ROW],
    [
        f"{LOCATION_BAR}.cc",
        "  SkColor border_color = SK_ColorTRANSPARENT;\n",
        "  SkColor border_color =\n"
        "      is_caret_visible\n"
        "          ? SK_ColorTRANSPARENT\n"
        "          : color_provider->GetColor(kColorLocationBarBorder);\n",
    ],
    [
        "chrome/browser/ui/color/chrome_color_mixer.cc",
        "  mixer[kColorLocationBarBorder] = {SkColorSetA(SK_ColorBLACK, 0x4D)};\n",
        "  mixer[kColorLocationBarBorder] = {SkColorSetA(SK_ColorBLACK, 0x1F)};\n",
    ],
    [
        f"{TOOLBAR}/toolbar_button.cc",
        "int ToolbarButton::GetRoundedCornerRadius() const {\n",
        "int ToolbarButton::GetRoundedCornerRadius() const {\n  if (GetText().empty()) {\n    return 12;\n  }\n",
    ],
    [
        "ui/views/controls/menu/menu_scroll_view_container.cc",
        SCROLL_ARROW,
        "    const auto* const color_provider = GetColorProvider();\n",
    ],
]

SKY = """void ToolbarView::OnPaintBackground(gfx::Canvas* canvas) {
  AccessiblePaneView::OnPaintBackground(canvas);
  if (display_mode_ != DisplayMode::kNormal || !GetColorProvider() ||
      GetThemeProvider()->HasCustomImage(IDR_THEME_TOOLBAR) ||
      browser_->GetProfile()->GetPrefs()->GetBoolean(
          prefs::kVerticalTabsEnabled)) {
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
    kite_button_ = AddChildView(kite::CreateTabStripButtons(browser));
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
    for name, drawing in DRAWN_ICONS.items():
        svg = (kite / "assets/icons" / f"{drawing}.svg").read_text(encoding="utf-8")
        features.write(icons / f"{name}.icon", kite_icons.convert(svg))
    names = sorted((*ICONS, *DRAWN_ICONS))
    first = '    # go/keep-sorted start\n    "account_add_chrome_refresh_old.icon",\n'
    features.replace_once(
        icons / "BUILD.gn", first, "".join(f'    "{name}.icon",\n' for name in names) + first
    )
    build = src / TOOLBAR / "BUILD.gn"
    features.replace_once(build, '    "toolbar_view.cc",\n', '    "toolbar_view.cc",\n    "//chrome/browser/kite/containers.cc",\n    "//chrome/browser/kite/crash_restore.cc",\n    "//chrome/browser/kite/kite_panel.cc",\n    "//chrome/browser/kite/kite_popover.cc",\n    "//chrome/browser/kite/kite_card.cc",\n    "//chrome/browser/kite/kite_menu.cc",\n    "//chrome/browser/kite/kite_menu_rows.cc",\n    "//chrome/browser/kite/page_motion.cc",\n    "//chrome/browser/kite/password_lock.cc",\n    "//chrome/browser/kite/tab_grouping.cc",\n    "//chrome/browser/kite/toolbar_buttons.cc",\n')
    view = src / TOOLBAR / "toolbar_view.cc"
    features.add_include(view, "chrome/browser/ui/views/toolbar/toolbar_view.h", "chrome/browser/kite/toolbar_buttons.h")
    features.replace_once(view, EXTENSIONS_ADDED, BUTTONS + EXTENSIONS_ADDED)
    features.replace_once(view, BATTERY, DOWNLOADS_BUTTON + BATTERY)
    features.replace_once(view, DIVIDER_HIDDEN, ".SetViewHidden(toolbar_divider_, true);")
    path, hidden, shown = EXTENSIONS_BUTTON
    features.replace_once(src / path, hidden, shown)


def use_kite_pages(src):
    pages = src / "chrome/browser/ui/chrome_pages.cc"
    features.replace_once(
        pages,
        "  ShowSingletonTabOverwritingNTP(browser, GURL(kChromeUIDownloadsURL));\n",
        '  ShowSingletonTabOverwritingNTP(browser, GURL("chrome://kite/downloads"));\n',
    )
    features.replace_once(
        pages,
        "  ShowSingletonTabIgnorePathOverwriteNTP(browser, GetSettingsUrl(sub_page));\n",
        '  ShowSingletonTabIgnorePathOverwriteNTP(\n'
        '      browser, sub_page.empty() ? GURL("chrome://kite/settings")\n'
        '                                : GetSettingsUrl(sub_page));\n',
    )
    controller = src / "chrome/browser/ui/views/download/bubble/download_toolbar_ui_controller.cc"
    features.add_include(controller, "chrome/browser/download/bubble/download_display_controller.h", "chrome/browser/kite/kite_popover.h")
    replace_body(controller, "void DownloadToolbarUIController::Show() {\n", "")
    replace_body(controller, "void DownloadToolbarUIController::ShowDetails() {\n", "")
    replace_body(
        controller,
        DOWNLOAD_BUBBLE_START,
        '  if (!kite::IsPopoverOpen(browser_view_->browser(), "downloads")) {\n'
        '    kite::TogglePopover(browser_view_->browser(), "downloads");\n  }\n',
    )


def replace_body(path, start, body):
    text = features.read(path)
    if text.count(start) != 1:
        raise features.FeatureError(f"{start.strip()} not found exactly once in {path}")
    opened = text.index(start) + len(start)
    closed = text.index("\n}\n", opened) + 1 if not text.startswith("}\n", opened) else opened
    features.write(path, text[:opened] + body + text[closed:])


def add_shield_to_address(src):
    header = src / f"{LOCATION_BAR}.h"
    code = src / f"{LOCATION_BAR}.cc"
    features.replace_once(header, LOCATION_MEMBER, LOCATION_MEMBER + "  raw_ptr<views::View> kite_shield_ = nullptr;\n")
    features.add_include(code, "chrome/browser/ui/views/location_bar/location_bar_view.h", "chrome/browser/kite/toolbar_buttons.h")
    features.replace_once(code, LOCATION_FILLED, SHIELD_ADDED + LOCATION_FILLED)
    features.replace_once(code, LOCATION_HINT, SHIELD_PLACED + LOCATION_HINT)
    features.replace_once(code, LOCATION_MINIMUM, LOCATION_MINIMUM + SHIELD_MINIMUM)


def gather_blocking_in_shield(src):
    features.replace_once(src / BLOCKED_ICONS, BLOCKED_ICON_SHOWN, BLOCKED_ICON_SHOWN + ADS_ICON_LEFT_OUT)
    features.replace_once(src / COOKIE_ICON, COOKIE_ICON_SHOWN, COOKIE_ICON_LEFT_OUT)


BROWSER_VIEW = "chrome/browser/ui/views/frame/browser_view.cc"
PAGE_LEAVES = "    active_contents_view->SetWebContents(nullptr);\n"
PAGE_ARRIVES = """      multi_contents_view_->GetActiveContentsView()->SetWebContents(
          new_contents);
    }
"""
MAC_ONLY = "\n  if (is_mac) {\n"
MAC_MOTION = """    sources += [
      "//chrome/browser/kite/page_motion.h",
      "//chrome/browser/kite/page_motion_mac.mm",
    ]
    frameworks = [
      "Cocoa.framework",
      "QuartzCore.framework",
    ]
  }

  if (is_mac) {
"""


def move_pages(src):
    view = src / BROWSER_VIEW
    features.add_include(view, "chrome/browser/ui/views/frame/browser_view.h", "chrome/browser/kite/page_motion.h")
    features.replace_once(view, PAGE_LEAVES, "    kite::LeavePage(active_contents_view);\n" + PAGE_LEAVES)
    features.replace_once(view, PAGE_ARRIVES, PAGE_ARRIVES + "    kite::ArrivePage(active_contents_view);\n")
    build = src / TOOLBAR / "BUILD.gn"
    text = features.read(build)
    if "page_motion_mac.mm" in text:
        return
    at = text.index(MAC_ONLY, text.index('source_set("impl")')) + len(MAC_ONLY)
    features.write(build, text[:at] + MAC_MOTION + text[at:])


APP_MENU = "chrome/browser/ui/views/toolbar/app_menu.cc"
APP_MENU_ZOOM = "      case AppMenuModel::kZoomMenuPlaceholder: {\n"
APP_MENU_ROWS = """      case kite::kSidebarRow:
        kite::AddSidebarSwitch(item, browser_);
        break;

      case IDC_KITE_VPN:
        kite::AddVpnState(item);
        break;

"""
APP_MENU_FILLED = """              std::max(0, (target_profile_row_height - icon_height) / 2));
        }
        break;
    }
  }
}
"""
APP_MENU_WIDE = """              std::max(0, (target_profile_row_height - icon_height) / 2));
        }
        break;
    }
  }
  if (parent->HasSubmenu()) {
    parent->GetSubmenu()->set_minimum_preferred_width(kite::kMenuWidth);
  }
}
"""
APP_MENU_BUTTONS = [
    ("    if (state == views::Button::STATE_DISABLED) {\n", "    if (state == views::Button::STATE_DISABLED ||\n        state == views::Button::STATE_NORMAL) {\n"),
    ("      constexpr int kCircularButtonSize = 28;\n", "      constexpr int kCircularButtonSize = 30;\n"),
    ("      menu_item.corner_radius = kCircularButtonSize / 2;\n", "      menu_item.corner_radius = kCircularButtonSize / 3;\n"),
    ("      const gfx::Rect separator_bounds(gfx::Size(\n          MenuConfig::instance().separator_thickness, view->height()));\n", "      const gfx::Rect separator_bounds(\n          0, (view->height() - 20) / 2,\n          MenuConfig::instance().separator_thickness, 20);\n"),
    ("        features::IsRoundedIconsEnabled() ? kRemoveIcon\n                                          : kZoomMinusMenuRefreshOldIcon);\n", "        kKiteMinusIcon);\n"),
    ("        features::IsRoundedIconsEnabled() ? kAddIcon\n                                          : kZoomPlusMenuRefreshOldIcon);\n", "        kKitePlusIcon);\n"),
    ("    const auto& fullscreen_icon = features::IsRoundedIconsEnabled()\n                                      ? kFullscreenIcon\n                                      : kFullscreenRefreshOldIcon;\n", "    const gfx::VectorIcon& fullscreen_icon = kKiteFullscreenIcon;\n"),
]
MINOR_TEXT = "    render_text->SetText(minor_text);\n    render_text->SetFontList(GetFontList());\n"
SMALL_MINOR_TEXT = """    render_text->SetText(minor_text);
    render_text->SetFontList(GetFontList().Derive(
        -1, gfx::Font::NORMAL, gfx::Font::Weight::NORMAL));
"""
SHORTCUT = "  *text = accelerator.GetShortcutText();\n  return true;\n"
SPACED_SHORTCUT = """  *text = accelerator.GetShortcutText();
  for (size_t place = 1; place + 1 < text->size(); ++place) {
    if ((*text)[place] == u'+') {
      (*text)[place] = u' ';
    }
  }
  return true;
"""


TOOLTIP_EDITS = [
    [
        TOOLTIP,
        '#include "ui/views/painter.h"\n',
        '#include "ui/views/painter.h"\n#include "ui/views/widget/widget.h"\n',
    ],
    [
        TOOLTIP,
        "constexpr gfx::Insets kBorderInset = gfx::Insets::TLBR(4, 8, 5, 8);\n",
        "constexpr gfx::Insets kBorderInset = gfx::Insets::TLBR(6, 11, 7, 11);\nconstexpr float kTooltipCorner = 10.0f;\n",
    ],
    [
        TOOLTIP,
        "  SetBackground(views::CreateSolidBackground(ui::kColorTooltipBackground));\n",
        """  const float corner =
      Widget::IsWindowCompositingSupported() ? kTooltipCorner : 0.0f;
  SetBackground(views::CreateRoundedRectBackground(
      ui::kColorTooltipBackground, corner, kTooltipBorderThickness));
""",
    ],
    [
        TOOLTIP,
        """      views::CreateSolidBorder(kTooltipBorderThickness,
                               ui::kColorTooltipForeground),
""",
        """      views::CreateRoundedRectBorder(kTooltipBorderThickness, corner,
                                     ui::kColorSysDivider),
""",
    ],
    [
        TOOLTIP_WINDOW,
        "#if BUILDFLAG(IS_WIN)\n  return false;\n#else\n",
        "#if BUILDFLAG(IS_WIN)\n  return true;\n#else\n",
    ],
]


def round_tooltips(src):
    for path, old, new in TOOLTIP_EDITS:
        features.replace_once(src / path, old, new)


def round_menus(src):
    config = src / "ui/views/controls/menu/menu_config.cc"
    features.replace_once(config, MENU_SIZES, KITE_MENU_SIZES)
    features.replace_once(config, SHORTCUT, SPACED_SHORTCUT)
    features.replace_once(src / "ui/views/controls/menu/menu_item_view.cc", MINOR_TEXT, SMALL_MINOR_TEXT)


def shape_main_menu(src):
    menu = src / APP_MENU
    features.add_include(menu, "chrome/browser/ui/views/toolbar/app_menu.h", "chrome/browser/kite/kite_menu_rows.h")
    features.add_include(menu, "chrome/browser/kite/kite_menu_rows.h", "chrome/app/chrome_command_ids.h")
    features.add_include(menu, "chrome/app/chrome_command_ids.h", "chrome/app/vector_icons/vector_icons.h")
    features.replace_once(menu, APP_MENU_ZOOM, APP_MENU_ROWS + APP_MENU_ZOOM)
    features.replace_once(menu, APP_MENU_FILLED, APP_MENU_WIDE)
    for old, new in APP_MENU_BUTTONS:
        features.replace_once(menu, old, new)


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
    fill_window_with_page(src)
    add_buttons(src, kite)
    add_strip_button(src)
    add_shield_to_address(src)
    gather_blocking_in_shield(src)
    kite_glass.apply(src, kite)
    round_menus(src)
    round_tooltips(src)
    shape_main_menu(src)
    move_pages(src)
    use_kite_pages(src)
    quiet_window(src)
    paint_sky(src)
    for path, before, after in SOFT_EDITS:
        features.replace_once(src / path, before, after)
    kite_dialogs.apply(src)
    kite_messages.apply(src)
    kite_address.apply(src)
    kite_pages.apply(src, kite)
    kite_icons.apply(src, kite)
