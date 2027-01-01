import sys
from pathlib import Path

import leftovers
import android_kite
import kite_updates
import kite_version_page


class FixupError(Exception):
    pass


SEARCH_ENGINE_CALLS = [
    (
        "regulatory_api_turl->keyword(), regulatory_api_turl->url());",
        "regulatory_api_turl->keyword(), regulatory_api_turl->url(),\n          regulatory_api_turl->suggestions_url());",
    ),
    (
        "ResetTemplateURL(template_url, short_name, new_keyword,\n                                          search_url);",
        "ResetTemplateURL(template_url, short_name, new_keyword,\n                                          search_url,\n"
        "                                          template_url->suggestions_url());",
    ),
]


def search_engine_suggestions(src):
    header = (src / "components/search_engines/template_url_service.h").read_text(encoding="utf-8")
    if "const std::string& suggestions_url" not in header:
        return "not needed"
    path = src / "components/search_engines/android/template_url_service_android.cc"
    text = path.read_text(encoding="utf-8")
    for old, new in SEARCH_ENGINE_CALLS:
        if new in text:
            continue
        if text.count(old) != 1:
            raise FixupError("template_url_service_android.cc changed; review the suggestions address fix-up")
        text = text.replace(old, new, 1)
    if text == path.read_text(encoding="utf-8"):
        return "already kept"
    path.write_text(text, encoding="utf-8")
    return "kept each engine's suggestions address when Android edits it"


SAFE_BROWSING_DEFAULT = "      prefs::kSafeBrowsingEnabled, true,\n"


def safe_browsing_off(src):
    path = src / "components/safe_browsing/core/common/safe_browsing_prefs.cc"
    text = path.read_text(encoding="utf-8")
    off = SAFE_BROWSING_DEFAULT.replace("true", "false")
    if off in text:
        return "already off"
    if text.count(SAFE_BROWSING_DEFAULT) != 1:
        raise FixupError("safe_browsing_prefs.cc changed; review the Safe Browsing default")
    path.write_text(text.replace(SAFE_BROWSING_DEFAULT, off, 1), encoding="utf-8")
    return "Safe Browsing starts switched off; it can reach no Google address after domain substitution"


PING = "chrome/browser/android/rlz/rlz_ping_handler.cc"
PING_STARTS = "  callback_ = std::move(callback);\n"
PING_ENDS = "void RlzPingHandler::OnSimpleLoaderComplete(\n"
NO_PING = "  std::move(callback).Run(false);\n  delete this;\n}\n\n"
PING_VALUES = [
    "constexpr int kMaxRetries = 10;\n\n",
    'namespace {\nconst char kProtocolCgiVariable[] = "rep";\n}\n\n',
]


def no_revenue_pings(src):
    path = src / PING
    text = path.read_text(encoding="utf-8")
    if PING_STARTS not in text and NO_PING in text:
        return "already removed"
    if any(text.count(part) != 1 for part in [PING_STARTS, PING_ENDS, *PING_VALUES]):
        raise FixupError("rlz_ping_handler.cc changed; review the removal of the revenue pings")
    text = text[: text.index(PING_STARTS)] + NO_PING + text[text.index(PING_ENDS) :]
    for part in PING_VALUES:
        text = text.replace(part, "", 1)
    path.write_text(text, encoding="utf-8")
    return "removed the revenue pings to Google"


ALLOWLIST_CHECK = "components/safe_browsing/content/resources/real_time_url_checks_allowlist/validation_utils.py"
RENAMED_SITE = "y0u1ub3.qjz9zk"


def allowlist_check_site(src):
    path = src / ALLOWLIST_CHECK
    text = path.read_text(encoding="utf-8")
    if RENAMED_SITE not in text:
        return "already restored" if "youtube.com/" in text else "not needed"
    path.write_text(text.replace(RENAMED_SITE, "youtube.com"), encoding="utf-8")
    return "restored the site name the build-time allow list check hashes, which domain substitution renamed"


DATABASE = "components/safe_browsing/core/browser/db/sb_local_database_manager"
LEFTOVER_PARAMETER = "    ExtendedReportingLevelCallback extended_reporting_level_callback,\n"
LEFTOVER_ARGUMENT = "                             extended_reporting_level_callback,\n"


