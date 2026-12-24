#ifndef UI_VIEWS_KITE_TAB_MOTION_H_
#define UI_VIEWS_KITE_TAB_MOTION_H_

#include "base/functional/callback.h"
#include "base/time/time.h"
#include "ui/gfx/animation/tween.h"
#include "ui/views/views_export.h"

namespace views {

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

}  // namespace views

#endif  // UI_VIEWS_KITE_TAB_MOTION_H_
