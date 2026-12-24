#include "ui/views/kite_glass.h"

#include <algorithm>
#include <utility>
#include <vector>

#include "base/location.h"
#include "base/task/sequenced_task_runner.h"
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
#include "ui/compositor/layer_owner.h"
#include "ui/compositor/layer_solid_color.h"
#include "ui/compositor/layer_tree_owner.h"
#include "ui/compositor/layer_type.h"
#include "ui/gfx/animation/animation_delegate.h"
#include "ui/gfx/animation/linear_animation.h"
#include "ui/gfx/geometry/cubic_bezier.h"
#include "ui/gfx/geometry/transform.h"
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

constexpr float kBlur = 40.0f;
constexpr float kBlurQuality = 0.33f;
constexpr int kSmallestWidth = 720;
constexpr int kSmallestHeight = 560;
constexpr int kShadowRoom = 48;
constexpr float kFaintest = 0.01f;
constexpr base::TimeDelta kCardOpens = base::Milliseconds(400);
constexpr base::TimeDelta kMenuOpens = base::Milliseconds(240);
constexpr base::TimeDelta kCloses = base::Milliseconds(200);
constexpr float kSmallestCard = 0.94f;
constexpr float kSmallestMenu = 0.95f;
constexpr float kCardLift = 6.0f;
constexpr float kCardHaze = 12.0f;
constexpr float kMenuHaze = 10.0f;
constexpr SkColor kDayRim = SkColorSetARGB(0xCC, 0xFF, 0xFF, 0xFF);
constexpr SkColor kTwilightRim = SkColorSetARGB(0x2E, 0xF5, 0xF7, 0xFF);
constexpr SkColor kBlackRim = SkColorSetARGB(0x33, 0xA9, 0xC8, 0xFF);
constexpr float kSheen = 0.55f;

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

float Standard(double time) {
  static const gfx::CubicBezier curve(0.2, 0.0, 0.0, 1.0);
  return static_cast<float>(curve.Solve(time));
}

float Emphasized(double time) {
  static const gfx::CubicBezier curve(0.05, 0.7, 0.1, 1.0);
  return static_cast<float>(curve.Solve(time));
}

gfx::Transform Shrink(const gfx::PointF& origin, float scale, float lift) {
  gfx::Transform transform;
  transform.Translate(origin.x(), origin.y() - lift);
  transform.Scale(scale, scale);
  transform.Translate(-origin.x(), -origin.y());
  return transform;
}

class Fade : public gfx::AnimationDelegate {
 public:
  Fade(std::unique_ptr<ui::LayerTreeOwner> picture,
       const gfx::PointF& origin,
       float smallest,
       float lift,
       float blur)
      : picture_(std::move(picture)),
        origin_(origin),
        smallest_(smallest),
        lift_(lift),
        blur_(blur),
        animation_(kCloses, gfx::LinearAnimation::kDefaultFrameRate, this) {}

  Fade(const Fade&) = delete;
  Fade& operator=(const Fade&) = delete;

  void Start() {
    picture_->root()->SetVisible(true);
    picture_->root()->SetOpacity(1.0f);
    animation_.Start();
  }

  void AnimationProgressed(const gfx::Animation* animation) override {
    const float gone = Standard(animation->GetCurrentValue());
    ui::Layer* root = picture_->root();
    root->SetTransform(
        Shrink(origin_, 1.0f - (1.0f - smallest_) * gone, lift_ * gone));
    for (ui::Layer* child : root->children()) {
      child->SetOpacity(1.0f - gone);
      if (child->type() != ui::LAYER_SOLID_COLOR) {
        child->SetLayerBlur(blur_ * gone);
      }
    }
  }

  void AnimationEnded(const gfx::Animation* animation) override {
    picture_->root()->SetVisible(false);
    base::SequencedTaskRunner::GetCurrentDefault()->DeleteSoon(FROM_HERE, this);
  }

