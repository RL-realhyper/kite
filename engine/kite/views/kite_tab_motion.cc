#include "ui/views/kite_tab_motion.h"

#include <algorithm>
#include <memory>
#include <utility>

#include "base/functional/bind.h"
#include "base/memory/raw_ptr.h"
#include "cc/paint/paint_flags.h"
#include "third_party/skia/include/core/SkPath.h"
#include "ui/base/class_property.h"
#include "ui/compositor/layer.h"
#include "ui/events/types/event_type.h"
#include "ui/gfx/animation/linear_animation.h"
#include "ui/gfx/canvas.h"
#include "ui/gfx/color_utils.h"
#include "ui/gfx/geometry/cubic_bezier.h"
#include "ui/gfx/geometry/point_f.h"
#include "ui/gfx/geometry/transform.h"
#include "ui/views/animation/animation_delegate_views.h"
#include "ui/views/event_monitor.h"
#include "ui/views/kite_glass.h"
#include "ui/views/view.h"
#include "ui/views/widget/widget.h"

namespace views {

namespace {

constexpr base::TimeDelta kArrives = base::Milliseconds(400);
constexpr base::TimeDelta kLeaves = kKiteTabSlides;
constexpr SkColor kRim = SkColorSetARGB(0x33, 0xC9, 0xDB, 0xFF);

struct Look {
  float scale_x;
  float scale_y;
  float drop;
  float blur;
};

constexpr Look kNewTab = {0.92f, 0.92f, 6.0f, 6.0f};
constexpr Look kClosedTab = {0.96f, 0.96f, -10.0f, 4.0f};
constexpr Look kNewGroup = {0.4f, 1.0f, 0.0f, 0.0f};

bool CanMove(const View* view) {
  const Widget* widget = view->GetWidget();
  return KiteGlass::IsMotionAllowed() && widget && widget->IsVisible() &&
         !widget->IsMinimized();
}

void HoldLayer(View* view) {
  view->SetPaintToLayer();
  view->layer()->SetFillsBoundsOpaquely(false);
}

void ReleaseLayer(View* view) {
  view->DestroyLayer();
}

}  // namespace

class KiteTabMotion : public AnimationDelegateViews {
 public:
  explicit KiteTabMotion(View* view)
      : AnimationDelegateViews(view), view_(view) {}

  KiteTabMotion(const KiteTabMotion&) = delete;
  KiteTabMotion& operator=(const KiteTabMotion&) = delete;

  ~KiteTabMotion() override = default;

  void Play(const Look& look,
            bool arrives,
            bool from_start,
            KiteTabLayer hold,
            KiteTabLayer release) {
    if (!release_) {
      if (view_->layer()) {
        return;
      }
      hold.Run(view_);
      release_ = std::move(release);
    }
    look_ = look;
    arrives_ = arrives;
    from_start_ = from_start;
    animation_ = std::make_unique<gfx::LinearAnimation>(
        arrives ? kArrives : kLeaves, gfx::LinearAnimation::kDefaultFrameRate,
        this);
    ShowAt(0.0);
    animation_->Start();
  }

  void AnimationProgressed(const gfx::Animation* animation) override {
    ShowAt(animation->GetCurrentValue());
  }

  void AnimationEnded(const gfx::Animation* animation) override {
    if (!arrives_ || !release_) {
      return;
    }
    Show(1.0f);
    std::exchange(release_, KiteTabLayer()).Run(view_);
  }

 private:
  void ShowAt(double time) {
    static const gfx::CubicBezier springs(0.34, 1.3, 0.64, 1.0);
    static const gfx::CubicBezier exits(0.3, 0.0, 1.0, 1.0);
    Show(static_cast<float>(arrives_ ? springs.Solve(time)
                                     : 1.0 - exits.Solve(time)));
  }

  void Show(float shown) {
    ui::Layer* layer = view_->layer();
    if (!layer) {
      return;
    }
    const float gone = 1.0f - shown;
    const gfx::PointF middle(from_start_ ? 0.0f : view_->width() * 0.5f,
                             view_->height() * 0.5f);
    gfx::Transform transform;
    if (gone != 0.0f) {
      transform.Translate(middle.x(), middle.y() + look_.drop * gone);
      transform.Scale(1.0f - (1.0f - look_.scale_x) * gone,
                      1.0f - (1.0f - look_.scale_y) * gone);
      transform.Translate(-middle.x(), -middle.y());
    }
    layer->SetTransform(transform);
    layer->SetOpacity(std::clamp(shown, 0.0f, 1.0f));
    layer->SetLayerBlur(std::max(look_.blur * gone, 0.0f));
  }

  const raw_ptr<View> view_;
  std::unique_ptr<gfx::LinearAnimation> animation_;
  KiteTabLayer release_;
  Look look_ = kNewTab;
  bool arrives_ = true;
  bool from_start_ = false;
};

}  // namespace views

DEFINE_UI_CLASS_PROPERTY_TYPE(views::KiteTabMotion*)

namespace views {

DEFINE_OWNED_UI_CLASS_PROPERTY_KEY(KiteTabMotion, kKiteTabMotionKey)

namespace {

KiteTabMotion* MotionOf(View* view) {
  if (KiteTabMotion* motion = view->GetProperty(kKiteTabMotionKey)) {
    return motion;
  }
  return view->SetProperty(kKiteTabMotionKey,
                           std::make_unique<KiteTabMotion>(view));
}

}  // namespace

void KiteTabArrives(View* tab, KiteTabLayer hold, KiteTabLayer release) {
  if (CanMove(tab)) {
    MotionOf(tab)->Play(kNewTab, true, false, std::move(hold),
                        std::move(release));
  }
}

void KiteTabLeaves(View* tab, KiteTabLayer hold, KiteTabLayer release) {
  if (CanMove(tab)) {
    MotionOf(tab)->Play(kClosedTab, false, false, std::move(hold),
                        std::move(release));
  }
}

void KiteGroupArrives(View* group) {
  if (CanMove(group)) {
    MotionOf(group)->Play(kNewGroup, true, true,
                          base::BindRepeating(&HoldLayer),
                          base::BindRepeating(&ReleaseLayer));
  }
}

void KiteTabArrives(View* tab) {
  KiteTabArrives(tab, base::BindRepeating(&HoldLayer),
                 base::BindRepeating(&ReleaseLayer));
}

void KiteTabLeaves(View* tab) {
  KiteTabLeaves(tab, base::BindRepeating(&HoldLayer),
                base::BindRepeating(&ReleaseLayer));
}

void PaintKiteTabRim(gfx::Canvas* canvas,
                     const SkPath& outline,
                     float scale,
                     SkColor tab) {
  if (!color_utils::IsDark(tab)) {
    return;
  }
  cc::PaintFlags rim;
  rim.setAntiAlias(true);
  rim.setStyle(cc::PaintFlags::kStroke_Style);
  rim.setStrokeWidth(2.0f * scale);
  rim.setColor(kRim);
  canvas->DrawPath(outline, rim);
}

KiteMouseWatch::KiteMouseWatch(gfx::NativeWindow window,
                               base::RepeatingClosure moved)
    : moved_(std::move(moved)),
      monitor_(EventMonitor::CreateWindowMonitor(
          this,
          window,
          {ui::EventType::kMouseMoved, ui::EventType::kMouseEntered,
           ui::EventType::kMouseExited})) {}

KiteMouseWatch::~KiteMouseWatch() = default;

void KiteMouseWatch::OnEvent(const ui::Event& event) {
  moved_.Run();
}

}  // namespace views
