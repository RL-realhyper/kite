#include "chrome/browser/kite/page_motion.h"

#include <algorithm>
#include <memory>
#include <utility>

#include "base/memory/raw_ptr.h"
#include "base/memory/weak_ptr.h"
#include "base/time/time.h"
#include "base/timer/timer.h"
#include "content/public/browser/navigation_handle.h"
#include "content/public/browser/web_contents.h"
#include "content/public/browser/web_contents_observer.h"
#include "ui/base/class_property.h"
#include "ui/views/controls/webview/webview.h"
#include "ui/views/kite_glass.h"
#include "ui/views/widget/widget.h"

#if defined(USE_AURA)
#include "cc/paint/paint_flags.h"
#include "third_party/skia/include/core/SkColor.h"
#include "ui/aura/window.h"
#include "ui/color/color_id.h"
#include "ui/color/color_provider.h"
#include "ui/compositor/layer.h"
#include "ui/compositor/layer_animator.h"
#include "ui/compositor/layer_delegate.h"
#include "ui/compositor/layer_solid_color.h"
#include "ui/compositor/layer_tree_owner.h"
#include "ui/compositor/paint_recorder.h"
#include "ui/compositor/scoped_layer_animation_settings.h"
#include "ui/gfx/animation/linear_animation.h"
#include "ui/gfx/animation/tween.h"
#include "ui/gfx/canvas.h"
#include "ui/gfx/geometry/cubic_bezier.h"
#include "ui/gfx/geometry/point_f.h"
#include "ui/gfx/geometry/rect.h"
#include "ui/gfx/geometry/transform.h"
#include "ui/gfx/skia_paint_util.h"
#include "ui/views/animation/animation_delegate_views.h"
#include "ui/wm/core/window_util.h"
#endif

namespace kite {

#if defined(USE_AURA)

namespace {

constexpr base::TimeDelta kArriveWait = base::Milliseconds(70);
constexpr base::TimeDelta kArrive = base::Milliseconds(340);
constexpr base::TimeDelta kRecede = base::Milliseconds(300);
constexpr base::TimeDelta kSwap = base::Milliseconds(240);
constexpr base::TimeDelta kLongestHold = base::Milliseconds(400);
constexpr base::TimeDelta kCometStep = base::Milliseconds(200);
constexpr base::TimeDelta kCometLeaves = base::Milliseconds(400);
constexpr float kSmallest = 0.92f;
constexpr float kBlur = 16.0f;
constexpr float kSlide = 8.0f;
constexpr float kFaintest = 0.01f;
constexpr base::TimeDelta kPanelWaits = base::Milliseconds(250);
constexpr base::TimeDelta kPanelOpens = base::Milliseconds(280);
constexpr base::TimeDelta kPanelCloses = base::Milliseconds(200);
constexpr base::TimeDelta kPageFades = base::Milliseconds(160);
constexpr base::TimeDelta kPageWaits = base::Milliseconds(50);
constexpr int kPanelGap = 12;
constexpr float kPanelSlide = 24.0f;
constexpr float kPanelBlur = 10.0f;
constexpr float kPanelSmallest = 0.98f;
constexpr int kCometHeight = 12;
constexpr int kCometLine = 3;
constexpr base::TimeDelta kSweep = base::Milliseconds(700);
constexpr int kSweepWidth = 256;
constexpr int kSweepHeight = 8;
constexpr float kSweepShare = 0.6f;

float Part(base::TimeDelta now, base::TimeDelta start, base::TimeDelta length) {
  return std::clamp(static_cast<float>((now - start) / length), 0.0f, 1.0f);
}

float Standard(float time) {
  static const gfx::CubicBezier curve(0.2, 0.0, 0.0, 1.0);
  return static_cast<float>(curve.Solve(time));
}

float Emphasized(float time) {
  static const gfx::CubicBezier curve(0.05, 0.7, 0.1, 1.0);
  return static_cast<float>(curve.Solve(time));
}

void Zoom(ui::Layer* layer, float shown) {
  gfx::Transform transform;
  if (shown < 1.0f) {
    const float scale = kSmallest + (1.0f - kSmallest) * shown;
    const gfx::PointF middle(layer->size().width() * 0.5f,
                             layer->size().height() * 0.45f);
    transform.Translate(middle.x(), middle.y());
    transform.Scale(scale, scale);
    transform.Translate(-middle.x(), -middle.y());
  }
  layer->SetTransform(transform);
  layer->SetOpacity(std::max(shown, kFaintest));
  layer->SetLayerBlur(kBlur * (1.0f - shown));
}

void SlidePanel(ui::Layer* layer, float shown) {
  gfx::Transform transform;
  if (shown < 1.0f) {
    const float scale = kPanelSmallest + (1.0f - kPanelSmallest) * shown;
    const gfx::PointF middle(layer->size().width() * 0.5f,
                             layer->size().height() * 0.5f);
    transform.Translate(middle.x() + kPanelSlide * (1.0f - shown), middle.y());
    transform.Scale(scale, scale);
    transform.Translate(-middle.x(), -middle.y());
  }
  layer->SetTransform(transform);
  layer->SetOpacity(std::max(shown, kFaintest));
  layer->SetLayerBlur(kPanelBlur * (1.0f - shown));
}

ui::Layer* LayerOf(content::WebContents* page) {
  aura::Window* window = page ? page->GetNativeView() : nullptr;
  return window ? window->layer() : nullptr;
}

void ShowFully(content::WebContents* page) {
  if (ui::Layer* layer = LayerOf(page)) {
    layer->SetTransform(gfx::Transform());
    layer->SetOpacity(1.0f);
    layer->SetLayerBlur(0.0f);
  }
}

class Sweep : public ui::LayerDelegate {
 public:
  Sweep()
      : frame_(ui::Layer::Create(ui::LAYER_NOT_DRAWN)),
        light_(ui::Layer::Create(ui::LAYER_TEXTURED)) {
    frame_->SetMasksToBounds(true);
    light_->SetFillsBoundsOpaquely(false);
    light_->set_delegate(this);
    light_->SetBounds(gfx::Rect(0, 0, kSweepWidth, kSweepHeight));
    light_->SetOpacity(0.0f);
    frame_->Add(light_.get());
  }

