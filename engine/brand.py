import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import strings
import webui
import kite_native
import android_kite
import kite_errors
import kite_features
import textfiles

CHANNELS = {
    "stable": {"product": "Kite", "slug": "kite", "icons": "", "progid": "KiteHTM", "pdfid": "KitePDF", "app_id": "Kite"},
    "beta": {"product": "Kite Beta", "slug": "kite-beta", "icons": "beta", "progid": "KiteBetaHTM", "pdfid": "KiteBetaPDF", "app_id": "KiteBeta"},
    "nightly": {"product": "Kite Nightly", "slug": "kite-nightly", "icons": "nightly", "progid": "KiteNtlyHTM", "pdfid": "KiteNtlyPDF", "app_id": "KiteNightly"},
}

SAME_CODE = {"build": "8154", "patch": "112", "released": "113"}
WINDOWS_IDS = {
    "stable": {
        "active_setup": "{3B0C0E2A-6E4B-4F3E-9C55-2D8B6A1F4C10}",
        "toast": ("0x6C1E2A53", "0x4B7D", "0x4E21", "0xA1, 0x3F, 0x5C, 0x7E, 0x92, 0x0B, 0x44, 0xD8"),
    },
    "beta": {
        "active_setup": "{9E47B1C6-2F0A-4C88-B3D2-71A5E60F9B24}",
        "toast": ("0x2F8B6D14", "0x91C3", "0x4A5E", "0x8D, 0x27, 0xE4, 0x1B, 0x6A, 0xF0, 0x3C, 0x95"),
    },
    "nightly": {
        "active_setup": "{5A13D8F2-C4E6-4B19-A07E-E92C34B17D6F}",
        "toast": ("0x7B4E0C39", "0x5D21", "0x4F86", "0xB6, 0x4A, 0x19, 0xC3, 0x0E, 0x72, 0xD5, 0x8F"),
    },
}


THEMED_ICON = """<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="90dp"
    android:height="90dp"
    android:viewportWidth="90"
    android:viewportHeight="90">
    <group
        android:translateX="27"
        android:translateY="27"
        android:scaleX="0.5625"
        android:scaleY="0.5625">
        <path
            android:pathData="M31.2,5.6 L17,19 L31.2,42.2 Z M32.8,5.6 L47,19 L32.8,42.2 Z"
            android:fillColor="#000000"/>
        <path
            android:pathData="M32,43 C33.2,48 26.8,48.6 28.4,53.2 C29.6,56.6 34,56.6 34,61"
            android:fillColor="#00000000"
            android:strokeColor="#000000"
            android:strokeWidth="1.75"
            android:strokeLineCap="round"/>
        <path
            android:pathData="M26.4,49.2 L29.6,50.8 L26.4,52.4 Z M32.8,49.2 L29.6,50.8 L32.8,52.4 Z M30.6,56.2 L33.8,57.8 L30.6,59.4 Z M37,56.2 L33.8,57.8 L37,59.4 Z"
            android:fillColor="#000000"/>
    </group>
</vector>
"""


class BrandingError(Exception):
    pass


def fail(message):
    print(f"::error title=Kite branding::{message}")
    raise BrandingError(message)


def read(path):
    if not path.is_file():
        fail(f"missing {path}")
    return textfiles.read(path)


def write(path, text):
    textfiles.write(path, text)


def replace_once(path, old, new):
    text = read(path)
    if text.count(old) != 1:
        fail(f"expected text not found exactly once in {path.name}: {old[:80]}")
    write(path, text.replace(old, new))


def copy(source, target):
    if not source.is_file():
        fail(f"missing Kite asset {source}")
    if not target.parent.is_dir():
        fail(f"missing folder {target.parent}")
    shutil.copyfile(source, target)


def set_branding(src, product, bundle_id):
    path = src / "chrome/app/theme/chromium/BRANDING"
    values = {
        "COMPANY_FULLNAME": "Vane Labs",
        "COMPANY_SHORTNAME": "Kite",
        "PRODUCT_FULLNAME": product,
        "PRODUCT_SHORTNAME": product,
        "PRODUCT_INSTALLER_FULLNAME": f"{product} Installer",
        "PRODUCT_INSTALLER_SHORTNAME": f"{product} Installer",
        "COPYRIGHT": "Copyright @LASTCHANGE_YEAR@ The Kite Authors and The Chromium Authors. All rights reserved.",
        "MAC_BUNDLE_ID": bundle_id,
    }
    text = read(path)
    ending = "\r\n" if "\r\n" in text else "\n"
    lines = text.splitlines()
    seen = set()
    for index, line in enumerate(lines):
        key = line.split("=", 1)[0]
        if key in values:
            lines[index] = f"{key}={values[key]}"
            seen.add(key)
    missing = set(values) - seen
    if missing:
        fail(f"BRANDING has no {', '.join(sorted(missing))}")
    write(path, ending.join(lines) + ending)


