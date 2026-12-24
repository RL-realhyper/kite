import re
import shutil

import kite_features as features

VIEWS = "ui/views"
FRAME = f"{VIEWS}/bubble/bubble_frame_view"
MENU = f"{VIEWS}/controls/menu"
MENU_BOX = f"{MENU}/menu_scroll_view_container"
LAYER = "ui/compositor/layer"
FILES = ("kite_glass.h", "kite_glass.cc")

TONE_DECLARED = "  void SetBackgroundBlur(float blur_sigma);\n"
TONE_KEPT = "  float background_blur_sigma_ = 0.0f;\n"
TONE_COPIED = "  clone->SetBackgroundBlur(background_blur_sigma_);\n"
TONE_SET = "void Layer::SetBackgroundInverted(bool inverted) {\n"
TONE_CODE = """void Layer::SetBackdropTone(float saturation, float brightness) {
  backdrop_saturation_ = saturation;
  backdrop_brightness_ = brightness;
  SetLayerBackgroundFilters();
}

"""
BLUR_USED = """    filters.Append(cc::FilterOperation::CreateBlurFilter(background_blur_sigma_,
                                                         SkTileMode::kClamp));
"""
TONE_USED = """    if (backdrop_saturation_ != 1.0f) {
      filters.Append(
          cc::FilterOperation::CreateSaturateFilter(backdrop_saturation_));
    }
    if (backdrop_brightness_ < 1.0f) {
      filters.Append(
          cc::FilterOperation::CreateBrightnessFilter(backdrop_brightness_));
    } else if (backdrop_brightness_ > 1.0f) {
      const float light = backdrop_brightness_ - 1.0f;
      filters.Append(cc::FilterOperation::CreateColorMatrixFilter(
          {1.0f, 0.0f, 0.0f, 0.0f, light, 0.0f, 1.0f, 0.0f, 0.0f, light,
           0.0f, 0.0f, 1.0f, 0.0f, light, 0.0f, 0.0f, 0.0f, 1.0f, 0.0f}));
    }
"""
SMOOTH_TEXT = [
    [
        "ui/compositor/compositor.cc",
        "  settings.layers_always_allowed_lcd_text = true;\n",
        "  settings.layers_always_allowed_lcd_text = false;\n",
    ],
    [
        "ui/views/controls/label.cc",
        "      CHECK(view->layer()->fills_bounds_opaquely(), base::NotFatalUntil::M163);\n      break;\n",
        "      break;\n",
    ],
]
OLD_TONE_USED = """    if (backdrop_brightness_ != 1.0f) {
      filters.Append(
          cc::FilterOperation::CreateBrightnessFilter(backdrop_brightness_));
    }
"""
SMALL_FIX = [
    [f"{LAYER}.cc", OLD_TONE_USED, TONE_USED[TONE_USED.index("    if (backdrop_brightness_") :]],
    *SMOOTH_TEXT,
]

FRAME_KEPT = "  InputEventActivationProtector input_protector_;\n"
FRAME_GLASS_KEPT = """
  std::optional<ui::ColorVariant> solid_color_;
  KiteGlass glass_{this, KiteGlass::Kind::kCard};
"""
FRAME_COLOR = "  ui::ColorVariant background_color() const { return bubble_border_->color(); }\n"
FRAME_HAS_GLASS = "  bool has_glass() const { return glass_.shown(); }\n"
FRAME_PRIVATE = "  // The positioning options for the close button and the minimize button.\n"
FRAME_DECLARED = """  void RefreshGlass();
  gfx::PointF GetGlassOrigin() const;

"""
FRAME_SHOWN = "  input_protector_.VisibilityChanged(is_visible);\n"
FRAME_MOVES = """  if (!is_visible) {
    glass_.Closing();
  } else if (GetWidget() && GetWidget()->CanActivate()) {
    glass_.Opened(GetGlassOrigin());
  }
"""
FRAME_PAINT = "  OnPaintBackground(canvas);\n  // Border comes after children.\n"
FRAME_SET = """void BubbleFrameView::SetBackgroundColor(ui::ColorVariant color) {
"""
FRAME_UPDATE = """void BubbleFrameView::UpdateClientViewBackground() {
"""
FRAME_CODE = """void BubbleFrameView::RefreshGlass() {
  if (!bubble_border_ || !GetColorProvider()) {
    return;
  }
  if (!solid_color_) {
    solid_color_ = bubble_border_->color();
  }
  const ui::ColorProvider* colors = GetColorProvider();
  const SkColor solid = solid_color_->ResolveToSkColor(colors);
  const bool ordinary =
      solid == colors->GetColor(ui::kColorBubbleBackground) ||
      solid == colors->GetColor(ui::kColorDialogBackground) ||
      solid == colors->GetColor(ui::kColorSysBase);
  if (!ordinary) {
    glass_.Clear();
  }
  if (ordinary && glass_.Apply(bubble_border_->GetInsets(),
                               bubble_border_->rounded_corners(), solid)) {
    bubble_border_->set_background_color(ui::ColorVariant(SK_ColorTRANSPARENT));
  } else {
    bubble_border_->set_background_color(*solid_color_);
  }
}

gfx::PointF BubbleFrameView::GetGlassOrigin() const {
  const gfx::RectF card(GetContentsBounds());
  const BubbleBorder::Arrow arrow = bubble_border_->arrow();
  if (!BubbleBorder::has_arrow(arrow)) {
    return card.CenterPoint();
  }
  const float x = BubbleBorder::is_arrow_at_center(arrow)
                      ? card.CenterPoint().x()
                      : (BubbleBorder::is_arrow_on_left(arrow) ? card.x()
                                                               : card.right());
  return gfx::PointF(
      x, BubbleBorder::is_arrow_on_top(arrow) ? card.y() : card.bottom());
}

"""

