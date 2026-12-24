import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from textfiles import read, write

ACCENT = "deep-sky"

LIGHT = {
    "kColorSysHeader": ("mist", "sky", 0.6),
    "kColorSysHeaderInactive": ("mist", "sky", 0.4),
    "kColorSysHeaderContainer": "sky",
    "kColorSysHeaderContainerInactive": ("mist", "sky", 0.7),
    "kColorSysOnHeaderPrimary": "slate-navy",
    "kColorSysOnHeaderPrimaryInactive": ("slate-navy", "mist", 0.2),
    "kColorSysOnHeaderDivider": ("sky", "azure", 0.35),
    "kColorSysOnHeaderDividerInactive": ("sky", "azure", 0.15),
    "kColorSysStateHeaderHover": ("mist", "sky", 0.95),
    "kColorSysStateHeaderHoverInactive": ("mist", "sky", 0.7),
    "kColorSysStateHeaderSelect": ("sky", "azure", 0.15),
    "kColorSysBase": "pearl",
    "kColorSysBaseContainer": ("pearl", "mist", 0.7),
    "kColorSysBaseContainerElevated": "pearl",
    "kColorSysOmniboxContainer": "pearl",
    "kColorSysSurface": "pearl",
    "kColorSysSurfaceContainerLowest": "pearl",
    "kColorSysSurfaceContainerLow": ("pearl", "mist", 0.3),
    "kColorSysSurfaceContainer": ("pearl", "mist", 0.5),
    "kColorSysSurfaceContainerHigh": ("pearl", "mist", 0.75),
    "kColorSysSurfaceContainerHighest": "mist",
    "kColorSysPrimary": "deep-sky-ink",
    "kColorSysOnPrimary": "pearl",
    "kColorSysPrimaryContainer": ("pearl", "sky", 0.7),
    "kColorSysOnPrimaryContainer": "slate-navy",
    "kColorSysOnSurface": "slate-navy",
    "kColorSysOnSurfaceSubtle": ("slate-navy", "pearl", 0.25),
    "kColorSysOnSurfaceSecondary": ("slate-navy", "pearl", 0.2),
    "kColorSysOnSurfacePrimary": "deep-sky-ink",
    "kColorSysTonalContainer": ("pearl", "sky", 0.6),
    "kColorSysOnTonalContainer": "slate-navy",
    "kColorSysDivider": ("pearl", "sky", 0.55),
    "kColorSysOutline": ("pearl", "slate-navy", 0.45),
    "kColorSysNeutralOutline": ("pearl", "slate-navy", 0.25),
    "kColorSysStateFocusRing": "deep-sky",
}

DARK = {
    "kColorSysHeader": "midnight",
    "kColorSysHeaderInactive": "midnight",
    "kColorSysHeaderContainer": ("midnight", "dusk-indigo", 0.7),
    "kColorSysHeaderContainerInactive": ("midnight", "dusk-indigo", 0.45),
    "kColorSysOnHeaderPrimary": "star-white",
    "kColorSysOnHeaderPrimaryInactive": ("star-white", "midnight", 0.3),
    "kColorSysOnHeaderDivider": ("midnight", "violet-haze", 0.6),
    "kColorSysOnHeaderDividerInactive": ("midnight", "violet-haze", 0.4),
    "kColorSysStateHeaderHover": ("midnight", "dusk-indigo", 0.6),
    "kColorSysStateHeaderHoverInactive": ("midnight", "dusk-indigo", 0.45),
    "kColorSysStateHeaderSelect": ("midnight", "violet-haze", 0.5),
    "kColorSysBase": "dusk-indigo",
    "kColorSysBaseContainer": ("dusk-indigo", "midnight", 0.45),
    "kColorSysBaseContainerElevated": ("dusk-indigo", "violet-haze", 0.25),
    "kColorSysOmniboxContainer": "dusk-indigo",
    "kColorSysSurface": "dusk-indigo",
    "kColorSysSurfaceContainerLowest": "midnight",
    "kColorSysSurfaceContainerLow": ("dusk-indigo", "midnight", 0.4),
    "kColorSysSurfaceContainer": "dusk-indigo",
    "kColorSysSurfaceContainerHigh": ("dusk-indigo", "violet-haze", 0.25),
    "kColorSysSurfaceContainerHighest": ("dusk-indigo", "violet-haze", 0.45),
    "kColorSysPrimary": "azure",
    "kColorSysOnPrimary": "midnight",
    "kColorSysPrimaryContainer": "violet-haze",
    "kColorSysOnPrimaryContainer": "star-white",
    "kColorSysOnSurface": "star-white",
    "kColorSysOnSurfaceSubtle": ("star-white", "dusk-indigo", 0.3),
    "kColorSysOnSurfaceSecondary": ("star-white", "dusk-indigo", 0.2),
    "kColorSysOnSurfacePrimary": "azure",
    "kColorSysTonalContainer": "violet-haze",
    "kColorSysOnTonalContainer": "star-white",
    "kColorSysDivider": ("dusk-indigo", "violet-haze", 0.6),
    "kColorSysOutline": ("dusk-indigo", "star-white", 0.4),
    "kColorSysNeutralOutline": ("dusk-indigo", "star-white", 0.25),
    "kColorSysStateFocusRing": "azure",
}

