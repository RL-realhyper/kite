import re
import shutil
import sys
from pathlib import Path

PALETTE_FILE = "ui/android/java/res/values/color_palette.xml"
ADDRESS_BAR_FILE = "chrome/browser/ui/android/toolbar/java/src/org/chromium/chrome/browser/toolbar/settings/AddressBarPreference.java"
TOP_DEFAULT = """    private static final @ToolbarPositionAndSource int DEFAULT_POSITION_AND_SOURCE =
            ToolbarPositionAndSource.TOP_SETTINGS;"""
BOTTOM_DEFAULT = """    private static final @ToolbarPositionAndSource int DEFAULT_POSITION_AND_SOURCE =
            ToolbarPositionAndSource.BOTTOM_SETTINGS;"""

SEEDS = {
    "primary": ("#2F6BFF", 1.0),
    "secondary": ("#6FB1FF", 0.45),
    "tertiary": ("#F3A6C8", 0.8),
    "neutral": ("#2F6BFF", 0.06),
    "neutral_variant": ("#2F6BFF", 0.12),
}
ENTRY = re.compile(r'(<color name="baseline_(primary|secondary|tertiary|neutral_variant|neutral)_(\d+)(?:_alpha_(\d+))?"[^>]*>)#([0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})(</color>)')


CHROME_JAVA = "chrome/android/java/src/org/chromium/chrome/browser"
FLAGS_JAVA = "chrome/browser/flags/android/java/src/org/chromium/chrome/browser/flags/ChromeFeatureList.java"
FEED_JAVA = "chrome/android/feed/core/java/src/org/chromium/chrome/browser/feed/FeedSurfaceCoordinator.java"
HOME_LAYOUT = "chrome/android/java/res/layout/new_tab_page_layout.xml"

KITE_RESOURCES = [
    "drawable/kite_flying.xml",
    "font/kite_display.ttf",
    "values-night/kite_colors.xml",
    "values/kite_colors.xml",
]

LOGO_STUB = """    <ViewStub
        android:id="@+id/logo_view_stub"
"""

SEARCH_STUB = """    <ViewStub
        android:id="@+id/search_box_stub"
        android:layout_width="match_parent"
        android:layout_height="wrap_content" />
"""

KITE_HEADER = """    <org.chromium.chrome.browser.ntp.KiteHomeHeader
        android:layout_width="match_parent"
        android:layout_height="wrap_content" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="vertical"
        android:visibility="gone">

"""

FEED_COLOUR = """    private void setBackgroundColor(@ColorInt int backgroundColor) {
        mRecyclerView.setBackgroundColor(backgroundColor);
"""

KITE_FEED_COLOUR = """    private void setBackgroundColor(@ColorInt int backgroundColor) {
        if (backgroundColor == mDefaultBackgroundColor) {
            mRecyclerView.setBackgroundColor(Color.TRANSPARENT);
            if (mNtpBackgroundImageCoordinator != null) {
                mNtpBackgroundImageCoordinator.clearBackground();
            }
            if (mNtpHeader != null) mNtpHeader.setBackgroundColor(Color.TRANSPARENT);
            mRootView.setBackground(new KiteSky(mActivity));
            return;
        }
        mRootView.setBackground(null);
        mRecyclerView.setBackgroundColor(backgroundColor);
"""

JAVA_EDITS = {
    f"{CHROME_JAVA}/ntp/NewTabPage.java": [
        (
            "    public static boolean isInSingleUrlBarMode(boolean isLff) {\n        return !isLff;\n",
            "    public static boolean isInSingleUrlBarMode(boolean isLff) {\n        return false;\n",
        ),
    ],
    f"{CHROME_JAVA}/firstrun/FirstRunFlowSequencer.java": [
        (
            "        if (FirstRunStatus.getFirstRunFlowComplete()) {\n            // Promo pages",
            "        if (!FirstRunStatus.getFirstRunFlowComplete()) {\n"
            "            FirstRunStatus.setFirstRunFlowComplete(true);\n        }\n"
            "        if (FirstRunStatus.getFirstRunFlowComplete()) {\n            // Promo pages",
        ),
    ],
    FLAGS_JAVA: [
        (
            "                    ANDROID_VERTICAL_TABS,\n                    /* defaultValue= */ false,\n",
            "                    ANDROID_VERTICAL_TABS,\n                    /* defaultValue= */ true,\n",
        ),
        (
            '                    ANDROID_VERTICAL_TABS, "enable_by_default", /* defaultValue= */ false);\n',
            '                    ANDROID_VERTICAL_TABS, "enable_by_default", /* defaultValue= */ true);\n',
        ),
    ],
    "chrome/browser/flags/android/chrome_feature_list.cc": [
        (
            "BASE_FEATURE(kAndroidVerticalTabs, base::FEATURE_DISABLED_BY_DEFAULT);\n",
            "BASE_FEATURE(kAndroidVerticalTabs, base::FEATURE_ENABLED_BY_DEFAULT);\n",
        ),
    ],
    FEED_JAVA: [
        (FEED_COLOUR, KITE_FEED_COLOUR),
        (
            "                    mHeaderView.setBackgroundColor(mDefaultBackgroundColor);\n",
            "                    mHeaderView.setBackgroundColor(Color.TRANSPARENT);\n",
        ),
        (
            "import org.chromium.chrome.browser.ntp_customization.NtpCustomizationUtils.NtpBackgroundType;\n",
            "import org.chromium.chrome.browser.ntp.KiteSky;\n"
            "import org.chromium.chrome.browser.ntp_customization.NtpCustomizationUtils.NtpBackgroundType;\n",
        ),
    ],
    HOME_LAYOUT: [
        (LOGO_STUB, KITE_HEADER + LOGO_STUB),
        (SEARCH_STUB, SEARCH_STUB + "    </LinearLayout>\n"),
    ],
    "chrome/android/chrome_java_sources.gni": [
        (
            '  "java/src/org/chromium/chrome/browser/ntp/NativePageRootFrameLayout.java",\n',
            '  "java/src/org/chromium/chrome/browser/ntp/KiteHomeHeader.java",\n'
            '  "java/src/org/chromium/chrome/browser/ntp/KiteSky.java",\n'
            '  "java/src/org/chromium/chrome/browser/ntp/KiteWelcome.java",\n'
            '  "java/src/org/chromium/chrome/browser/ntp/NativePageRootFrameLayout.java",\n',
        ),
    ],
    "chrome/android/chrome_java_resources.gni": [
        (
            '  "java/res/font/reader_mode_lexend.xml",\n',
            '  "java/res/font/reader_mode_lexend.xml",\n'
            + "".join(f'  "java/res/{name}",\n' for name in KITE_RESOURCES),
        ),
    ],
}


