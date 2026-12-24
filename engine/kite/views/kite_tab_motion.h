#ifndef UI_VIEWS_KITE_TAB_MOTION_H_
#define UI_VIEWS_KITE_TAB_MOTION_H_

#include <memory>

#include "base/functional/callback.h"
#include "base/time/time.h"
#include "third_party/skia/include/core/SkColor.h"
#include "ui/events/event_observer.h"
#include "ui/gfx/animation/tween.h"
#include "ui/gfx/native_ui_types.h"
#include "ui/views/views_export.h"

class SkPath;

namespace gfx {
class Canvas;
}

namespace ui {
class Event;
}

namespace views {

class EventMonitor;
class View;

inline constexpr base::TimeDelta kKiteTabSlides = base::Milliseconds(240);
inline constexpr gfx::Tween::Type kKiteTabCurve =
    gfx::Tween::ACCEL_20_DECEL_100;

using KiteTabLayer = base::RepeatingCallback<void(View*)>;

VIEWS_EXPORT void KiteTabArrives(View* tab,
                                 KiteTabLayer hold,
                                 KiteTabLayer release);
VIEWS_EXPORT void KiteTabLeaves(View* tab,
                                KiteTabLayer hold,
                                KiteTabLayer release);
VIEWS_EXPORT void KiteGroupArrives(View* group);

VIEWS_EXPORT void KiteTabArrives(View* tab);
VIEWS_EXPORT void KiteTabLeaves(View* tab);

VIEWS_EXPORT void PaintKiteTabRim(gfx::Canvas* canvas,
                                  const SkPath& outline,
                                  float scale,
                                  SkColor tab);

class VIEWS_EXPORT KiteMouseWatch : public ui::EventObserver {
 public:
  KiteMouseWatch(gfx::NativeWindow window, base::RepeatingClosure moved);
  KiteMouseWatch(const KiteMouseWatch&) = delete;
  KiteMouseWatch& operator=(const KiteMouseWatch&) = delete;
  ~KiteMouseWatch() override;

 private:
  void OnEvent(const ui::Event& event) override;

  const base::RepeatingClosure moved_;
  const std::unique_ptr<EventMonitor> monitor_;
};

}  // namespace views

#endif  // UI_VIEWS_KITE_TAB_MOTION_H_