SURFACES = {
    "light": {
        "ui::kColorMenuBackground": "pearl",
        "ui::kColorMenuSelectionBackground": ("mist", "sky", 0.45),
        "kColorOmniboxResultsBackgroundSelected": ("mist", "sky", 0.45),
        "kColorOmniboxResultsBackgroundHovered": ("mist", "sky", 0.1),
        "ui::kColorMenuSeparator": ("pearl", "sky", 0.55),
        "ui::kColorMenuIcon": ("slate-navy", "pearl", 0.25),
        "kColorBookmarkBarBackground": ("mist", "sky", 0.12),
        "kColorBookmarkBarForeground": "slate-navy",
        "kColorInfoBarBackground": ("pearl", "halo-gold", 0.45),
        "kColorInfoBarForeground": "slate-navy",
        "kColorInfoBarButtonIcon": ("slate-navy", "pearl", 0.2),
        "ui::kColorInfoBarIcon": ("slate-navy", "pearl", 0.1),
        "ui::kColorToastBackgroundProminent": "pearl",
        "ui::kColorToastForeground": "slate-navy",
        "ui::kColorToastButton": "deep-sky-ink",
    },
    "dark": {
        "ui::kColorMenuBackground": ("dusk-indigo", "violet-haze", 0.3),
        "ui::kColorMenuSelectionBackground": ("dusk-indigo", "violet-haze", 0.9),
        "kColorOmniboxResultsBackgroundSelected": ("dusk-indigo", "violet-haze", 0.7),
        "kColorOmniboxResultsBackgroundHovered": ("dusk-indigo", "violet-haze", 0.4),
        "ui::kColorMenuSeparator": ("dusk-indigo", "violet-haze", 0.8),
        "ui::kColorMenuIcon": ("star-white", "dusk-indigo", 0.3),
        "kColorBookmarkBarBackground": ("midnight", "dusk-indigo", 0.55),
        "kColorBookmarkBarForeground": "star-white",
        "kColorInfoBarBackground": ("dusk-indigo", "rose-glow", 0.45),
        "kColorInfoBarForeground": "star-white",
        "kColorInfoBarButtonIcon": ("star-white", "dusk-indigo", 0.15),
        "ui::kColorInfoBarIcon": ("star-white", "dusk-indigo", 0.05),
        "ui::kColorToastBackgroundProminent": "dusk-indigo",
        "ui::kColorToastForeground": "star-white",
        "ui::kColorToastButton": "azure",
    },
}

TOOLBAR = {"light": ("mist", "sky", 0.12), "dark": ("midnight", "dusk-indigo", 0.55)}

