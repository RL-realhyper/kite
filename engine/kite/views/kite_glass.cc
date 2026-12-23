#include "ui/views/kite_glass.h"

#include <algorithm>
#include <utility>
#include <vector>

#include "base/time/time.h"
#include "cc/paint/paint_canvas.h"
#include "cc/paint/paint_flags.h"
#include "third_party/skia/include/core/SkRRect.h"
#include "ui/gfx/animation/animation.h"
#include "ui/gfx/canvas.h"
#include "ui/gfx/color_utils.h"
#include "ui/gfx/geometry/insets_f.h"
#include "ui/gfx/geometry/rect_f.h"
#include "ui/gfx/geometry/rrect_f.h"
#include "ui/gfx/skia_paint_util.h"
#include "ui/views/view.h"

#if defined(USE_AURA)
#include "ui/aura/window.h"
#include "ui/compositor/layer.h"
#include "ui/compositor/layer_animation_observer.h"
#include "ui/compositor/layer_owner.h"
#include "ui/compositor/layer_solid_color.h"
#include "ui/compositor/layer_tree_owner.h"
#include "ui/compositor/scoped_layer_animation_settings.h"
#include "ui/gfx/animation/linear_animation.h"
#include "ui/gfx/geometry/cubic_bezier.h"
#include "ui/gfx/geometry/transform.h"
#include "ui/gfx/geometry/transform_util.h"
#include "ui/views/animation/animation_delegate_views.h"
#include "ui/views/widget/desktop_aura/desktop_native_widget_aura.h"
#include "ui/wm/core/window_animations.h"
#include "ui/wm/core/window_util.h"
#endif

namespace views {

DEFINE_UI_CLASS_PROPERTY_KEY(bool, kKiteInsideWindowKey, false)

namespace {

[[maybe_unused]] bool g_glass_allowed = true;
bool g_motion_allowed = true;

}  // namespace

#if defined(USE_AURA)

namespace {

constexpr float kBlur = 36.0f;
constexpr float kBlurQuality = 0.33f;
constexpr int kSmallestWidth = 720;
constexpr int kSmallestHeight = 560;
constexpr base::TimeDelta kCardOpens = base::Milliseconds(340);
constexpr base::TimeDelta kMenuOpens = base::Milliseconds(220);
constexpr base::TimeDelta kCloses = base::Milliseconds(150);

internal::NativeWidgetPrivate* HostOf(aura::Window* window) {
  aura::Window* root = window ? window->GetRootWindow() : nullptr;
  return root ? DesktopNativeWidgetAura::ForWindow(root) : nullptr;
}

bool IsRoomy(aura::Window* window) {
  if (!HostOf(window)) {
    return false;
  }
  const gfx::Size size = window->GetRootWindow()->bounds().size();
  return size.width() >= kSmallestWidth && size.height() >= kSmallestHeight;
}

bool IsInsideWindow(const View* view) {
  const Widget* widget = view->GetWidget();
  internal::NativeWidgetPrivate* host =
      widget ? HostOf(widget->GetNativeWindow()) : nullptr;
  return host && host->GetWidget() != widget;
}

class Fade : public ui::ImplicitAnimationObserver {
 public:
  explicit Fade(std::unique_ptr<ui::LayerTreeOwner> picture)
      : picture_(std::move(picture)) {}

  Fade(const Fade&) = delete;
  Fade& operator=(const Fade&) = delete;

  ~Fade() override { StopObservingImplicitAnimations(); }

  void Start() {
    ui::Layer* root = picture_->root();
    root->SetVisible(true);
    root->SetOpacity(1.0f);
    for (ui::Layer* child : std::vector<ui::Layer*>(root->children().begin(),
                                                    root->children().end())) {
      ui::ScopedLayerAnimationSettings settings(child->GetAnimator());
      settings.SetTransitionDuration(kCloses);
      child->SetOpacity(0.0f);
    }
    ui::ScopedLayerAnimationSettings settings(root->GetAnimator());
    settings.SetTransitionDuration(kCloses);
    settings.AddObserver(this);
    root->SetTransform(
        gfx::GetScaleTransform(gfx::Rect(root->size()).CenterPoint(), 0.97f));
  }

  void OnImplicitAnimationsCompleted() override { delete this; }