class AndroidKiteError(Exception):
    pass


def read(path):
    with open(path, encoding="utf-8", newline="") as handle:
        return handle.read()


def write(path, text):
    with open(path, "w", encoding="utf-8", newline="") as handle:
        handle.write(text)


def to_linear(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def from_linear(c):
    c = 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055
    return round(max(0.0, min(1.0, c)) * 255)


def oklab_of(hex_color):
    r, g, b = (to_linear(int(hex_color[i:i + 2], 16)) for i in (1, 3, 5))
    l = (0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) ** (1 / 3)
    m = (0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) ** (1 / 3)
    s = (0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b) ** (1 / 3)
    return (0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
            1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
            0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s)


def linear_of_oklab(lightness, a, b):
    l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3
    m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3
    s = (lightness - 0.0894841775 * a - 1.2914855480 * b) ** 3
    return (4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)


def lstar(rgb):
    y = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
    return 116 * y ** (1 / 3) - 16 if y > 0.008856 else 903.3 * y


def in_gamut(rgb):
    return all(-0.0005 <= c <= 1.0005 for c in rgb)


def tone(seed, strength, level):
    _, a, b = oklab_of(seed)
    if level <= 0:
        return "#000000"
    if level >= 100:
        return "#FFFFFF"
    scale = strength
    while True:
        low, high = 0.0, 1.0
        for _ in range(40):
            mid = (low + high) / 2
            if lstar(linear_of_oklab(mid, a * scale, b * scale)) < level:
                low = mid
            else:
                high = mid
        rgb = linear_of_oklab(high, a * scale, b * scale)
        if in_gamut(rgb) or scale <= 0:
            return "#%02X%02X%02X" % tuple(from_linear(c) for c in rgb)
        scale = max(0.0, scale - 0.02)


def recolour(text):
    count = 0

    def replace(match):
        nonlocal count
        head, group, level, alpha, _, tail = match.groups()
        seed, strength = SEEDS[group]
        colour = tone(seed, strength, int(level))[1:]
        count += 1
        if alpha is not None:
            return f"{head}#{round(int(alpha) * 2.55):02X}{colour}{tail}"
        return f"{head}#{colour}{tail}"

    return ENTRY.sub(replace, text), count


def replace_once(path, old, new):
    text = read(path)
    if new in text:
        return
    if text.count(old) != 1:
        raise AndroidKiteError(f"expected text not found exactly once in {path}: {old.strip()[:80]}")
    write(path, text.replace(old, new, 1))


def redesign(src, kite):
    own = kite / "engine/kite/android"
    for name in ("KiteHomeHeader.java", "KiteSky.java", "KiteWelcome.java"):
        shutil.copyfile(own / "java" / name, src / CHROME_JAVA / "ntp" / name)
    for name in KITE_RESOURCES:
        target = src / "chrome/android/java/res" / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(own / "res" / name, target)
    for name, edits in JAVA_EDITS.items():
        for old, new in edits:
            replace_once(src / name, old, new)


def apply(src, kite):
    palette = src / PALETTE_FILE
    text = read(palette)
    if "<!-- kite -->" not in text:
        text, count = recolour(text)
        if count < 30:
            raise AndroidKiteError(f"{PALETTE_FILE} changed; only {count} baseline colours found")
        text = text.replace("<resources", "<!-- kite -->\n<resources", 1)
        write(palette, text)
    address = src / ADDRESS_BAR_FILE
    java = read(address)
    if BOTTOM_DEFAULT not in java:
        if java.count(TOP_DEFAULT) != 1:
            raise AndroidKiteError("AddressBarPreference.java changed; review the bottom address bar default")
        write(address, java.replace(TOP_DEFAULT, BOTTOM_DEFAULT, 1))
    redesign(src, kite)


def main():
    if len(sys.argv) != 3:
        print("usage: android_kite.py <chromium src> <kite checkout>", file=sys.stderr)
        return 2
    try:
        apply(Path(sys.argv[1]), Path(sys.argv[2]))
    except AndroidKiteError as error:
        print(f"::error title=Kite Android look::{error}")
        return 1
    print("Kite colours, home page, bottom address bar and tablet sidebar set for Android")
    return 0


if __name__ == "__main__":
    sys.exit(main())
