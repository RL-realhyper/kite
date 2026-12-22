import os
import shutil

import kite_features as features

IMAGES = "components/resources"
FOLDERS = {"stable": "", "beta": "beta", "nightly": "nightly"}

COMPANY = '<message name="IDS_ABOUT_VERSION_COMPANY_NAME" desc="Company name on the about pages">\n            '
YEAR = "<ex>2016</ex></ph> "

NAMES = {
    "chrome/app/chromium_strings.grd": (
        (f"{COMPANY}The Chromium Authors\n", f"{COMPANY}Vane Labs\n"),
        (f"{YEAR}The Chromium Authors. All rights reserved.\n", f"{YEAR}The Kite Authors. All rights reserved.\n"),
    ),
    "components/version_ui_strings.grdp": (
        ("    Official Build, ungoogled-chromium\n", "    Official Build\n"),
        ("    Developer Build, ungoogled-chromium\n", "    Developer Build\n"),
    ),
}


def copy(source, target):
    if not target.is_file():
        raise features.FeatureError(f"missing {target}")
    shutil.copyfile(source, target)


def apply(src, kite):
    channel = os.environ.get("KITE_CHANNEL", "beta")
    if channel not in FOLDERS:
        raise features.FeatureError(f"unknown channel: {channel}")
    icons = kite / "packaging/icons" / FOLDERS[channel]
    slug = f"kite-{channel}" if FOLDERS[channel] else "kite"
    for scale in (1, 2):
        images = src / IMAGES / f"default_{scale}00_percent/chromium"
        copy(icons / f"page/logo-{scale}x.png", images / "product_logo.png")
        copy(icons / f"page/logo-white-{scale}x.png", images / "product_logo_white.png")
        copy(icons / f"png/{slug}-{16 * scale}.png", images / "favicon_product.png")
    for name, changes in NAMES.items():
        for old, new in changes:
            features.replace_once(src / name, old, new)