  Sweep(const Sweep&) = delete;
  Sweep& operator=(const Sweep&) = delete;

  ~Sweep() override { light_->set_delegate(nullptr); }

  void Play(ui::Layer* page) {
    const gfx::Size size = page->size();
    if (size.IsEmpty() || !views::KiteGlass::IsMotionAllowed()) {
      return;
    }
    if (frame_->parent() != page) {
      page->Add(frame_.get());
    }
    page->StackAtTop(frame_.get());
    frame_->SetBounds(gfx::Rect(size));
    light_->SchedulePaint(gfx::Rect(light_->size()));
    light_->GetAnimator()->StopAnimating();
    light_->SetOpacity(1.0f);
    light_->SetTransform(Place(size, -kSweepShare));
    ui::ScopedLayerAnimationSettings settings(light_->GetAnimator());
    settings.SetTransitionDuration(kSweep);
    settings.SetTweenType(gfx::Tween::EASE_OUT);
    light_->SetTransform(Place(size, 1.0f));
    light_->SetOpacity(0.0f);
  }

  void Hide() {
    light_->GetAnimator()->StopAnimating();
    light_->SetOpacity(0.0f);
  }

  void OnPaintLayer(const ui::PaintContext& context) override {
    ui::PaintRecorder recorder(context, light_->size());
    const gfx::Rect left(0, 0, kSweepWidth / 2, kSweepHeight);
    const gfx::Rect right(kSweepWidth / 2, 0, kSweepWidth / 2, kSweepHeight);
    const SkColor clear = SkColorSetA(SK_ColorWHITE, 0);
    const SkColor bright = SkColorSetA(SK_ColorWHITE, 0x59);
    cc::PaintFlags light;
    light.setShader(gfx::CreateGradientShader(left.origin(), left.top_right(),
                                              clear, bright));
    recorder.canvas()->DrawRect(left, light);
    light.setShader(gfx::CreateGradientShader(
        right.origin(), right.top_right(), bright, clear));
    recorder.canvas()->DrawRect(right, light);
  }

