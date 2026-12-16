#include "third_party/blink/renderer/platform/kite/kite_farbling.h"

#include <algorithm>
#include <string>
#include <vector>

#include "base/command_line.h"
#include "base/compiler_specific.h"
#include "base/hash/hash.h"
#include "base/hash/sha1.h"
#include "base/no_destructor.h"
#include "base/numerics/byte_conversions.h"
#include "base/strings/strcat.h"
#include "base/strings/string_split.h"
#include "third_party/blink/renderer/platform/graphics/paint/paint_image.h"
#include "third_party/blink/renderer/platform/graphics/static_bitmap_image.h"
#include "third_party/blink/renderer/platform/graphics/unaccelerated_static_bitmap_image.h"
#include "third_party/blink/renderer/platform/weborigin/security_origin.h"
#include "third_party/blink/renderer/platform/wtf/text/wtf_string.h"
#include "third_party/skia/include/core/SkBitmap.h"
#include "third_party/skia/include/core/SkImage.h"
#include "third_party/skia/include/core/SkPixmap.h"

namespace blink {

namespace {

constexpr char kKeySwitch[] = "kite-farbling";
constexpr char kSkipSwitch[] = "kite-farbling-skip";
constexpr uint64_t kSmallestArea = 256;
constexpr uint64_t kPixelsPerChange = 512;
constexpr uint64_t kFewestChanges = 8;
constexpr uint64_t kMostChanges = 2048;
constexpr int kBytesPerPixel = 4;
constexpr float kSampleStep = 1e-7f;

struct Settings {
  Settings() {
    const base::CommandLine& command_line =
        *base::CommandLine::ForCurrentProcess();
    key = command_line.GetSwitchValueASCII(kKeySwitch);
    skipped = base::SplitString(command_line.GetSwitchValueASCII(kSkipSwitch),
                                ",", base::TRIM_WHITESPACE,
                                base::SPLIT_WANT_NONEMPTY);
  }

  std::string key;
  std::vector<std::string> skipped;
};

const Settings& GetSettings() {
  static const base::NoDestructor<Settings> settings;
  return *settings;
}

uint64_t Mix(uint64_t value) {
  value += 0x9E3779B97F4A7C15ull;
  value = (value ^ (value >> 30)) * 0xBF58476D1CE4E5B9ull;
  value = (value ^ (value >> 27)) * 0x94D049BB133111EBull;
  return value ^ (value >> 31);
}

bool IsSkipped(const std::string& host) {
  return std::ranges::any_of(
      GetSettings().skipped, [&host](const std::string& site) {
        return host == site || host.ends_with(base::StrCat({".", site}));
      });
}

}  // namespace

bool KiteFarbling::IsOn() {
  return !GetSettings().key.empty();
}

uint64_t KiteFarbling::SeedFor(const SecurityOrigin* top_site) {
  if (!IsOn() || !top_site || top_site->IsOpaque() ||
      (top_site->Protocol() != "https" && top_site->Protocol() != "http")) {
    return 0;
  }
  const std::string host = top_site->Host().Utf8();
  if (IsSkipped(host)) {
    return 0;
  }
  const String domain = top_site->RegistrableDomain();
  const base::SHA1Digest digest = base::SHA1Hash(base::as_byte_span(
      base::StrCat({GetSettings().key, domain.empty() ? host : domain.Utf8()})));
  return base::U64FromLittleEndian(base::span(digest).first<8u>()) | 1;
}

unsigned KiteFarbling::Processors(unsigned actual) {
  if (!IsOn()) {
    return actual;
  }
  return actual >= 8 ? 8 : actual >= 4 ? 4 : 2;
}

void KiteFarbling::ChangePixels(uint64_t seed, const SkPixmap& pixels) {
  const SkColorType type = pixels.colorType();
  if (!seed || !pixels.addr() ||
      (type != kRGBA_8888_SkColorType && type != kBGRA_8888_SkColorType)) {
    return;
  }
  const uint64_t width = pixels.width();
  const uint64_t height = pixels.height();
  const uint64_t area = width * height;
  if (area < kSmallestArea) {
    return;
  }
  const size_t row_bytes = width * kBytesPerPixel;
  auto row_at = [&pixels, row_bytes](int y) {
    return UNSAFE_TODO(base::span(
        static_cast<uint8_t*>(pixels.writable_addr(0, y)), row_bytes));
  };
  uint64_t state = seed;
  for (uint64_t y = 0; y < height; ++y) {
    state = Mix(state ^ base::FastHash(row_at(static_cast<int>(y))));
  }
  const bool premultiplied = pixels.alphaType() == kPremul_SkAlphaType;
  const uint64_t changes =
      std::clamp(area / kPixelsPerChange, kFewestChanges, kMostChanges);
  for (uint64_t i = 0; i < changes; ++i) {
    state = Mix(state);
    const uint64_t index = state % area;
    base::span<uint8_t> pixel =
        row_at(static_cast<int>(index / width))
            .subspan((index % width) * kBytesPerPixel, size_t{kBytesPerPixel});
    const uint8_t alpha = pixel[3];
    if (alpha == 0) {
      continue;
    }
    uint8_t& channel = pixel[(state >> 56) % 3];
    const uint8_t changed = static_cast<uint8_t>(channel ^ 1);
    channel = premultiplied && changed > alpha
                  ? static_cast<uint8_t>(channel - 1)
                  : changed;
  }
}

void KiteFarbling::ChangeSamples(uint64_t seed, base::span<float> samples) {
  if (!seed) {
    return;
  }
  const float steps = static_cast<float>(1 + Mix(seed) % 1000);
  const float direction = seed & 2 ? 1.0f : -1.0f;
  const float factor = 1.0f + steps * kSampleStep * direction;
  for (float& sample : samples) {
    sample *= factor;
  }
}

scoped_refptr<StaticBitmapImage> KiteFarbling::ChangedCopy(
    uint64_t seed,
    scoped_refptr<StaticBitmapImage> image) {
  if (!seed || !image) {
    return image;
  }
  scoped_refptr<StaticBitmapImage> raster = image->MakeUnaccelerated();
  if (!raster) {
    return image;
  }
  sk_sp<SkImage> source = raster->PaintImageForCurrentFrame().GetSwSkImage();
  if (!source || (source->colorType() != kRGBA_8888_SkColorType &&
                  source->colorType() != kBGRA_8888_SkColorType)) {
    return image;
  }
  SkBitmap copy;
  if (!copy.tryAllocPixels(source->imageInfo()) ||
      !source->readPixels(copy.pixmap(), 0, 0)) {
    return image;
  }
  ChangePixels(seed, copy.pixmap());
  copy.setImmutable();
  return UnacceleratedStaticBitmapImage::Create(copy.asImage(),
                                                image->Orientation());
}

}  // namespace blink