def database_constructor(src):
    header = Path(f"{src / DATABASE}.h")
    source = Path(f"{src / DATABASE}.cc")
    header_text = header.read_text(encoding="utf-8")
    source_text = source.read_text(encoding="utf-8")
    if "extended_reporting_level_callback_" in header_text:
        return "not needed"
    header_line = "  " + LEFTOVER_PARAMETER
    if header_line not in header_text and LEFTOVER_PARAMETER not in source_text:
        return "already fixed"
    if header_text.count(header_line) != 1 or source_text.count(LEFTOVER_PARAMETER) != 1 or source_text.count(LEFTOVER_ARGUMENT) != 1:
        raise FixupError("sb_local_database_manager changed; review the database constructor fix-up")
    header.write_text(header_text.replace(header_line, "", 1), encoding="utf-8")
    source.write_text(source_text.replace(LEFTOVER_PARAMETER, "", 1).replace(LEFTOVER_ARGUMENT, "", 1), encoding="utf-8")
    return "removed the reporting setting a patch left in the test constructor of the Safe Browsing database"


SIGNIN = "components/signin/internal/identity_manager/primary_account_mutator_impl.cc"
SIGNIN_CHECK = "  bool is_signin_allowed = pref_service_->GetBoolean(prefs::kSigninAllowed);\n"
SIGNIN_BLOCKED = "  bool is_signin_allowed = false;\n"


def no_google_signin(src):
    path = src / SIGNIN
    text = path.read_text(encoding="utf-8")
    if SIGNIN_BLOCKED in text:
        return "already blocked"
    if text.count(SIGNIN_CHECK) != 1:
        raise FixupError("primary_account_mutator_impl.cc changed; review the sign-in block")
    path.write_text(text.replace(SIGNIN_CHECK, SIGNIN_BLOCKED, 1), encoding="utf-8")
    return "signing in to a Google account stays impossible"


CAPTIONS = "media/base/media_switches.cc"
CAPTIONS_ON = "BASE_FEATURE(kLiveCaption, base::FEATURE_ENABLED_BY_DEFAULT);"


def live_caption_off(src):
    path = src / CAPTIONS
    text = path.read_text(encoding="utf-8")
    off = CAPTIONS_ON.replace("ENABLED", "DISABLED")
    if off in text:
        return "already off"
    if text.count(CAPTIONS_ON) != 1:
        raise FixupError("media_switches.cc changed; review the Live Caption default")
    path.write_text(text.replace(CAPTIONS_ON, off, 1), encoding="utf-8")
    return "Live Caption stays off, so no speech files are downloaded from Google"


DOWNLOAD_TARGET = "chrome/browser/download/download_target_determiner.cc"
EXTENSION_UTIL = '#include "extensions/browser/extension_util.h"\n'
EXTENSION_BLOCK = '#if BUILDFLAG(ENABLE_EXTENSIONS_CORE)\n#include "extensions/browser/webstore_installer.h"\n'


def extension_include_guarded(src):
    path = src / DOWNLOAD_TARGET
    text = path.read_text(encoding="utf-8")
    guarded = EXTENSION_BLOCK.replace("\n", "\n" + EXTENSION_UTIL, 1)
    if guarded in text:
        return "already guarded"
    if text.count(EXTENSION_UTIL) == 0:
        return "not included"
    if text.count(EXTENSION_UTIL) != 1 or text.count(EXTENSION_BLOCK) != 1:
        raise FixupError("download_target_determiner.cc changed; review the extension include")
    path.write_text(text.replace(EXTENSION_UTIL, "", 1).replace(EXTENSION_BLOCK, guarded, 1), encoding="utf-8")
    return "extension code is only included where extensions exist"


MENU = "chrome/android/java/src/org/chromium/chrome/browser/tabbed_mode/TabbedAppMenuPropertiesDelegate.java"
UPDATE_ROW = "    private ListItem buildUpdateItem() {\n        return buildKitePageItem(\n"
UPDATE_SHOWN = "KiteBridge.hasUpdate()) {\n            modelList.add(buildUpdateItem());\n"


def own_name_for_update_row(src):
    path = src / MENU
    text = path.read_text(encoding="utf-8")
    if UPDATE_ROW not in text and UPDATE_SHOWN not in text:
        return "not needed"
    if text.count(UPDATE_ROW) != 1 or text.count(UPDATE_SHOWN) != 1:
        raise FixupError("TabbedAppMenuPropertiesDelegate.java changed; review the update row")
    for part in [UPDATE_ROW, UPDATE_SHOWN]:
        text = text.replace(part, part.replace("buildUpdateItem", "buildKiteUpdateItem"), 1)
    path.write_text(text, encoding="utf-8")
    return "gave Kite's update row in the menu its own name"