  void OnDeviceScaleFactorChanged(float old_scale, float new_scale) override {}

 private:
  static gfx::Transform Place(const gfx::Size& size, float along) {
    gfx::Transform place;
    place.Translate(size.width() * along, 0.0f);
    place.Scale(size.width() * kSweepShare / kSweepWidth,
                static_cast<float>(size.height()) / kSweepHeight);
    return place;
  }

  std::unique_ptr<ui::Layer> frame_;
  std::unique_ptr<ui::Layer> light_;
};

class Comet : public ui::LayerDelegate {
 public:
  explicit Comet(views::WebView* view)
      : view_(view),
        frame_(ui::Layer::Create(ui::LAYER_NOT_DRAWN)),
        line_(ui::Layer::Create(ui::LAYER_TEXTURED)) {
    frame_->SetMasksToBounds(true);
    line_->SetFillsBoundsOpaquely(false);
    line_->set_delegate(this);
    line_->SetOpacity(0.0f);
    frame_->Add(line_.get());
  }

  Comet(const Comet&) = delete;
  Comet& operator=(const Comet&) = delete;

  ~Comet() override { line_->set_delegate(nullptr); }

  void Show(float progress) {
    if (!view_->layer()) {
      return;
    }
    const bool restart = !shown_ || progress < progress_;
    shown_ = true;
    progress_ = std::max(progress, 0.04f);
    Fit();
    line_->GetAnimator()->StopAnimating();
    if (restart) {
      line_->SetTransform(Place(0.0f));
    }
    line_->SetOpacity(1.0f);
    Move();
  }

  void Leave() {
    if (!shown_) {
      return;
    }
    shown_ = false;
    progress_ = 1.0f;
    Fit();
    Move();
    ui::ScopedLayerAnimationSettings settings(line_->GetAnimator());
    settings.SetPreemptionStrategy(
        ui::LayerAnimator::IMMEDIATELY_ANIMATE_TO_NEW_TARGET);
    settings.SetTransitionDuration(Length(kCometLeaves));
    line_->SetOpacity(0.0f);
    sweep_.Play(view_->layer());
  }

  void Hide() {
    shown_ = false;
    sweep_.Hide();
    line_->GetAnimator()->StopAnimating();
    line_->SetOpacity(0.0f);
  }

  void OnPaintLayer(const ui::PaintContext& context) override {
    const ui::ColorProvider* colors = view_->GetColorProvider();
    if (!colors) {
      return;
    }
    const gfx::Size size = line_->size();
    ui::PaintRecorder recorder(context, size);
    gfx::Canvas* canvas = recorder.canvas();
    const SkColor accent = colors->GetColor(ui::kColorSysPrimary);
    const int head = std::min(size.width(), 420);
    const gfx::Rect tail(size.width() - head, 0, head, kCometLine);
    cc::PaintFlags line;
    line.setShader(gfx::CreateGradientShader(
        tail.origin(), tail.top_right(), SkColorSetA(accent, 0x30), accent));
    canvas->DrawRect(tail, line);
    cc::PaintFlags rest;
    rest.setColor(SkColorSetA(accent, 0x30));
    canvas->DrawRect(gfx::Rect(0, 0, size.width() - head, kCometLine), rest);
    const gfx::PointF star(size.width() - 6.0f, kCometLine * 0.5f);
    cc::PaintFlags glow;
    glow.setAntiAlias(true);
    for (const auto& [radius, color] :
         {std::pair(6.0f, SkColorSetA(accent, 0x40)),
          std::pair(4.0f, SkColorSetARGB(0xC0, 0xF3, 0xA6, 0xC8)),
          std::pair(2.5f, SK_ColorWHITE)}) {
      glow.setColor(color);
      canvas->DrawCircle(star, radius, glow);
    }
  }

  void OnDeviceScaleFactorChanged(float old_scale, float new_scale) override {}