 private:
  std::unique_ptr<ui::LayerTreeOwner> picture_;
};

}  // namespace

class KiteGlass::Plate : public ui::LayerOwner, public AnimationDelegateViews {
 public:
  Plate(View* surface, Kind kind)
      : ui::LayerOwner(ui::Layer::Create(ui::LAYER_SOLID_COLOR)),
        AnimationDelegateViews(surface),
        surface_(surface),
        kind_(kind) {
    if (!surface_->layer()) {
      surface_->SetPaintToLayer();
    }
    surface_->layer()->SetFillsBoundsOpaquely(false);
    layer()->SetFillsBoundsOpaquely(false);
    layer()->SetBackgroundBlur(kBlur);
    layer()->SetBackdropFilterQuality(kBlurQuality);
    layer()->SetIsFastRoundedCorner(true);
    surface_->AddLayerToRegion(layer(), LayerRegion::kBelow);
  }

  Plate(const Plate&) = delete;
  Plate& operator=(const Plate&) = delete;

  ~Plate() override {
    Stop();
    surface_->RemoveLayerFromRegions(layer());
  }

  void Set(const gfx::Insets& margin,
           const gfx::RoundedCornersF& corners,
           SkColor solid) {
    const bool dark = color_utils::IsDark(solid);
    margin_ = margin;
    corners_ = corners;
    dark_ = dark;
    layer()->SetRoundedCornerRadius(corners);
    layer()->SetBackdropTone(dark ? 1.7f : 1.8f, dark ? 0.6f : 1.04f);
    layer()->AsSolidColor()->SetColor(
        SkColor4f::FromColor(SkColorSetA(solid, Tint())));
    Place();
  }

  void Paint(gfx::Canvas* canvas) const {
    gfx::RectF card(surface_->GetLocalBounds());
    card.Inset(gfx::InsetsF(margin_));
    const SkRRect shape(gfx::RRectF(card, corners_));
    cc::PaintFlags sheen;
    sheen.setAntiAlias(true);
    sheen.setShader(gfx::CreateGradientShader(
        gfx::Point(0, static_cast<int>(card.y())),
        gfx::Point(0, static_cast<int>(card.y() + card.height() * 0.42f)),
        SkColorSetA(SK_ColorWHITE, dark_ ? 0x16 : 0x66),
        SkColorSetA(SK_ColorWHITE, 0)));
    canvas->sk_canvas()->drawRRect(shape, sheen);
    SkRRect line = shape;
    line.inset(0.5f, 0.5f);
    cc::PaintFlags edge;
    edge.setAntiAlias(true);
    edge.setStyle(cc::PaintFlags::kStroke_Style);
    edge.setStrokeWidth(1.0f);
    edge.setColor(SkColorSetA(SK_ColorWHITE, dark_ ? 0x26 : 0xC0));
    canvas->sk_canvas()->drawRRect(line, edge);
  }

  void Open(const gfx::PointF& origin) {
    origin_ = origin;
    animation_ = std::make_unique<gfx::LinearAnimation>(
        kind_ == Kind::kCard ? kCardOpens : kMenuOpens,
        gfx::LinearAnimation::kDefaultFrameRate, this);
    ShowAt(0.0);
    animation_->Start();
  }

  void Stop() {
    if (animation_) {
      animation_.reset();
      ShowAt(1.0);
    }
  }

  void OnViewLayerBoundsSet(View* view) override { Place(); }

  void AnimationProgressed(const gfx::Animation* animation) override {
    ShowAt(animation->GetCurrentValue());
  }

  void AnimationEnded(const gfx::Animation* animation) override {
    ShowAt(1.0);
  }

 private:
  SkAlpha Tint() const {
    const Widget* widget = surface_->GetWidget();
    if (widget && widget->IsModal()) {
      return dark_ ? 0xE0 : 0xF4;
    }
    return dark_ ? 0xA6 : 0xC2;
  }

  void Place() {
    if (!surface_->layer()) {
      return;
    }
    gfx::Rect bounds = surface_->layer()->bounds();
    bounds.Inset(margin_);
    layer()->SetBounds(bounds);
  }

  void ShowAt(double time) {
    Widget* widget = surface_->GetWidget();
    if (!widget || !widget->GetNativeWindow() || !surface_->layer()) {
      return;
    }
    static const gfx::CubicBezier settle(0.34, 1.25, 0.64, 1.0);
    const float smallest = kind_ == Kind::kCard ? 0.94f : 0.96f;
    const float place = static_cast<float>(settle.Solve(time));
    const float clear = std::clamp(static_cast<float>(time) * 1.9f, 0.0f, 1.0f);
    const float scale = smallest + (1.0f - smallest) * place;
    gfx::Transform transform;
    if (time < 1.0) {
      transform.Translate(origin_.x(), origin_.y() - 6.0f * (1.0f - place));
      transform.Scale(scale, scale);
      transform.Translate(-origin_.x(), -origin_.y());
    }
    aura::Window* window = widget->GetNativeWindow();
    window->SetTransform(transform);
    layer()->SetOpacity(clear);
    Clear(surface_->layer(), clear);
    for (aura::Window* child : window->children()) {
      Clear(child->layer(), clear);
    }
  }

