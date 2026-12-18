#ifndef CHROME_BROWSER_KITE_PAGE_FRAME_H_
#define CHROME_BROWSER_KITE_PAGE_FRAME_H_

#include "ui/gfx/geometry/insets.h"
#include "ui/gfx/geometry/rounded_corners_f.h"

namespace kite {

inline constexpr int kPageMargin = 8;
inline constexpr int kToolbarSpaceBelowAddressBar = 6;
inline constexpr int kPageTopMargin =
    kPageMargin - kToolbarSpaceBelowAddressBar;
inline constexpr float kPageCornerRadius = 16.0f;

inline gfx::Insets PageInsets(bool maximized) {
  return maximized ? gfx::Insets()
                   : gfx::Insets::TLBR(kPageTopMargin, kPageMargin, kPageMargin,
                                       kPageMargin);
}

inline gfx::RoundedCornersF PageCorners(bool maximized) {
  return maximized
             ? gfx::RoundedCornersF(kPageCornerRadius, kPageCornerRadius, 0, 0)
             : gfx::RoundedCornersF(kPageCornerRadius);
}

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_PAGE_FRAME_H_
