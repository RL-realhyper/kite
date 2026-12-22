import hashlib
import time
import urllib.request

import kite_features as features

FONT_URL = (
    "https://raw.githubusercontent.com/google/fonts/"
    "8b11abe44fd77de37dc0b451d782c2b21335d684/ofl/plusjakartasans/PlusJakartaSans%5Bwght%5D.ttf"
)
FONT_SHA256 = "89b3fb38aa0d275d7a731d0d817a4f1622b316b4d7fbdedcf02ee9099ff68bc8"
SERIF_URL = (
    "https://raw.githubusercontent.com/google/fonts/"
    "8b11abe44fd77de37dc0b451d782c2b21335d684/ofl/instrumentserif/InstrumentSerif-Regular.ttf"
)
SERIF_SHA256 = "498efd461f6ddfcb7a111bf9a565709d2085d48201d501ead960d93e84ffbb88"
FONT_DATA = "skia/ext/kite_font_data.h"
TRIES = 5

DECLARED = "// Returns a font using DefaultTypeface()\n"
DECLARE = """inline constexpr char kKiteFontName[] = "Kite Sans";
inline constexpr char kKiteSerifName[] = "Kite Serif";
SK_API base::span<const uint8_t> KiteFontData();
SK_API sk_sp<SkTypeface> KiteTypeface(int weight);
SK_API sk_sp<SkTypeface> KiteSerifTypeface();

"""
DEFINED = "SkFont DefaultFont() {\n"
DEFINE = """base::span<const uint8_t> KiteFontData() {
  return kKiteFontData;
}

sk_sp<SkTypeface> KiteTypeface(int weight) {
#if defined(SK_TYPEFACE_FACTORY_FONTATIONS)
  constexpr int kLightest = 200;
  constexpr int kBoldest = 800;
  constexpr int kStep = 100;
  constexpr size_t kWeights = (kBoldest - kLightest) / kStep + 1;
  static const base::NoDestructor<std::array<sk_sp<SkTypeface>, kWeights>>
      faces([] {
        std::array<sk_sp<SkTypeface>, kWeights> made;
        int next = kLightest;
        for (sk_sp<SkTypeface>& face : made) {
          const SkFontArguments::VariationPosition::Coordinate coordinate = {
              SkSetFourByteTag('w', 'g', 'h', 't'), static_cast<float>(next)};
          SkFontArguments arguments;
          arguments.setVariationDesignPosition({&coordinate, 1});
          const base::span<const uint8_t> data = KiteFontData();
          face = SkTypeface_Make_Fontations(
              SkMemoryStream::MakeDirect(data.data(), data.size()), arguments);
          next += kStep;
        }
        return made;
      }());
  const int nearest = std::clamp(weight, kLightest, kBoldest) - kLightest;
  return (*faces)[(nearest + kStep / 2) / kStep];
#else
  return nullptr;
#endif
}

sk_sp<SkTypeface> KiteSerifTypeface() {
#if defined(SK_TYPEFACE_FACTORY_FONTATIONS)
  static const base::NoDestructor<sk_sp<SkTypeface>> face(
      SkTypeface_Make_Fontations(
          SkMemoryStream::MakeDirect(kKiteSerifData, sizeof(kKiteSerifData)),
          SkFontArguments()));
  return *face;
#else
  return nullptr;
#endif
}

"""

SKIA_FACE = """  sk_sp<SkTypeface> typeface;
  {
    TRACE_EVENT1(TRACE_DISABLED_BY_DEFAULT("fonts"),
"""
SKIA_KITE_FACE = """  if (*family == skia::kKiteSerifName) {
    if (sk_sp<SkTypeface> serif = skia::KiteSerifTypeface()) {
      *out_success = true;
      return serif;
    }
  }
  if (*family == skia::kKiteFontName) {
    if (sk_sp<SkTypeface> kite = skia::KiteTypeface(font_weight)) {
      *out_success = true;
      return kite;
    }
  }
"""
SKIA_DEFAULT = """  bool success = false;
  sk_sp<SkTypeface> typeface =
      CreateSkTypeface(style & Font::ITALIC, weight, &family, &success);
"""
SKIA_USE_KITE = """#if BUILDFLAG(IS_WIN) || BUILDFLAG(IS_LINUX)
  if (skia::KiteTypeface(static_cast<int>(weight))) {
    family = skia::kKiteFontName;
  }
#endif

"""
RUN_FACE = "  return skia::MakeTypefaceFromName(font.GetFontName().c_str(), skia_style);\n"
RUN_KITE_FACE = """  if (font.GetFontName() == skia::kKiteSerifName) {
    if (sk_sp<SkTypeface> serif = skia::KiteSerifTypeface()) {
      return serif;
    }
  }
  if (font.GetFontName() == skia::kKiteFontName) {
    if (sk_sp<SkTypeface> kite = skia::KiteTypeface(skia_style.weight())) {
      return kite;
    }
  }
"""