SOFT = {
    "light": {
        "kColorLocationBarBackground": ("mist", 0xFF),
        "kColorLocationBarBackgroundHovered": ("mist", 0xFF),
        "kColorLocationBarBorder": ("slate-navy", 0x1F),
        "kColorOmniboxChipBackground": (("mist", "lavender", 0.7), 0xFF),
        "kColorOmniboxChipInkDropHover": ("deep-sky", 0x14),
        "kColorOmniboxChipInkDropRipple": ("deep-sky", 0x24),
        "kColorToolbarButtonBackgroundHighlightedDefault": (("mist", "lavender", 0.7), 0xFF),
        "kColorToolbarInkDropHover": ("pearl", 0xB8),
        "kColorToolbarInkDropRipple": ("deep-sky", 0x24),
        "ui::kColorSysStateHoverBrightBlendProtection": ("deep-sky", 0x14),
        "ui::kColorSysStateHoverDimBlendProtection": ("deep-sky", 0x1F),
        "ui::kColorSysStateHoverOnSubtle": ("deep-sky", 0x17),
        "ui::kColorSysStateRippleNeutralOnSubtle": ("deep-sky", 0x24),
        "ui::kColorSysStateScrim": ("slate-navy", 0x52),
        "kColorTabHoverCardForeground": ("mist", 0xFF),
    },
    "dark": {
        "kColorLocationBarBackground": (("midnight", "dusk-indigo", 0.3), 0xFF),
        "kColorLocationBarBackgroundHovered": (("midnight", "dusk-indigo", 0.3), 0xFF),
        "kColorLocationBarBorder": ("star-white", 0x26),
        "kColorOmniboxChipBackground": (("midnight", "violet-haze", 0.7), 0xFF),
        "kColorOmniboxChipInkDropHover": ("azure", 0x1F),
        "kColorOmniboxChipInkDropRipple": ("azure", 0x33),
        "kColorToolbarButtonBackgroundHighlightedDefault": (("midnight", "violet-haze", 0.7), 0xFF),
        "kColorToolbarInkDropHover": ("azure", 0x24),
        "kColorToolbarInkDropRipple": ("azure", 0x33),
        "ui::kColorSysStateHoverBrightBlendProtection": ("azure", 0x1A),
        "ui::kColorSysStateHoverDimBlendProtection": ("azure", 0x29),
        "ui::kColorSysStateHoverOnSubtle": ("azure", 0x1F),
        "ui::kColorSysStateRippleNeutralOnSubtle": ("azure", 0x33),
        "ui::kColorSysStateScrim": ("midnight", 0x99),
        "kColorTabHoverCardForeground": (("dusk-indigo", "violet-haze", 0.75), 0xFF),
    },
}

OLED_SOFT = SOFT["dark"] | {
    "kColorLocationBarBackground": (("midnight", "dusk-indigo", 0.7), 0xFF),
    "kColorLocationBarBackgroundHovered": (("midnight", "dusk-indigo", 0.7), 0xFF),
    "kColorLocationBarBorder": ("moonlight", 0x33),
}
MOONLIGHT = (0xA9, 0xC8, 0xFF)

OLED_STANDS_IN = {
    "midnight": ("bg", "canvas"),
    "dusk-indigo": ("bg", "surface-strong"),
    "violet-haze": ("accent", "lavender"),
    "star-white": ("text", "primary"),
    "azure": ("accent", "default"),
    "rose-glow": ("accent", "halo"),
}

OLED = DARK | {
    "kColorSysHeader": ("midnight", "azure", 0.07),
    "kColorSysHeaderInactive": ("midnight", "azure", 0.035),
}

TEXT_PAIRS = [
    ("kColorSysOnSurface", "kColorSysBase"),
    ("kColorSysOnSurface", "kColorSysOmniboxContainer"),
    ("kColorSysOnSurfaceSubtle", "kColorSysBase"),
    ("kColorSysOnSurfaceSubtle", "kColorSysSurfaceContainerHighest"),
    ("kColorSysOnSurfaceSecondary", "kColorSysBase"),
    ("kColorSysOnSurfacePrimary", "kColorSysBase"),
    ("kColorSysOnSurface", "kColorSysHeader"),
    ("kColorSysOnSurfaceSubtle", "kColorSysHeader"),
    ("kColorSysOnSurfacePrimary", "kColorSysHeader"),
    ("kColorSysOnHeaderPrimary", "kColorSysHeader"),
    ("kColorSysOnHeaderPrimary", "kColorSysStateHeaderSelect"),
    ("kColorSysOnHeaderPrimaryInactive", "kColorSysHeaderInactive"),
    ("kColorSysOnPrimary", "kColorSysPrimary"),
    ("kColorSysOnPrimaryContainer", "kColorSysPrimaryContainer"),
    ("kColorSysOnTonalContainer", "kColorSysTonalContainer"),
]

INCLUDES = [
    '#include "chrome/browser/ui/color/chrome_color_id.h"\n',
    '#include "third_party/skia/include/core/SkColor.h"\n',
    '#include "ui/color/color_id.h"\n',
    '#include "ui/color/color_mixer.h"\n',
    '#include "ui/color/color_provider.h"\n',
    '#include "ui/color/color_provider_key.h"\n',
    '#include "ui/color/color_recipe.h"\n',
    '#include "ui/color/color_transform.h"\n',
    '#include "ui/color/system_theme.h"\n',
]