def icon_dir(kite, channel):
    folder = CHANNELS[channel]["icons"]
    return kite / "packaging/icons" / folder if folder else kite / "packaging/icons"


def copy_product_logos(src, kite, channel):
    slug = CHANNELS[channel]["slug"]
    pngs = icon_dir(kite, channel) / "png"
    theme = src / "chrome/app/theme/chromium"
    for size in (16, 24, 48, 64, 128, 256):
        copy(pngs / f"{slug}-{size}.png", theme / f"product_logo_{size}.png")
    for scale in (1, 2):
        folder = src / f"chrome/app/theme/default_{scale}00_percent/chromium"
        for size in (16, 32):
            copy(pngs / f"{slug}-{size * scale}.png", folder / f"product_logo_{size}.png")


def use_released_number(src):
    path = src / "chrome/VERSION"
    text = read(path)
    _, _, build, patch = (line.split("=")[1] for line in text.split()[:4])
    if (build, patch) == (SAME_CODE["build"], SAME_CODE["patch"]):
        write(path, text.replace(f"PATCH={patch}", f"PATCH={SAME_CODE['released']}"))


def brand_windows(src, kite, channel):
    config = CHANNELS[channel]
    ids = WINDOWS_IDS[channel]
    icons = icon_dir(kite, channel)
    theme = src / "chrome/app/theme/chromium/win"
    copy(icons / f"{config['slug']}-taskbar.ico", theme / "chromium.ico")
    copy(icons / "win/Logo.png", theme / "tiles/Logo.png")
    copy(icons / "win/SmallLogo.png", theme / "tiles/SmallLogo.png")

    modes = src / "chrome/install_static/chromium_install_modes.h"
    product = config["product"]
    replace_once(modes, 'kProductPathName[] = L"Chromium";', f'kProductPathName[] = L"{product}";')
    replace_once(modes, '.base_app_name = L"Chromium",', f'.base_app_name = L"{product}",')
    replace_once(modes, '.base_app_id = L"Chromium",', f'.base_app_id = L"{config["app_id"]}",')
    replace_once(modes, '.browser_prog_id_prefix = L"ChromiumHTM",', f'.browser_prog_id_prefix = L"{config["progid"]}",')
    replace_once(modes, 'L"Chromium HTML Document",', f'L"{product} HTML Document",')
    replace_once(modes, '.pdf_prog_id_prefix = L"ChromiumPDF",', f'.pdf_prog_id_prefix = L"{config["pdfid"]}",')
    replace_once(modes, 'L"Chromium PDF Document",', f'L"{product} PDF Document",')
    replace_once(modes, 'L"{7D2B3E1D-D096-4594-9D8F-A6667F12E0AC}",', f'L"{ids["active_setup"]}",')
    first, second, third, rest = ids["toast"]
    replace_once(
        modes,
        ".toast_activator_clsid = {0x635EFA6F,\n"
        "                                  0x08D6,\n"
        "                                  0x4EC9,\n"
        "                                  {0xBD, 0x14, 0x8A, 0x0F, 0xDE, 0x97, 0x51,\n"
        "                                   0x59}},",
        f".toast_activator_clsid = {{{first}, {second}, {third}, {{{rest}}}}},",
    )


def compile_mac_assets(mac):
    catalog = mac / "Assets.xcassets"
    if shutil.which("xcrun") is None:
        print("::warning title=Kite branding::xcrun is not available, so Assets.car was not rebuilt.")
        return
    with tempfile.TemporaryDirectory() as out:
        result = subprocess.run(
            ["xcrun", "actool", "--compile", out, "--platform", "macosx", "--minimum-deployment-target", "12.0",
             "--app-icon", "AppIcon", "--output-partial-info-plist", str(Path(out) / "partial.plist"),
             "--errors", "--warnings", str(catalog)],
            capture_output=True, text=True)
        compiled = Path(out) / "Assets.car"
        if result.returncode != 0 or not compiled.is_file():
            print(result.stdout + result.stderr)
            print("::warning title=Kite branding::actool could not rebuild Assets.car, so the Dock may show the Chromium icon on macOS 26. Finder and app.icns use the Kite icon.")
            return
        shutil.copyfile(compiled, mac / "Assets.car")