BOX_KEPT = "  std::optional<ui::ColorId> border_color_id_;\n"
BOX_SHOWN = "  bool HasBubbleBorder() const;\n"
BOX_GLASS_SHOWN = "  KiteGlass& glass() { return glass_; }\n"
BOX_BACKGROUND = "    SetBackground(std::make_unique<BubbleBackground>(bubble_border.get()));\n  }\n  SetBorder(std::move(bubble_border));\n"
BOX_GLASS = """  if (!use_ash_system_ui_layout_ && !border_color_id_.has_value() &&
      GetColorProvider() &&
      glass_.Apply(outside_border_insets_, background_rounded_corners_,
                   GetColorProvider()->GetColor(id))) {
    SetBackground(nullptr);
  }
"""
BOX_PAINT = "void MenuScrollViewContainer::OnPaintBackground(gfx::Canvas* canvas) {\n"
BOX_PAINT_GLASS = """  if (glass_.shown()) {
    glass_.Paint(canvas);
    return;
  }

"""

HOST_BOUNDS = "  params.bounds = init_params.bounds;\n"
HOST_IN_WINDOW = """#if defined(USE_AURA)
  if (KiteGlass::MenuBelongsInWindow(params)) {
    params.init_properties_container.SetProperty(kKiteInsideWindowKey, true);
    params.native_widget = new NativeWidgetAura(this);
  }
#endif
"""
HOST_SHOWN = "  ShowInactive();\n"
HOST_OPENED = """  if (submenu_ && submenu_->GetScrollViewContainer()) {
    KiteGlass& glass = submenu_->GetScrollViewContainer()->glass();
    if (glass.shown()) {
      const gfx::RectF menu(
          submenu_->GetScrollViewContainer()->GetContentsBounds());
      glass.Opened(menu.origin());
    }
  }
"""
HOST_HIDES = "  ReleaseMenuHostCapture();\n  Hide();\n"
HOST_CLOSES = """  ReleaseMenuHostCapture();
  Hide();
  if (submenu_ && submenu_->GetScrollViewContainer()) {
    submenu_->GetScrollViewContainer()->glass().Closing();
  }
"""

SPACE = """      pending_state_.monitor_bounds = display.bounds();
    }
  }
}
"""
SPACE_IN_WINDOW = """      pending_state_.monitor_bounds = display.bounds();
    }
  }
  pending_state_.monitor_bounds = KiteGlass::SpaceForMenus(
      owner_ ? owner_->GetNativeWindow() : gfx::NativeWindow(),
      pending_state_.monitor_bounds);
}
"""

MENU_WINDOW = "    bool is_menu = window->GetType() == aura::client::WINDOW_TYPE_MENU;\n"
MENU_WINDOW_KEPT = """    bool is_menu = window->GetType() == aura::client::WINDOW_TYPE_MENU &&
                   !window->GetProperty(kKiteInsideWindowKey);
"""

WINDOWS_DELEGATE = "chrome/browser/ui/views/chrome_views_delegate_win.cc"
WINDOWS_TYPE = "  if (params->delegate && params->delegate->use_desktop_widget_override()) {\n"
WINDOWS_CARD = """  if (views::KiteGlass::CardBelongsInWindow(*params)) {
    native_widget_type = NativeWidgetType::kNativeWidgetAura;
  }

"""

SCROLL_COLOR = """  std::optional<ui::ColorVariant> background_color_ =
      ui::kColorDialogBackground;
"""

WINDOWS_MENU_FONT = """  context_menu_font_list = font_list =
      gfx::FontList(gfx::win::GetSystemFont(gfx::win::SystemFont::kMenu));

"""


def include(path, header):
    text = features.read(path)
    line = f'#include "{header}"\n'
    if line in text:
        return
    condition = re.search(r"^#if (defined|BUILDFLAG|\(|!)", text, re.M)
    at = text.rindex('\n#include "', 0, condition.start() if condition else len(text)) + 1
    end = text.index("\n", at) + 1
    features.write(path, text[:end] + line + text[end:])