 private:
  static base::TimeDelta Length(base::TimeDelta wanted) {
    return views::KiteGlass::IsMotionAllowed() ? wanted : base::TimeDelta();
  }

  gfx::Transform Place(float progress) const {
    gfx::Transform place;
    place.Translate((progress - 1.0f) * line_->size().width(), 0.0f);
    return place;
  }

  void Fit() {
    if (frame_->parent() != view_->layer()) {
      view_->layer()->Add(frame_.get());
    }
    view_->layer()->StackAtTop(frame_.get());
    const gfx::Rect space(0, 0, view_->width(), kCometHeight);
    if (frame_->bounds() != space) {
      frame_->SetBounds(space);
      line_->SetBounds(space);
    }
    line_->SchedulePaint(gfx::Rect(line_->size()));
  }

  void Move() {
    ui::ScopedLayerAnimationSettings settings(line_->GetAnimator());
    settings.SetPreemptionStrategy(
        ui::LayerAnimator::IMMEDIATELY_ANIMATE_TO_NEW_TARGET);
    settings.SetTransitionDuration(Length(kCometStep));
    line_->SetTransform(Place(progress_));
  }

  const raw_ptr<views::WebView> view_;
  std::unique_ptr<ui::Layer> frame_;
  std::unique_ptr<ui::Layer> line_;
  Sweep sweep_;
  float progress_ = 0.0f;
  bool shown_ = false;
};

}  // namespace

class PageMotion : public views::AnimationDelegateViews,
                   public content::WebContentsObserver {
 public:
  explicit PageMotion(views::WebView* view)
      : views::AnimationDelegateViews(view), view_(view), comet_(view) {}

  PageMotion(const PageMotion&) = delete;
  PageMotion& operator=(const PageMotion&) = delete;

  ~PageMotion() override = default;

  void Leave() {
    Settle();
    comet_.Hide();
    Observe(nullptr);
    if (CanMove()) {
      Copy(view_->web_contents(), /*above=*/false);
    }
  }

  void Arrive() {
    content::WebContents* page = view_->web_contents();
    Observe(page);
    const bool first = !std::exchange(seen_page_, true);
    if (page && !first && CanMove()) {
      Play(Kind::kSwitch, kArriveWait + kArrive);
    } else {
      left_.reset();
    }
    if (page && page->ShouldShowLoadingUI()) {
      comet_.Show(static_cast<float>(page->GetLoadProgress()));
    }
  }

  void ReadyToCommitNavigation(content::NavigationHandle* visit) override {
    if (!visit->IsInPrimaryMainFrame() || visit->IsSameDocument() ||
        visit->GetReloadType() != content::ReloadType::NONE || playing_ ||
        !CanMove() || web_contents() != view_->web_contents() ||
        web_contents()->GetLastCommittedURL().is_empty()) {
      return;
    }
    Copy(web_contents(), /*above=*/true);
    if (left_) {
      hold_.Start(FROM_HERE, kLongestHold,
                  base::BindOnce(&PageMotion::Swap, base::Unretained(this)));
    }
  }

  void DidFinishNavigation(content::NavigationHandle* visit) override {
    if (visit->IsInPrimaryMainFrame() &&
        (visit->IsServedFromBackForwardCache() ||
         visit->IsPrerenderedPageActivation())) {
      Swap();
    }
  }

  void DidFirstVisuallyNonEmptyPaint() override { Swap(); }

  void LoadProgressChanged(double progress) override {
    if (web_contents()->ShouldShowLoadingUI() && progress < 1.0) {
      comet_.Show(static_cast<float>(progress));
    }
  }

  void DidStopLoading() override { comet_.Leave(); }

  void WebContentsDestroyed() override {
    hold_.Stop();
    motion_.reset();
    playing_ = false;
    moving_.reset();
    comet_.Hide();
  }

  void AnimationProgressed(const gfx::Animation* animation) override {
    ShowAt(length_ * animation->GetCurrentValue());
  }

  void AnimationEnded(const gfx::Animation* animation) override { Finish(); }

 private:
  enum class Kind { kSwitch, kSwap };

  bool CanMove() const {
    const views::Widget* widget = view_->GetWidget();
    return views::KiteGlass::IsMotionAllowed() && widget &&
           widget->IsVisible() && !widget->IsMinimized() && view_->layer() &&
           !view_->size().IsEmpty();
  }

  void ShowSkyBehind() {
    const ui::ColorProvider* colors = view_->GetColorProvider();
    if (!colors) {
      return;
    }
    behind_ = ui::Layer::Create(ui::LAYER_SOLID_COLOR);
    behind_->AsSolidColor()->SetColor(
        SkColor4f::FromColor(colors->GetColor(ui::kColorSysHeader)));
    behind_->SetBounds(gfx::Rect(view_->size()));
    view_->layer()->Add(behind_.get());
    view_->layer()->StackAtBottom(behind_.get());
  }

  void Copy(content::WebContents* page, bool above) {
    left_.reset();
    if (!LayerOf(page) || !LayerOf(page)->parent()) {
      return;
    }
    left_ = wm::RecreateLayers(page->GetNativeView());
    if (!left_ || !left_->root()) {
      left_.reset();
      return;
    }
    ui::Layer* root = left_->root();
    view_->layer()->Add(root);
    root->SetBounds(gfx::Rect(root->size()));
    if (above) {
      view_->layer()->StackAtTop(root);
    } else {
      view_->layer()->StackAtBottom(root);
    }
  }

  void Swap() {
    if (left_ && !playing_) {
      Play(Kind::kSwap, kSwap);
    }
  }

  void Play(Kind kind, base::TimeDelta length) {
    hold_.Stop();
    kind_ = kind;
    length_ = length;
    moving_ = view_->web_contents()->GetWeakPtr();
    motion_ = std::make_unique<gfx::LinearAnimation>(
        length, gfx::LinearAnimation::kDefaultFrameRate, this);
    playing_ = true;
    if (kind == Kind::kSwitch) {
      ShowSkyBehind();
    }
    ShowAt(base::TimeDelta());
    motion_->Start();
  }

  void ShowAt(base::TimeDelta now) {
    ui::Layer* page = LayerOf(moving_.get());
    ui::Layer* old = left_ ? left_->root() : nullptr;
    if (kind_ == Kind::kSwitch) {
      if (old) {
        Zoom(old, 1.0f - Standard(Part(now, base::TimeDelta(), kRecede)));
      }
      if (page) {
        Zoom(page, Emphasized(Part(now, kArriveWait, kArrive)));
      }
      return;
    }
    const float done = Standard(Part(now, base::TimeDelta(), kSwap));
    if (old) {
      old->SetOpacity(1.0f - done);
    }
    if (page) {
      gfx::Transform slide;
      slide.Translate(kSlide * (1.0f - done), 0.0f);
      page->SetTransform(slide);
    }
  }

  void Settle() {
    hold_.Stop();
    motion_.reset();
    Finish();
  }

  void Finish() {
    playing_ = false;
    ShowFully(moving_.get());
    moving_.reset();
    left_.reset();
    behind_.reset();
  }

  const raw_ptr<views::WebView> view_;
  Comet comet_;
  std::unique_ptr<ui::Layer> behind_;
  std::unique_ptr<ui::LayerTreeOwner> left_;
  std::unique_ptr<gfx::LinearAnimation> motion_;
  base::WeakPtr<content::WebContents> moving_;
  base::OneShotTimer hold_;
  base::TimeDelta length_;
  Kind kind_ = Kind::kSwitch;
  bool playing_ = false;
  bool seen_page_ = false;
};

class PanelMotion : public views::AnimationDelegateViews,
                    public content::WebContentsObserver {
 public:
  explicit PanelMotion(views::View* window)
      : views::AnimationDelegateViews(window), window_(window) {}

  PanelMotion(const PanelMotion&) = delete;
  PanelMotion& operator=(const PanelMotion&) = delete;

  ~PanelMotion() override = default;

  bool Open(content::WebContents* page) {
    Finish();
    if (!CanMove()) {
      return false;
    }
    page_ = Picture(page);
    waiting_ = true;
    wait_.Start(FROM_HERE, kPanelWaits,
                base::BindOnce(&PanelMotion::Start, base::Unretained(this)));
    return true;
  }

  void Arrive(content::WebContents* panel) {
    panel_ = panel->GetWeakPtr();
    if (!waiting_) {
      return;
    }
    if (panel->CompletedFirstVisuallyNonEmptyPaint()) {
      wait_.Start(FROM_HERE, base::TimeDelta(),
                  base::BindOnce(&PanelMotion::Start, base::Unretained(this)));
    } else {
      Observe(panel);
    }
  }

  bool Leave(content::WebContents* page) {
    Finish();
    if (!CanMove() || !panel_) {
      return false;
    }
    page_ = Picture(page);
    old_panel_ = Picture(panel_.get());
    opens_ = false;
    ShowSkyBehind();
    Play(kPanelCloses);
    return true;
  }

  void DidFirstVisuallyNonEmptyPaint() override { Start(); }

  void AnimationProgressed(const gfx::Animation* animation) override {
    ShowAt(length_ * animation->GetCurrentValue());
  }

  void AnimationEnded(const gfx::Animation* animation) override { Finish(); }

 private:
  bool CanMove() const {
    const views::Widget* widget = window_->GetWidget();
    return views::KiteGlass::IsMotionAllowed() && widget &&
           widget->IsVisible() && !widget->IsMinimized();
  }

  std::unique_ptr<ui::LayerTreeOwner> Picture(content::WebContents* contents) {
    aura::Window* shown = contents ? contents->GetNativeView() : nullptr;
    aura::Window* window = window_->GetWidget()->GetNativeWindow();
    if (!shown || !shown->layer() || !shown->layer()->parent() ||
        !window->Contains(shown) || shown->bounds().IsEmpty()) {
      return nullptr;
    }
    gfx::Rect bounds(shown->bounds().size());
    aura::Window::ConvertRectToTarget(shown, window, &bounds);
    std::unique_ptr<ui::LayerTreeOwner> picture = wm::RecreateLayers(shown);
    if (!picture || !picture->root()) {
      return nullptr;
    }
    window->layer()->Add(picture->root());
    window->layer()->StackAtTop(picture->root());
    picture->root()->SetBounds(bounds);
    return picture;
  }

  void ShowSkyBehind() {
    const ui::ColorProvider* colors = window_->GetColorProvider();
    if (!colors || !page_ || !old_panel_) {
      return;
    }
    ui::Layer* window = page_->root()->parent();
    const gfx::Rect page = page_->root()->bounds();
    const gfx::Rect panel = old_panel_->root()->bounds();
    gfx::Rect space = gfx::UnionRects(page, panel);
    const int left =
        panel.x() < page.x() ? std::max(0, space.x() - kPanelGap) : space.x();
    const int right =
        panel.x() < page.x()
            ? space.right()
            : std::min(window->size().width(), space.right() + kPanelGap);
    space.SetByBounds(
        left, space.y(), right,
        std::min(window->size().height(), space.bottom() + kPanelGap));
    behind_ = ui::Layer::Create(ui::LAYER_SOLID_COLOR);
    behind_->AsSolidColor()->SetColor(
        SkColor4f::FromColor(colors->GetColor(ui::kColorSysHeader)));
    behind_->SetBounds(space);
    window->Add(behind_.get());
    window->StackBelow(behind_.get(), page_->root());
  }

  void Start() {
    if (!waiting_) {
      return;
    }
    waiting_ = false;
    wait_.Stop();
    Observe(nullptr);
    opens_ = true;
    Play(kPanelOpens);
  }

  void Play(base::TimeDelta length) {
    length_ = length;
    motion_ = std::make_unique<gfx::LinearAnimation>(
        length, gfx::LinearAnimation::kDefaultFrameRate, this);
    ShowAt(base::TimeDelta());
    motion_->Start();
  }

  void ShowAt(base::TimeDelta now) {
    const float left =
        1.0f - Standard(opens_ ? Part(now, base::TimeDelta(), kPageFades)
                               : Part(now, kPageWaits, length_ - kPageWaits));
    if (page_) {
      page_->root()->SetOpacity(left);
    }
    if (behind_) {
      behind_->SetOpacity(left);
    }
    const float done = Part(now, base::TimeDelta(), length_);
    if (!opens_) {
      if (old_panel_) {
        SlidePanel(old_panel_->root(), 1.0f - Standard(done));
      }
      return;
    }
    if (ui::Layer* panel = LayerOf(panel_.get())) {
      SlidePanel(panel, Emphasized(done));
    }
  }

  void Finish() {
    waiting_ = false;
    wait_.Stop();
    motion_.reset();
    Observe(nullptr);
    ShowFully(panel_.get());
    page_.reset();
    old_panel_.reset();
    behind_.reset();
  }

  const raw_ptr<views::View> window_;
  std::unique_ptr<ui::LayerTreeOwner> page_;
  std::unique_ptr<ui::LayerTreeOwner> old_panel_;
  std::unique_ptr<ui::Layer> behind_;
  std::unique_ptr<gfx::LinearAnimation> motion_;
  base::WeakPtr<content::WebContents> panel_;
  base::OneShotTimer wait_;
  base::TimeDelta length_;
  bool waiting_ = false;
  bool opens_ = false;
};

#endif

}  // namespace kite