 private:
  std::unique_ptr<ui::LayerTreeOwner> picture_;
  const gfx::PointF origin_;
  const float smallest_;
  const float lift_;
  const float blur_;
  gfx::LinearAnimation animation_;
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
    rim_ = !dark ? kDayRim
                 : (SkColorGetB(solid) < 0x28 ? kBlackRim : kTwilightRim);
    layer()->SetRoundedCornerRadius(corners);
    layer()->SetBackdropTone(1.9f, dark ? 0.62f : 1.15f);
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
        SkColorSetA(rim_, static_cast<SkAlpha>(SkColorGetA(rim_) * kSheen)),
        SkColorSetA(rim_, 0)));
    canvas->sk_canvas()->drawRRect(shape, sheen);
    SkRRect line = shape;
    line.inset(0.5f, 0.5f);
    cc::PaintFlags edge;
    edge.setAntiAlias(true);
    edge.setStyle(cc::PaintFlags::kStroke_Style);
    edge.setStrokeWidth(1.0f);
    edge.setColor(rim_);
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

  float Smallest() const {
    return kind_ == Kind::kCard ? kSmallestCard : kSmallestMenu;
  }

  float Lift() const { return kind_ == Kind::kCard ? kCardLift : 0.0f; }

  float Haze() const { return kind_ == Kind::kCard ? kCardHaze : kMenuHaze; }

  gfx::PointF origin() const {
    return origin_.IsOrigin() ? gfx::RectF(surface_->GetLocalBounds()).CenterPoint()
                              : origin_;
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
    return dark_ ? 0x9E : 0xCC;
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
    static const gfx::CubicBezier card_settles(0.34, 1.25, 0.64, 1.0);
    static const gfx::CubicBezier menu_settles(0.34, 1.3, 0.64, 1.0);
    const bool card = kind_ == Kind::kCard;
    const float place = static_cast<float>(
        (card ? card_settles : menu_settles).Solve(time));
    const float clear =
        std::clamp(card ? Emphasized(time) : place, kFaintest, 1.0f);
    aura::Window* window = widget->GetNativeWindow();
    window->SetTransform(
        time < 1.0 ? Shrink(origin_, 1.0f - (1.0f - Smallest()) * (1.0f - place),
                            Lift() * (1.0f - place))
                   : gfx::Transform());
    layer()->SetOpacity(
        std::clamp(card ? Standard(time) : place, kFaintest, 1.0f));
    Clear(surface_->layer(), clear);
    for (aura::Window* child : window->children()) {
      Clear(child->layer(), clear);
    }
  }

  void Clear(ui::Layer* content, float clear) {
    content->SetOpacity(clear);
    content->SetLayerBlur(clear < 1.0f ? Haze() * (1.0f - clear) : 0.0f);
  }

  const raw_ptr<View> surface_;
  const Kind kind_;
  gfx::Insets margin_;
  gfx::RoundedCornersF corners_;
  gfx::PointF origin_;
  bool dark_ = false;
  SkColor rim_ = kDayRim;
  std::unique_ptr<gfx::LinearAnimation> animation_;
};

bool KiteGlass::CardBelongsInWindow(const Widget::InitParams& params) {
  return g_glass_allowed &&
         params.type == Widget::InitParams::TYPE_BUBBLE && params.parent &&
         !params.child && IsRoomy(params.parent);
}

bool KiteGlass::MenuBelongsInWindow(const Widget::InitParams& params) {
  if (!g_glass_allowed || !params.parent || !IsRoomy(params.parent)) {
    return false;
  }
  gfx::Rect menu = params.bounds;
  menu.Inset(gfx::Insets::VH(std::min(menu.height() / 2, kShadowRoom),
                             std::min(menu.width() / 2, kShadowRoom)));
  return params.parent->GetRootWindow()->GetBoundsInScreen().Contains(menu);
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
  const gfx::PointF origin = plate_->origin();
  const float smallest = plate_->Smallest();
  const float lift = plate_->Lift();
  const float haze = plate_->Haze();
  (new Fade(wm::RecreateLayers(window), origin, smallest, lift, haze))->Start();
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