TABLET_PAGE = "chrome/browser/android/compositor/scene_layer/static_tab_scene_layer.cc"
TABLET_ROOT = "layer_->RootLayer().get(),"


def tablet_page_root(src):
    path = src / TABLET_PAGE
    text = path.read_text(encoding="utf-8")
    if TABLET_ROOT not in text:
        return "not needed"
    if text.count(TABLET_ROOT) != 1:
        raise FixupError("static_tab_scene_layer.cc changed; review the rounded tablet page")
    path.write_text(text.replace(TABLET_ROOT, "layer_->RootLayer(),", 1), encoding="utf-8")
    return "the rounded tablet page asks for its root the way Chromium does"


def shield_every_site(src):
    if not (src / "components/subresource_filter/content/browser/kite_page_activation_throttle.cc").is_file():
        return "comes with Shield"
    try:
        leftovers.kite_features.shield_every_site(src)
    except leftovers.kite_features.FeatureError as error:
        raise FixupError(str(error)) from error
    return "Shield blocks ads and trackers on every site"


def kite_services(src):
    if not (src / "chrome/browser/kite/vpn_service.cc").is_file():
        return "come with the features"
    try:
        leftovers.kite_features.catch_up_android(src, leftovers.KITE)
        kite_updates.write_version(src, leftovers.KITE)
    except leftovers.kite_features.FeatureError as error:
        raise FixupError(str(error)) from error
    return "Kite's own services are up to date"


ENGINE_NUMBER = "base/version_info/version_info.cc"
APP_NUMBERS = ("base::android::apk_info::package_version_name()", "PRODUCT_VERSION")
ABOUT_NUMBER = (
    "chrome/browser/android/preferences/about_settings_bridge.cc",
    "version_info::GetVersionNumber()},",
    "base::android::apk_info::package_version_name()},",
)


def engine_number(src):
    lines = (src / "chrome/VERSION").read_text(encoding="utf-8").split()
    parts = dict(line.split("=", 1) for line in lines)
    return ".".join(parts[name] for name in ("MAJOR", "MINOR", "BUILD", "PATCH"))


def websites_see_the_real_engine(src):
    path = src / ENGINE_NUMBER
    text = path.read_text(encoding="utf-8")
    number = f'  return "{engine_number(src)}";\n'
    for name in APP_NUMBERS:
        text = text.replace(f"  return {name};\n", number)
    if text.count(number) != 1:
        raise FixupError("version_info.cc changed; review the version number")
    if text != path.read_text(encoding="utf-8"):
        path.write_text(text, encoding="utf-8", newline="\n")
    for name, old, new in (ABOUT_NUMBER, *kite_version_page.OWN_NUMBER):
        path = src / name
        text = path.read_text(encoding="utf-8")
        if new in text and old not in text.replace(new, ""):
            continue
        if text.count(old) != 1:
            raise FixupError(f"{name} changed; review the version number")
        path.write_text(text.replace(old, new), encoding="utf-8", newline="\n")
    return "websites get the engine's number, the app keeps Kite's"


def kite_look(src):
    if not (src / android_kite.KITE_JAVA["KiteSky.java"] / "KiteSky.java").is_file():
        return "comes with the look"
    try:
        android_kite.redesign(src, leftovers.KITE)
        for source in (leftovers.KITE / "engine/kite/android/native").iterdir():
            android_kite.copy_if_new(source, src / "chrome/browser/kite" / source.name)
    except android_kite.AndroidKiteError as error:
        raise FixupError(str(error)) from error
    return "home page, bar and menu are up to date"


def google_leftovers(src):
    try:
        return leftovers.remove(src)
    except (leftovers.LeftoverError, leftovers.kite_features.FeatureError, leftovers.strings.StringsError) as error:
        raise FixupError(str(error)) from error


FIXUPS = [
    search_engine_suggestions,
    safe_browsing_off,
    allowlist_check_site,
    database_constructor,
    no_revenue_pings,
    no_google_signin,
    live_caption_off,
    extension_include_guarded,
    own_name_for_update_row,
    tablet_page_root,
    shield_every_site,
    kite_services,
    websites_see_the_real_engine,
    kite_look,
    google_leftovers,
]


def main():
    if len(sys.argv) != 2:
        print("usage: fixups.py <chromium src>", file=sys.stderr)
        return 2
    src = Path(sys.argv[1])
    try:
        for fixup in FIXUPS:
            print(f"{fixup.__name__}: {fixup(src)}")
    except FixupError as error:
        print(f"::error title=Android fix-up::{error}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