#if defined(USE_AURA)

DEFINE_UI_CLASS_PROPERTY_TYPE(kite::PageMotion*)
DEFINE_UI_CLASS_PROPERTY_TYPE(kite::PanelMotion*)

namespace kite {

DEFINE_OWNED_UI_CLASS_PROPERTY_KEY(PageMotion, kPageMotionKey)
DEFINE_OWNED_UI_CLASS_PROPERTY_KEY(PanelMotion, kPanelMotionKey)

namespace {

PageMotion* MotionOf(views::WebView* view) {
  if (PageMotion* motion = view->GetProperty(kPageMotionKey)) {
    return motion;
  }
  return view->SetProperty(kPageMotionKey, std::make_unique<PageMotion>(view));
}

PanelMotion* PanelMotionOf(views::Widget* widget) {
  views::View* window = widget ? widget->GetContentsView() : nullptr;
  if (!window) {
    return nullptr;
  }
  if (PanelMotion* motion = window->GetProperty(kPanelMotionKey)) {
    return motion;
  }
  return window->SetProperty(kPanelMotionKey,
                             std::make_unique<PanelMotion>(window));
}

PanelMotion* PanelMotionAround(content::WebContents* page) {
  return page ? PanelMotionOf(views::Widget::GetTopLevelWidgetForNativeView(
                    page->GetNativeView()))
              : nullptr;
}

}  // namespace

void LeavePage(views::WebView* view) {
  MotionOf(view)->Leave();
}

void ArrivePage(views::WebView* view) {
  MotionOf(view)->Arrive();
}

bool PanelOpensOver(content::WebContents* page) {
  PanelMotion* motion = PanelMotionAround(page);
  return motion && motion->Open(page);
}

void PanelArrives(views::WebView* panel) {
  if (PanelMotion* motion = PanelMotionOf(panel->GetWidget())) {
    motion->Arrive(panel->GetWebContents());
  }
}

bool PanelLeavesFrom(content::WebContents* page) {
  PanelMotion* motion = PanelMotionAround(page);
  return motion && motion->Leave(page);
}

}  // namespace kite

#else

namespace kite {

void LeavePage(views::WebView* view) {}

void ArrivePage(views::WebView* view) {
#if BUILDFLAG(IS_MAC)
  content::WebContents* page = view->web_contents();
  if (page && views::KiteGlass::IsMotionAllowed() && view->GetWidget() &&
      view->GetWidget()->IsVisible()) {
    ZoomIntoView(page->GetNativeView());
  }
#endif
}

bool PanelOpensOver(content::WebContents* page) {
  return false;
}

void PanelArrives(views::WebView* panel) {}

bool PanelLeavesFrom(content::WebContents* page) {
  return false;
}

}  // namespace kite

#endif