MIXER_FILE = "chrome/browser/ui/color/chrome_color_mixers.cc"
MIXER_HEADER = "chrome/browser/ui/color/chrome_color_mixers.h"
MIXERS_DECLARED = "// Adds all chrome/-side color mixers to `provider`.\n"
OLED_SWITCH = """bool g_oled = false;

"""
OLED_SWITCH_DEFINED = """bool UseKiteOledColors(bool oled) {
  return std::exchange(g_oled, oled) != oled;
}

"""
HEADER_INCLUDED = '#include "chrome/browser/ui/color/chrome_color_mixers.h"\n'
INCLUDE_ANCHOR = '#include "ui/color/color_provider_utils.h"\n'
FUNCTION_ANCHOR = "}  // namespace\n\nvoid AddChromeColorMixers("
CALL_ANCHOR = "  AddNativeChromeColorMixer(provider, key);\n"
THEME_FILE = "chrome/browser/themes/theme_service.cc"
PRIVATE_COLOR = """  if (is_isolated) {
    key.user_color = std::nullopt;
"""
PRIVATE_SOURCE = """  if (is_incognito) {
    key.user_color_source = ui::ColorProviderKey::UserColorSource::kGrayscale;
"""


class ColorError(Exception):
    pass


def load_palette(kite):
    tokens = json.loads(read(kite / "tokens/kite.tokens.json"))
    palette = {}
    for mode in ("day", "twilight"):
        for name, token in tokens["color"][mode].items():
            if name.startswith("$"):
                continue
            value = token["$value"].lstrip("#")
            if len(value) != 6:
                raise ColorError(f"color.{mode}.{name} must be an opaque #RRGGBB colour")
            palette[name] = tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))
    return palette


def oled_palette(kite, palette):
    theme = json.loads(read(kite / "tokens/themes/oled.tokens.json"))["theme"]
    changed = dict(palette)
    for name, (group, token) in OLED_STANDS_IN.items():
        value = theme[group][token]["$value"].lstrip("#")
        if len(value) != 6:
            raise ColorError(f"the OLED {group}.{token} must be an opaque #RRGGBB colour")
        changed[name] = tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))
    return changed | {"moonlight": MOONLIGHT}


def resolve(spec, palette):
    if isinstance(spec, str):
        if spec not in palette:
            raise ColorError(f"unknown Kite colour {spec}")
        return palette[spec]
    first, second, amount = spec
    a, b = resolve(first, palette), resolve(second, palette)
    return tuple(round(x + (y - x) * amount) for x, y in zip(a, b))