MAC_SYSTEM = "// Returns an autoreleased font of a specified system font type.\n"
MAC_FONT = """NSFont* KiteFont(CGFloat size, Weight weight) {
  static const base::NoDestructor<
      base::apple::ScopedCFTypeRef<CTFontDescriptorRef>>
      described([] {
        const base::span<const uint8_t> bytes = skia::KiteFontData();
        base::apple::ScopedCFTypeRef<CFDataRef> data(
            CFDataCreateWithBytesNoCopy(
                kCFAllocatorDefault, bytes.data(),
                base::checked_cast<CFIndex>(bytes.size()), kCFAllocatorNull));
        return base::apple::ScopedCFTypeRef<CTFontDescriptorRef>(
            CTFontManagerCreateFontDescriptorFromData(data.get()));
      }());
  if (!*described) {
    return nil;
  }
  const int wanted =
      weight == Weight::INVALID ? 400 : std::clamp(static_cast<int>(weight), 200, 800);
  NSFontDescriptor* varied =
      [(__bridge NSFontDescriptor*)described->get()
          fontDescriptorByAddingAttributes:@{
            NSFontVariationAttribute : @{@(0x77676874) : @(wanted)}
          }];
  return [NSFont fontWithDescriptor:varied size:size];
}

"""
MAC_GENERAL = "      font = [NSFont systemFontOfSize:font_size];\n"
MAC_GENERAL_KITE = """      font = KiteFont(font_size, Weight::NORMAL);
      if (!font) {
        font = [NSFont systemFontOfSize:font_size];
      }
"""
MAC_DERIVE = """  if (system_font_type_ == SystemFontType::kGeneral) {
"""
MAC_DERIVE_KITE = """    if (NSFont* kite = KiteFont(font_spec_.size + size_delta, weight)) {
      return Font(new PlatformFontMac(
          base::apple::NSToCFPtrCast(kite), SystemFontType::kGeneral,
          {font_spec_.name, font_spec_.size + size_delta, style, weight}));
    }
"""
MAC_IS_SYSTEM = "  if (CTFontDescriptorIsSystemUIFont(descriptor.get())) {\n"
MAC_IS_KITE = """  if (CTFontDescriptorIsSystemUIFont(descriptor.get()) ||
      [base::apple::CFToNSPtrCast(font).familyName
          isEqualToString:KiteFont(NSFont.systemFontSize, Weight::NORMAL)
                              .familyName]) {
"""


def fetch_font(address, expected):
    for attempt in range(TRIES):
        try:
            with urllib.request.urlopen(address, timeout=60) as answer:
                data = answer.read()
            break
        except OSError as error:
            if attempt == TRIES - 1:
                raise features.FeatureError(f"could not get the window's font: {error}") from error
            time.sleep(5 * (attempt + 1))
    if hashlib.sha256(data).hexdigest() != expected:
        raise features.FeatureError("the window's font is not the expected file")
    return data


def array_of(name, data):
    rows = (",".join(map(str, data[start : start + 24])) for start in range(0, len(data), 24))
    return f"inline constexpr uint8_t {name}[] = {{\n" + ",\n".join(rows) + "};\n"


def write_font(src):
    sans = array_of("kKiteFontData", fetch_font(FONT_URL, FONT_SHA256))
    serif = array_of("kKiteSerifData", fetch_font(SERIF_URL, SERIF_SHA256))
    features.write(
        src / FONT_DATA,
        "#ifndef SKIA_EXT_KITE_FONT_DATA_H_\n#define SKIA_EXT_KITE_FONT_DATA_H_\n\n#include <stdint.h>\n\n"
        + sans + "\n" + serif + "\n#endif  // SKIA_EXT_KITE_FONT_DATA_H_\n",
    )


def add_typeface(src):
    header = src / "skia/ext/font_utils.h"
    features.replace_once(
        header,
        '#include "third_party/skia/include/core/SkFontStyle.h"\n',
        '#include <stdint.h>\n\n#include "base/containers/span.h"\n#include "third_party/skia/include/core/SkFontStyle.h"\n',
    )
    features.replace_once(header, DECLARED, DECLARE + DECLARED)
    code = src / "skia/ext/font_utils.cc"
    features.replace_once(
        code,
        '#include "base/check.h"\n',
        '#include <algorithm>\n#include <array>\n\n#include "base/check.h"\n#include "base/no_destructor.h"\n',
    )
    features.add_include(code, "skia/ext/codec_utils.h", "skia/ext/kite_font_data.h")
    features.add_include(code, "third_party/skia/include/core/SkFont.h", "third_party/skia/include/core/SkFontArguments.h")
    features.add_include(code, "third_party/skia/include/core/SkRefCnt.h", "third_party/skia/include/core/SkStream.h")
    features.replace_once(code, DEFINED, DEFINE + DEFINED)


def use_typeface(src):
    plain = src / "ui/gfx/platform_font_skia.cc"
    features.replace_once(plain, SKIA_FACE, SKIA_KITE_FACE + SKIA_FACE)
    features.replace_once(plain, SKIA_DEFAULT, SKIA_USE_KITE + SKIA_DEFAULT)
    features.replace_once(src / "ui/gfx/render_text_harfbuzz.cc", RUN_FACE, RUN_KITE_FACE + RUN_FACE)
    mac = src / "ui/gfx/platform_font_mac.mm"
    features.add_include(mac, "base/apple/scoped_cftyperef.h", "base/containers/span.h")
    features.add_include(mac, "base/strings/utf_string_conversions.h", "skia/ext/font_utils.h")
    features.replace_once(mac, "#include <cmath>\n", "#include <algorithm>\n#include <cmath>\n")
    features.replace_once(mac, MAC_SYSTEM, MAC_FONT + MAC_SYSTEM)
    features.replace_once(mac, MAC_GENERAL, MAC_GENERAL_KITE)
    features.replace_once(mac, MAC_DERIVE, MAC_DERIVE + MAC_DERIVE_KITE)
    features.replace_once(mac, MAC_IS_SYSTEM, MAC_IS_KITE)


def apply(src):
    write_font(src)
    add_typeface(src)
    use_typeface(src)