  void Clear(ui::Layer* content, float clear) {
    content->SetOpacity(clear);
    content->SetLayerBlur(clear < 1.0f ? 10.0f * (1.0f - clear) : 0.0f);
  }

  const raw_ptr<View> surface_;
  const Kind kind_;
  gfx::Insets margin_;
  gfx::RoundedCornersF corners_;
  gfx::PointF origin_;
  bool dark_ = false;
  std::unique_ptr<gfx::LinearAnimation> animation_;
};

bool KiteGlass::CardBelongsInWindow(const Widget::InitParams& params) {
  return g_glass_allowed &&
         params.type == Widget::InitParams::TYPE_BUBBLE && params.parent &&
         !params.child && IsRoomy(params.parent);
}

bool KiteGlass::MenuBelongsInWindow(const Widget::InitParams& params) {
  return g_glass_allowed && params.parent && IsRoomy(params.parent) &&
         params.parent->GetRootWindow()->GetBoundsInScreen().Contains(
             params.bounds);
}

gfx::Rect KiteGlass::SpaceForMenus(gfx::NativeWindow owner,
                                   const gfx::Rect& screen) {
  if (!g_glass_allowed || !IsRoomy(owner)) {
    return screen;
  }
  gfx::Rect space = owner->GetRootWindow()->GetBoundsInScreen();
  space.Intersect(screen);
  return space.width() >= kSmallestWidth && space.height() >= kSmallestHeight
             ? space
             : screen;
}

bool KiteGlass::Apply(const gfx::Insets& margin,
                      const gfx::RoundedCornersF& corners,
                      SkColor solid) {
  if (!g_glass_allowed || !IsInsideWindow(surface_)) {
    Clear();
    return false;
  }
  if (!plate_) {
    plate_ = std::make_unique<Plate>(surface_, kind_);
  }
  wm::SetWindowVisibilityAnimationTransition(
      surface_->GetWidget()->GetNativeWindow(), wm::ANIMATE_NONE);
  plate_->Set(margin, corners, solid);
  return true;
}

void KiteGlass::Clear() {
  plate_.reset();
}

void KiteGlass::Paint(gfx::Canvas* canvas) const {
  if (plate_) {
    plate_->Paint(canvas);
  }
}

void KiteGlass::Opened(const gfx::PointF& origin) {
  if (plate_ && IsMotionAllowed()) {
    plate_->Open(origin);
  }
}

void KiteGlass::Closing() {
  if (!plate_) {
    return;
  }
  plate_->Stop();
  aura::Window* window = surface_->GetWidget()
                             ? surface_->GetWidget()->GetNativeWindow()
                             : nullptr;
  if (!IsMotionAllowed() || !window || !window->parent() ||
      !window->parent()->IsVisible() || !window->OwnsLayer()) {
    return;
  }
  (new Fade(wm::RecreateLayers(window)))->Start();
}

#else

class KiteGlass::Plate {};

bool KiteGlass::CardBelongsInWindow(const Widget::InitParams& params) {
  return false;
}

bool KiteGlass::MenuBelongsInWindow(const Widget::InitParams& params) {
  return false;
}

gfx::Rect KiteGlass::SpaceForMenus(gfx::NativeWindow owner,
                                   const gfx::Rect& screen) {
  return screen;
}

bool KiteGlass::Apply(const gfx::Insets& margin,
                      const gfx::RoundedCornersF& corners,
                      SkColor solid) {
  return false;
}

void KiteGlass::Clear() {}

void KiteGlass::Paint(gfx::Canvas* canvas) const {}

void KiteGlass::Opened(const gfx::PointF& origin) {}

void KiteGlass::Closing() {}

#endif

KiteGlass::KiteGlass(View* surface, Kind kind)
    : surface_(surface), kind_(kind) {}

KiteGlass::~KiteGlass() = default;

void KiteGlass::SetAllowed(bool glass, bool motion) {
  g_glass_allowed = glass;
  g_motion_allowed = motion;
}

bool KiteGlass::IsMotionAllowed() {
  return g_motion_allowed && !gfx::Animation::PrefersReducedMotion();
}

}  // namespace views