def luminance(rgb):
    def channel(value):
        value /= 255
        return value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4
    r, g, b = (channel(v) for v in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    high, low = sorted((luminance(a), luminance(b)), reverse=True)
    return (high + 0.05) / (low + 0.05)


def build_scheme(spec, palette):
    scheme = {name: resolve(value, palette) for name, value in spec.items()}
    for text, background in TEXT_PAIRS:
        ratio = contrast(scheme[text], scheme[background])
        if ratio < 4.5:
            raise ColorError(f"{text} on {background} is {ratio:.2f}:1, below WCAG AA")
    return scheme


def cpp_assignments(scheme, indent):
    return "".join(
        f"{indent}mixer[ui::{name}] = {{SkColorSetRGB(0x{r:02X}, 0x{g:02X}, 0x{b:02X})}};\n"
        for name, (r, g, b) in scheme.items()
    )


def toolbar_color(rgb, indent):
    r, g, b = rgb
    return f"{indent}mixer[kColorToolbar] = {{SkColorSetRGB(0x{r:02X}, 0x{g:02X}, 0x{b:02X})}};\n"


def suggestion_pairs(scheme, words):
    rows = ("kColorOmniboxResultsBackgroundSelected", "kColorOmniboxResultsBackgroundHovered")
    texts = ("kColorSysOnSurface", "kColorSysOnSurfaceSubtle", "kColorSysPrimary")
    return [(words[text], scheme[row], 4.5) for row in rows for text in texts]


def surface_colors(mode, palette, words, indent):
    text_color = words["kColorSysOnSurface"]
    scheme = {name: resolve(spec, palette) for name, spec in SURFACES[mode].items()}
    pairs = [
        (text_color, scheme["ui::kColorMenuBackground"], 4.5),
        (text_color, scheme["ui::kColorMenuSelectionBackground"], 4.5),
        (scheme["ui::kColorMenuIcon"], scheme["ui::kColorMenuBackground"], 3),
        (scheme["kColorBookmarkBarForeground"], scheme["kColorBookmarkBarBackground"], 4.5),
        (scheme["kColorInfoBarForeground"], scheme["kColorInfoBarBackground"], 4.5),
        (scheme["kColorInfoBarButtonIcon"], scheme["kColorInfoBarBackground"], 3),
        (scheme["ui::kColorToastForeground"], scheme["ui::kColorToastBackgroundProminent"], 4.5),
        (scheme["ui::kColorToastButton"], scheme["ui::kColorToastBackgroundProminent"], 4.5),
        *suggestion_pairs(scheme, words),
    ]
    for text, background, least in pairs:
        if contrast(text, background) < least:
            raise ColorError(f"a {mode} menu, bookmarks bar, suggestion or message colour is below WCAG AA")
    return "".join(
        f"{indent}mixer[{name}] = {{SkColorSetRGB(0x{r:02X}, 0x{g:02X}, 0x{b:02X})}};\n"
        for name, (r, g, b) in scheme.items()
    )


def soft_colors(spec, palette, words, indent):
    for name in ("kColorLocationBarBackground", "kColorToolbarButtonBackgroundHighlightedDefault", "kColorOmniboxChipBackground"):
        if contrast(words["kColorSysOnSurface"], resolve(spec[name][0], palette)) < 4.5:
            raise ColorError(f"the text on {name} is below WCAG AA")
    lines = []
    for name, (color, alpha) in spec.items():
        r, g, b = resolve(color, palette)
        lines.append(f"{indent}mixer[{name}] = {{\n{indent}    SkColorSetARGB(0x{alpha:02X}, 0x{r:02X}, 0x{g:02X}, 0x{b:02X})}};\n")
    return "".join(lines)


def mixer_function(light, dark, oled, accent, toolbar, surfaces):
    r, g, b = accent
    return (
        OLED_SWITCH
        + "bool UsesKitePalette(const ui::ColorProviderKey& key) {\n"
        "  if (key.custom_theme || key.app_controller ||\n"
        "      key.forced_colors != ui::ColorProviderKey::ForcedColors::kNone ||\n"
        "      key.contrast_mode != ui::ColorProviderKey::ContrastMode::kNormal ||\n"
        "      key.system_theme != ui::SystemTheme::kDefault ||\n"
        "      key.user_color_source ==\n"
        "          ui::ColorProviderKey::UserColorSource::kGrayscale) {\n"
        "    return false;\n"
        "  }\n"
        "  return !key.user_color.has_value() ||\n"
        f"         key.user_color.value() == SkColorSetRGB(0x{r:02X}, 0x{g:02X}, 0x{b:02X});\n"
        "}\n"
        "\n"
        "void AddKiteColorMixer(ui::ColorProvider* provider,\n"
        "                       const ui::ColorProviderKey& key) {\n"
        "  if (!UsesKitePalette(key)) {\n"
        "    return;\n"
        "  }\n"
        "  ui::ColorMixer& mixer = provider->AddMixer();\n"
        "  if (key.color_mode == ui::ColorProviderKey::ColorMode::kDark && g_oled) {\n"
        + toolbar_color(toolbar["oled"], "    ")
        + cpp_assignments(oled, "    ")
        + surfaces["oled"]
        + "    return;\n"
        "  }\n"
        "  if (key.color_mode == ui::ColorProviderKey::ColorMode::kDark) {\n"
        + toolbar_color(toolbar["dark"], "    ")
        + cpp_assignments(dark, "    ")
        + surfaces["dark"]
        + "    return;\n"
        "  }\n"
        + toolbar_color(toolbar["light"], "  ")
        + cpp_assignments(light, "  ")
        + surfaces["light"]
        + "}\n"
        "\n"
    )


def suggestion_edits(kite):
    palette = load_palette(kite)
    black = oled_palette(kite, palette)
    looks = (("light", LIGHT, palette, "  "), ("dark", DARK, palette, "    "), ("dark", OLED, black, "    "))
    edits = []
    for mode, words, colors, indent in looks:
        lines = surface_colors(mode, colors, build_scheme(words, colors), indent).splitlines(keepends=True)
        added = [line for line in lines if "kColorOmniboxResults" in line]
        before = next(line for line in lines if "kColorMenuSelectionBackground" in line)
        edits.append([MIXER_FILE, before, before + "".join(added)])
    return edits


def soft_edits(kite):
    palette = load_palette(kite)
    black = oled_palette(kite, palette)
    looks = (
        ("light", LIGHT, SOFT["light"], palette, "  "),
        ("dark", DARK, SOFT["dark"], palette, "    "),
        ("dark", OLED, OLED_SOFT, black, "    "),
    )
    edits = []
    for mode, words, soft, colors, indent in looks:
        scheme = build_scheme(words, colors)
        last = "".join(surface_colors(mode, colors, scheme, indent).splitlines(keepends=True)[-2:])
        edits.append([MIXER_FILE, last, last + soft_colors(soft, colors, scheme, indent)])
    return edits


def color_private_windows(src):
    path = src / THEME_FILE
    text = read(path)
    changes = (
        (PRIVATE_COLOR, PRIVATE_COLOR.replace("(is_isolated)", "(is_incognito || is_isolated)")),
        (PRIVATE_SOURCE, PRIVATE_SOURCE.replace("kGrayscale", "kBaseline")),
    )
    for theirs, ours in changes:
        if ours in text:
            continue
        if text.count(theirs) != 1:
            raise ColorError(f"{THEME_FILE} changed; private windows would stay grey")
        text = text.replace(theirs, ours, 1)
    write(path, text)


def apply(src, kite):
    color_private_windows(src)
    palette = load_palette(kite)
    toolbar = {mode: resolve(spec, palette) for mode, spec in TOOLBAR.items()}
    light = build_scheme(LIGHT, palette)
    dark = build_scheme(DARK, palette)
    black = oled_palette(kite, palette)
    oled = build_scheme(OLED, black)
    toolbar["oled"] = resolve("midnight", black)
    surfaces = {
        "light": surface_colors("light", palette, light, "  ") + soft_colors(SOFT["light"], palette, light, "  "),
        "dark": surface_colors("dark", palette, dark, "    ") + soft_colors(SOFT["dark"], palette, dark, "    "),
        "oled": surface_colors("dark", black, oled, "    ") + soft_colors(OLED_SOFT, black, oled, "    "),
    }
    path = src / MIXER_FILE
    text = read(path)
    if "AddKiteColorMixer" in text:
        return len(light)
    for anchor in (HEADER_INCLUDED, INCLUDE_ANCHOR, FUNCTION_ANCHOR, CALL_ANCHOR):
        if text.count(anchor) != 1:
            raise ColorError(f"{MIXER_FILE} changed; could not find: {anchor.strip()[:60]}")
    text = text.replace(INCLUDE_ANCHOR, INCLUDE_ANCHOR + "".join(INCLUDES), 1)
    text = text.replace(
        FUNCTION_ANCHOR,
        mixer_function(light, dark, oled, palette[ACCENT], toolbar, surfaces)
        + FUNCTION_ANCHOR.replace("void AddChrome", OLED_SWITCH_DEFINED + "void AddChrome"),
        1,
    )
    text = text.replace(HEADER_INCLUDED, HEADER_INCLUDED + "\n#include <utility>\n", 1)
    text = text.replace(CALL_ANCHOR, CALL_ANCHOR + "  AddKiteColorMixer(provider, key);\n", 1)
    write(path, text)
    header = src / MIXER_HEADER
    text = read(header)
    if text.count(MIXERS_DECLARED) != 1:
        raise ColorError(f"{MIXER_HEADER} changed; could not find where the mixers are declared")
    write(header, text.replace(MIXERS_DECLARED, "bool UseKiteOledColors(bool oled);\n\n" + MIXERS_DECLARED, 1))
    return len(light)


def main():
    if len(sys.argv) != 3:
        print("usage: kite_colors.py <chromium src> <kite checkout>", file=sys.stderr)
        return 2
    try:
        count = apply(Path(sys.argv[1]), Path(sys.argv[2]))
    except ColorError as error:
        print(f"::error title=Kite colours::{error}")
        return 1
    print(f"Kite colours added: {count} for day, twilight and OLED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