def tone_layers(src):
    header = src / f"{LAYER}.h"
    code = src / f"{LAYER}.cc"
    features.replace_once(header, TONE_DECLARED, TONE_DECLARED + "  void SetBackdropTone(float saturation, float brightness);\n")
    features.replace_once(
        header, TONE_KEPT, TONE_KEPT + "  float backdrop_saturation_ = 1.0f;\n  float backdrop_brightness_ = 1.0f;\n"
    )
    features.replace_once(
        code, TONE_COPIED, TONE_COPIED + "  clone->SetBackdropTone(backdrop_saturation_, backdrop_brightness_);\n"
    )
    features.replace_once(code, TONE_SET, TONE_CODE + TONE_SET)
    features.replace_once(code, BLUR_USED, BLUR_USED + TONE_USED)


def add_files(src, kite):
    for name in FILES:
        shutil.copyfile(kite / "engine/kite/views" / name, src / VIEWS / name)
    build = src / VIEWS / "BUILD.gn"
    for kind in ("h", "cc"):
        line = f'    "bubble/bubble_frame_view.{kind}",\n'
        features.replace_once(build, line, line + f'    "kite_glass.{kind}",\n')


def frost_cards(src):
    header = src / f"{FRAME}.h"
    code = src / f"{FRAME}.cc"
    include(header, "ui/views/kite_glass.h")
    include(header, "ui/gfx/geometry/point_f.h")
    text = features.read(header)
    if "#include <optional>\n" not in text:
        features.replace_once(header, "#include <memory>\n", "#include <memory>\n#include <optional>\n")
    features.replace_once(header, FRAME_KEPT, FRAME_KEPT + FRAME_GLASS_KEPT)
    features.replace_once(header, FRAME_COLOR, FRAME_COLOR + FRAME_HAS_GLASS)
    features.replace_once(header, FRAME_PRIVATE, FRAME_DECLARED + FRAME_PRIVATE)
    for name in ("ui/color/color_id.h", "ui/color/color_provider.h", "ui/gfx/geometry/rect_f.h"):
        include(code, name)
    features.replace_once(code, FRAME_SHOWN, FRAME_SHOWN + FRAME_MOVES)
    features.replace_once(code, FRAME_PAINT, "  OnPaintBackground(canvas);\n  glass_.Paint(canvas);\n  // Border comes after children.\n")
    features.replace_once(code, FRAME_SET, FRAME_SET + "  solid_color_ = color;\n")
    features.replace_once(code, FRAME_UPDATE, FRAME_CODE + FRAME_UPDATE + "  RefreshGlass();\n")
    features.replace_once(
        src / f"{VIEWS}/controls/scroll_view.h", SCROLL_COLOR, "  std::optional<ui::ColorVariant> background_color_;\n"
    )


def frost_menus(src):
    header = src / f"{MENU_BOX}.h"
    code = src / f"{MENU_BOX}.cc"
    include(header, "ui/views/kite_glass.h")
    features.replace_once(header, BOX_KEPT, BOX_KEPT + "  KiteGlass glass_{this, KiteGlass::Kind::kMenu};\n")
    features.replace_once(header, BOX_SHOWN, BOX_SHOWN + BOX_GLASS_SHOWN)
    features.replace_once(code, BOX_BACKGROUND, BOX_BACKGROUND + BOX_GLASS)
    features.replace_once(code, BOX_PAINT, BOX_PAINT + BOX_PAINT_GLASS)
    host = src / f"{MENU}/menu_host.cc"
    include(host, "ui/views/kite_glass.h")
    include(host, "ui/gfx/geometry/rect_f.h")
    text = features.read(host)
    if '#include "ui/views/widget/native_widget_aura.h"' not in text:
        features.write(
            host,
            text.replace(
                "\nnamespace views {\n",
                '\n#if defined(USE_AURA)\n#include "ui/views/widget/native_widget_aura.h"\n#endif\n\nnamespace views {\n',
                1,
            ),
        )
    features.replace_once(host, HOST_BOUNDS, HOST_BOUNDS + "\n" + HOST_IN_WINDOW)
    features.replace_once(host, HOST_SHOWN, HOST_SHOWN + HOST_OPENED)
    features.replace_once(host, HOST_HIDES, HOST_CLOSES)
    controller = src / f"{MENU}/menu_controller.cc"
    include(controller, "ui/views/kite_glass.h")
    features.replace_once(controller, SPACE, SPACE_IN_WINDOW)
    window = src / f"{VIEWS}/widget/desktop_aura/desktop_native_widget_aura.cc"
    include(window, "ui/views/kite_glass.h")
    features.replace_once(window, MENU_WINDOW, MENU_WINDOW_KEPT)
    windows = src / f"{MENU}/menu_config_win.cc"
    features.replace_once(windows, WINDOWS_MENU_FONT, "  context_menu_font_list = font_list;\n\n")


def keep_cards_in_window(src):
    delegate = src / WINDOWS_DELEGATE
    include(delegate, "ui/views/kite_glass.h")
    features.replace_once(delegate, WINDOWS_TYPE, WINDOWS_CARD + WINDOWS_TYPE)


def smooth_text(src):
    for path, before, after in SMOOTH_TEXT:
        features.replace_once(src / path, before, after)


def apply(src, kite):
    tone_layers(src)
    smooth_text(src)
    add_files(src, kite)
    frost_cards(src)
    frost_menus(src)
    keep_cards_in_window(src)
