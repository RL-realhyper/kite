#ifndef CHROME_BROWSER_KITE_TAB_ZOOM_H_
#define CHROME_BROWSER_KITE_TAB_ZOOM_H_

#include "base/feature_list.h"
#include "base/time/time.h"
#include "chrome/browser/browser_features.h"
#include "content/public/browser/web_contents.h"
#include "ui/gfx/animation/animation.h"

#if defined(USE_AURA)
#include "ui/aura/window.h"
#include "ui/compositor/layer.h"
#include "ui/compositor/layer_animator.h"
#include "ui/compositor/scoped_layer_animation_settings.h"
#include "ui/gfx/animation/tween.h"
#include "ui/gfx/geometry/rect.h"
#include "ui/gfx/geometry/transform.h"
#include "ui/gfx/geometry/transform_util.h"
#endif

namespace kite {

inline void ZoomIntoTab(content::WebContents* contents) {
#if defined(USE_AURA)
  if (!base::FeatureList::IsEnabled(features::kKiteTabZoom) ||
      gfx::Animation::PrefersReducedMotion() ||
      !gfx::Animation::ShouldRenderRichAnimation()) {
    return;
  }
  aura::Window* window = contents->GetNativeView();
  if (!window || !window->layer() || window->bounds().IsEmpty()) {
    return;
  }
  ui::Layer* layer = window->layer();
  layer->GetAnimator()->StopAnimating();
  const gfx::Rect area(window->bounds().size());
  layer->SetTransform(gfx::GetScaleTransform(area.CenterPoint(), 0.94f));
  layer->SetOpacity(0.0f);
  ui::ScopedLayerAnimationSettings settings(layer->GetAnimator());
  settings.SetTransitionDuration(base::Milliseconds(240));
  settings.SetTweenType(gfx::Tween::ACCEL_0_40_DECEL_100);
  layer->SetTransform(gfx::Transform());
  layer->SetOpacity(1.0f);
#endif
}

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_TAB_ZOOM_H_
