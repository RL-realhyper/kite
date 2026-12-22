#import <Cocoa/Cocoa.h>
#import <QuartzCore/QuartzCore.h>

#include "chrome/browser/kite/page_motion.h"

namespace kite {

void ZoomIntoView(gfx::NativeView view) {
  NSView* page = view.GetNativeNSView();
  CALayer* layer = page.layer;
  if (!layer) {
    return;
  }
  constexpr CGFloat kSmallest = 0.92;
  const NSRect bounds = page.bounds;
  const CATransform3D away = CATransform3DConcat(
      CATransform3DMakeScale(kSmallest, kSmallest, 1),
      CATransform3DMakeTranslation(NSWidth(bounds) * (1 - kSmallest) * 0.5,
                                   NSHeight(bounds) * (1 - kSmallest) * 0.5,
                                   0));
  CABasicAnimation* grow = [CABasicAnimation animationWithKeyPath:@"transform"];
  grow.fromValue = [NSValue valueWithCATransform3D:away];
  grow.toValue = [NSValue valueWithCATransform3D:CATransform3DIdentity];
  CABasicAnimation* clear = [CABasicAnimation animationWithKeyPath:@"opacity"];
  clear.fromValue = @0.0;
  clear.toValue = @1.0;
  CAAnimationGroup* arrive = [CAAnimationGroup animation];
  arrive.animations = @[ grow, clear ];
  arrive.duration = 0.34;
  arrive.timingFunction =
      [CAMediaTimingFunction functionWithControlPoints:0.05f:0.7f:0.1f:1.0f];
  [layer addAnimation:arrive forKey:@"kiteArrive"];
}

}  // namespace kite