def brand_macos(src, kite, channel):
    config = CHANNELS[channel]
    icons = icon_dir(kite, channel)
    pngs = icons / "png"
    mac = src / "chrome/app/theme/chromium/mac"
    copy(icons / f"{config['slug']}.icns", mac / "app.icns")
    appicon = mac / "Assets.xcassets/AppIcon.appiconset"
    for size in (16, 32, 64, 128, 256, 512, 1024):
        copy(pngs / f"{config['slug']}-{size}.png", appicon / f"appicon_{size}.png")
    iconset = mac / "Assets.xcassets/Icon.iconset"
    copy(pngs / f"{config['slug']}-256.png", iconset / "icon_256x256.png")
    copy(pngs / f"{config['slug']}-512.png", iconset / "icon_256x256@2x.png")
    composer = mac / "AppIcon.icon"
    if composer.is_dir():
        shutil.rmtree(composer)
    compile_mac_assets(mac)
    replace_once(src / "chrome/common/chrome_paths_mac.mm", 'product_dir_name = "Chromium";', f'product_dir_name = "{config["product"]}";')


def brand_android(src, kite, channel):
    product = CHANNELS[channel]["product"]
    base = src / "chrome/android/java/res_chromium_base"
    constants = base / "values/channel_constants.xml"
    text = read(constants)
    if text.count(">Chromium") < 1:
        fail("channel_constants.xml has no Chromium app name")
    write(constants, text.replace(">Chromium", f">{product}"))
    icons = icon_dir(kite, channel) / "android/res"
    for density in ("mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"):
        for name in ("app_icon.png", "layered_app_icon.png", "layered_app_icon_background.png"):
            copy(icons / f"mipmap-{density}" / name, base / f"mipmap-{density}" / name)
    themed = base / "drawable/themed_app_icon.xml"
    read(themed)
    write(themed, THEMED_ICON)
    try:
        android_kite.apply(src, kite)
        print(f"Shield on Android with {kite_features.apply_android(src, kite)} rules, clean links and fingerprinting protection")
        print(f"Kite pages on Android: {webui.apply_android(src, kite)} files")
        kite_errors.apply(src, kite)
        webui.style_internal_pages(src, kite)
    except (android_kite.AndroidKiteError, kite_features.FeatureError, webui.WebUIError) as error:
        fail(str(error))


def main():
    if len(sys.argv) != 5:
        print("usage: brand.py <chromium src> <kite checkout> <channel> <windows|macos|android>", file=sys.stderr)
        return 2
    src, kite, channel, target = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3], sys.argv[4]
    if channel not in CHANNELS:
        print(f"unknown channel: {channel}", file=sys.stderr)
        return 2
    if target not in ("windows", "macos", "android"):
        print(f"unknown target: {target}", file=sys.stderr)
        return 2
    try:
        brand = json.loads((kite / "brand.json").read_text(encoding="utf-8"))
        product = CHANNELS[channel]["product"]
        if brand["channels"][channel]["name"] != product:
            fail(f"brand.json names the {channel} channel {brand['channels'][channel]['name']}, expected {product}")
        suffix = "" if channel == "stable" else f".{channel}"
        set_branding(src, product, f"io.github.rl-realhyper.kite{suffix}")
        copy_product_logos(src, kite, channel)
        try:
            for line in strings.rebrand_strings(src, product):
                print(line)
        except strings.StringsError as error:
            fail(str(error))
        if target == "windows":
            brand_windows(src, kite, channel)
        elif target == "macos":
            brand_macos(src, kite, channel)
        if target in ("windows", "macos"):
            use_released_number(src)
            try:
                print(f"Kite flags added: {kite_native.apply(src, kite)}")
                os.environ["KITE_CHANNEL"] = channel
                print(f"Kite pages built in: {webui.apply(src, kite)} files")
            except (kite_native.NativeError, webui.WebUIError) as error:
                fail(str(error))
        else:
            brand_android(src, kite, channel)
    except BrandingError:
        return 1
    print(f"Branded as {product} for {target}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
