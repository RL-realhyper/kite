#ifndef THIRD_PARTY_BLINK_RENDERER_PLATFORM_KITE_KITE_FARBLING_H_
#define THIRD_PARTY_BLINK_RENDERER_PLATFORM_KITE_KITE_FARBLING_H_

#include <cstdint>

#include "base/containers/span.h"
#include "base/memory/scoped_refptr.h"
#include "third_party/blink/renderer/platform/platform_export.h"
#include "third_party/blink/renderer/platform/wtf/allocator/allocator.h"

class SkPixmap;

namespace blink {

class SecurityOrigin;
class StaticBitmapImage;

class PLATFORM_EXPORT KiteFarbling {
  STATIC_ONLY(KiteFarbling);

 public:
  static bool IsOn();
  static uint64_t SeedFor(const SecurityOrigin* top_site);
  static unsigned Processors(unsigned actual);
  static void ChangePixels(uint64_t seed, const SkPixmap& pixels);
  static void ChangeSamples(uint64_t seed, base::span<float> samples);
  static scoped_refptr<StaticBitmapImage> ChangedCopy(
      uint64_t seed,
      scoped_refptr<StaticBitmapImage> image);
};

}  // namespace blink

#endif  // THIRD_PARTY_BLINK_RENDERER_PLATFORM_KITE_KITE_FARBLING_H_
