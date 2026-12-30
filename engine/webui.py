import re
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import kite_errors
import kite_extensions
import kite_features
import kite_internals
from textfiles import read, write

PAGES = ["downloads.html", "files.html", "newtab.html", "panel.html", "passwords.html", "scratchpad.html", "settings.html", "shield.html", "sync.html", "translator.html", "vpn.html", "welcome.html", "whats-new.html", "workspaces.html"]
ANDROID_PAGES = ["containers.html", "saved-passwords.html", "settings.html", "sync.html", "translator.html", "vpn.html", "whats-new.html", "workspaces.html"]
PREFIX = "kite_webui"

BUILD_GN = """import("//tools/grit/grit_rule.gni")
import("//ui/webui/resources/tools/generate_grd.gni")

generate_grd("build_grd") {{
  grd_prefix = "{prefix}"
  out_grd = "$target_gen_dir/resources.grd"
  input_files_base_dir = rebase_path("dist", "//")
  input_files = [
{files}
  ]
}}

grit("resources") {{
  enable_input_discovery_for_gn_analyze = false
  source = "$target_gen_dir/resources.grd"
  deps = [ ":build_grd" ]
  public_deps = [ "//ui/base:webui_resource_path" ]
  outputs = [
    "grit/{prefix}_resources.h",
    "grit/{prefix}_resources_map.cc",
    "grit/{prefix}_resources_map.h",
    "{prefix}_resources.pak",
  ]
  output_dir = "$root_gen_dir/chrome"
}}
"""

RESOURCE_IDS = """  "<(SHARED_INTERMEDIATE_DIR)/chrome/browser/resources/kite/resources.grd": {
    "META": {"sizes": {"includes": [200]}},
    "includes": [12800],
  },

"""

NTP_SOURCE = """  webui::SetupWebUIDataSource(
      source, kNewTabPageThirdPartyResources,
      IDR_NEW_TAB_PAGE_THIRD_PARTY_NEW_TAB_PAGE_THIRD_PARTY_HTML);"""

KITE_SOURCE = """  if (base::FeatureList::IsEnabled(features::kKiteNewTabPage)) {
    webui::SetupWebUIDataSource(source, kKiteWebuiResources,
                                IDR_KITE_WEBUI_NEWTAB_HTML);
    source->DisableTrustedTypesCSP();
    source->OverrideContentSecurityPolicy(
        network::mojom::CSPDirectiveName::ScriptSrc, "script-src 'self';");
    source->OverrideContentSecurityPolicy(
        network::mojom::CSPDirectiveName::StyleSrc,
        "style-src 'self' 'unsafe-inline';");
    source->OverrideContentSecurityPolicy(
        network::mojom::CSPDirectiveName::ImgSrc,
        "img-src 'self' data: blob: chrome://image;");
    source->OverrideContentSecurityPolicy(
        network::mojom::CSPDirectiveName::FontSrc, "font-src 'self' data:;");
    source->OverrideContentSecurityPolicy(
        network::mojom::CSPDirectiveName::ConnectSrc, "connect-src 'self';");
    content::URLDataSource::Add(
        profile, std::make_unique<SanitizedImageSource>(profile));
  } else {
    webui::SetupWebUIDataSource(
        source, kNewTabPageThirdPartyResources,
        IDR_NEW_TAB_PAGE_THIRD_PARTY_NEW_TAB_PAGE_THIRD_PARTY_HTML);
  }"""


FONT_FILES = [
    ("plus-jakarta-sans-latin-wght-normal.woff2", "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD"),
    ("plus-jakarta-sans-latin-ext-wght-normal.woff2", "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF"),
]
FONT_FAMILY = "Kite Sans"
SERIF_FILES = [
    "instrument-serif-latin-400-normal.woff2",
    "instrument-serif-latin-ext-400-normal.woff2",
]
SERIF_FAMILY = "Kite Serif"
CARD_VALUES = [
    ("--cr-card-shadow: var(--cr-elevation-2);",
     "--cr-card-shadow: var(--cr-shadow-key-color_) 0 0 0 1px, var(--cr-shadow-ambient-color_) 0 18px 40px -28px;"),
    ("--cr-card-border-radius: 8px;", "--cr-card-border-radius: 20px;"),
]


class WebUIError(Exception):
    pass


def replace_once(path, old, new):
    text = read(path)
    if new in text:
        return
    if text.count(old) != 1:
        raise WebUIError(f"expected text not found exactly once in {path}: {old.strip()[:80]}")
    write(path, text.replace(old, new, 1))


def linked_assets(dist, pages):
    names = {path.name: path for path in (dist / "assets").iterdir()}
    found = set()
    waiting = [dist / page for page in pages]
    while waiting:
        path = waiting.pop()
        if path.suffix not in (".html", ".js", ".css"):
            continue
        text = read(path)
        for name, asset in names.items():
            if name not in found and name in text:
                found.add(name)
                waiting.append(asset)
    return sorted(found)


def copy_pages(src, kite, pages=PAGES, host="kite_ui.cc"):
    dist = kite / "chromium-ui/dist-webui"
    for page in pages:
        if not (dist / page).is_file():
            raise WebUIError(f"{dist / page} is missing; build the browser pages first (npm run ui:build)")
    served = re.findall(r"IDR_KITE_WEBUI_(\w+)_HTML", read(kite / "engine/kite/webui" / host))
    unlisted = {name.lower().replace("_", "-") + ".html" for name in served} - set(pages)
    if unlisted:
        raise WebUIError(f"{host} serves pages that are not in PAGES: {', '.join(sorted(unlisted))}")
    target = src / "chrome/browser/resources/kite"
    if target.exists():
        shutil.rmtree(target)
    (target / "dist").mkdir(parents=True)
    for page in pages:
        shutil.copyfile(dist / page, target / "dist" / page)
    (target / "dist/assets").mkdir()
    for name in linked_assets(dist, pages):
        shutil.copyfile(dist / "assets" / name, target / "dist/assets" / name)
    shutil.copytree(dist / "translator", target / "dist/translator")
    for name in ("engine.js", "engine.wasm.gz"):
        shutil.copyfile(kite / "engine/translator" / name, target / "dist/translator" / name)
    files = sorted(p.relative_to(target / "dist").as_posix() for p in (target / "dist").rglob("*") if p.is_file())
    listing = "\n".join(f'    "{name}",' for name in files)
    write(target / "BUILD.gn", BUILD_GN.format(prefix=PREFIX, files=listing))
    return len(files)


def reserve_resource_ids(src):
    replace_once(
        src / "tools/gritsettings/resource_ids.spec",
        '  # END "everything else" section.',
        RESOURCE_IDS + '  # END "everything else" section.',
    )


def register_resources(src):
    reserve_resource_ids(src)
    paks = src / "chrome/chrome_paks.gni"
    replace_once(
        paks,
        '        "$root_gen_dir/chrome/new_tab_page_third_party_resources.pak",\n',
        '        "$root_gen_dir/chrome/new_tab_page_third_party_resources.pak",\n'
        f'        "$root_gen_dir/chrome/{PREFIX}_resources.pak",\n',
    )
    replace_once(
        paks,
        '      "//chrome/browser/resources",\n',
        '      "//chrome/browser/resources",\n      "//chrome/browser/resources/kite:resources",\n',
    )


def serve_on_new_tab_page(src):
    folder = src / "chrome/browser/ui/webui/new_tab_page_third_party"
    replace_once(
        folder / "BUILD.gn",
        '    "//chrome/browser/resources/new_tab_page_third_party:resources",\n',
        '    "//chrome/browser/resources/kite:resources",\n'
        '    "//chrome/browser/resources/new_tab_page_third_party:resources",\n',
    )
    replace_once(
        folder / "BUILD.gn",
        '    "//chrome/browser/ui/webui/page_not_available_for_guest",\n',
        '    "//chrome/browser/ui/webui/page_not_available_for_guest",\n'
        '    "//chrome/browser/ui/webui/sanitized_image:sanitized_image_source",\n',
    )
    ui = folder / "new_tab_page_third_party_ui.cc"
    replace_once(
        ui,
        '#include "chrome/grit/new_tab_page_third_party_resources_map.h"\n',
        '#include "chrome/grit/new_tab_page_third_party_resources_map.h"\n'
        f'#include "chrome/grit/{PREFIX}_resources.h"\n'
        f'#include "chrome/grit/{PREFIX}_resources_map.h"\n'
        '#include "services/network/public/mojom/content_security_policy.mojom.h"\n',
    )
    replace_once(
        ui,
        '#include "chrome/browser/ui/webui/theme_source.h"\n',
        '#include "chrome/browser/ui/webui/sanitized_image/sanitized_image_source.h"\n'
        '#include "chrome/browser/ui/webui/theme_source.h"\n',
    )
    replace_once(
        ui,
        '#include "content/public/browser/web_contents.h"\n',
        '#include "content/public/browser/url_data_source.h"\n'
        '#include "content/public/browser/web_contents.h"\n',
    )
    replace_once(ui, NTP_SOURCE, KITE_SOURCE)


ANDROID_HOST_FILES = [
    "kite_android_handler.cc",
    "kite_android_handler.h",
    "kite_bookmark_import.cc",
    "kite_bookmark_import.h",
    "kite_containers_handler.cc",
    "kite_containers_handler.h",
    "kite_prefs_handler.cc",
    "kite_prefs_handler.h",
    "kite_saved_passwords_handler.cc",
    "kite_saved_passwords_handler.h",
    "kite_sync_handler.cc",
    "kite_sync_handler.h",
    "kite_translator_handler.cc",
    "kite_translator_handler.h",
    "kite_ui.h",
    "kite_ui_android.cc",
    "kite_update_handler.cc",
    "kite_update_handler.h",
    "kite_vane_handler.cc",
    "kite_vane_handler.h",
    "kite_vpn_handler.cc",
    "kite_vpn_handler.h",
    "kite_workspaces_handler.cc",
    "kite_workspaces_handler.h",
]

ANDROID_HOST_DEPS = [
    "//base",
    "//chrome/browser:browser_process",
    "//chrome/browser/android:tabs_public",
    "//chrome/browser/bookmarks",
    "//chrome/browser/profiles:profile",
    "//chrome/browser/resources/kite:resources",
    "//chrome/browser/search_engines",
    "//chrome/browser/tab_list",
    "//chrome/browser/ui/browser_window",
    "//components/bookmarks/browser",
    "//components/device_reauth",
    "//components/keyed_service/content",
    "//components/password_manager/core/browser:password_form",
    "//components/password_manager/core/browser/password_store:password_store_interface",
    "//components/prefs",
    "//components/search_engines",
    "//components/subresource_filter/content/browser",
    "//components/tabs:public",
    "//services/network/public/mojom",
    "//ui/base/clipboard",
    "//ui/gfx",
    "//ui/shell_dialogs",
    "//url",
]

ANDROID_PAK = """      sources += [ "$root_gen_dir/chrome/guest_view_shared_resources.pak" ]
      deps += [ "//chrome/browser/resources/guest_view_shared:resources" ]
"""

ANDROID_KITE_PAK = f"""{ANDROID_PAK}      sources += [ "$root_gen_dir/chrome/{PREFIX}_resources.pak" ]
      deps += [ "//chrome/browser/resources/kite:resources" ]
"""

KITE_HOST_FILES = [
    "kite_bookmark_import.cc",
    "kite_bookmark_import.h",
    "kite_languages_handler.cc",
    "kite_languages_handler.h",
    "kite_profiles_handler.cc",
    "kite_profiles_handler.h",
    "kite_translator_handler.cc",
    "kite_translator_handler.h",
    "kite_password_handler.cc",
    "kite_password_handler.h",
    "kite_containers_handler.cc",
    "kite_containers_handler.h",
    "kite_downloads_handler.cc",
    "kite_downloads_handler.h",
    "kite_panel_handler.cc",
    "kite_panel_handler.h",
    "kite_prefs_handler.cc",
    "kite_prefs_handler.h",
    "kite_sites_handler.cc",
    "kite_sites_handler.h",
    "kite_start_handler.cc",
    "kite_start_handler.h",
    "kite_sync_handler.cc",
    "kite_sync_handler.h",
    "kite_ui.cc",
    "kite_ui.h",
    "kite_update_handler.cc",
    "kite_update_handler.h",
    "kite_vane_handler.cc",
    "kite_vane_handler.h",
    "kite_vpn_handler.cc",
    "kite_vpn_handler.h",
    "kite_workspaces_handler.cc",
    "kite_workspaces_handler.h",
]

NTP_CONSTRUCTOR = """    : ui::MojoWebUIController(web_ui, /*enable_chrome_send=*/false),"""

KITE_NTP_CONSTRUCTOR = """    : ui::MojoWebUIController(
          web_ui,
          base::FeatureList::IsEnabled(features::kKiteNewTabPage)),"""

NTP_BODY = """  CreateAndAddNewTabPageThirdPartyUiHtmlSource(profile_, web_contents_);
"""

KITE_NTP_BODY = NTP_BODY + """  if (base::FeatureList::IsEnabled(features::kKiteNewTabPage)) {
    web_ui->AddMessageHandler(std::make_unique<KitePrefsHandler>());
    web_ui->AddMessageHandler(std::make_unique<KiteUpdateHandler>());
  }
"""


def add_kite_host(src, kite):
    folder = src / "chrome/browser/ui/webui/kite"
    folder.mkdir(parents=True, exist_ok=True)
    for name in KITE_HOST_FILES:
        shutil.copyfile(kite / "engine/kite/webui" / name, folder / name)
    ntp = src / "chrome/browser/ui/webui/new_tab_page_third_party"
    replace_once(
        ntp / "BUILD.gn",
        '    "new_tab_page_third_party_ui.h",\n  ]\n',
        '    "new_tab_page_third_party_ui.h",\n'
        '    "//chrome/browser/ui/webui/kite/kite_bookmark_import.h",\n'
        '    "//chrome/browser/ui/webui/kite/kite_containers_handler.h",\n'
        '    "//chrome/browser/ui/webui/kite/kite_downloads_handler.h",\n'
        '    "//chrome/browser/ui/webui/kite/kite_languages_handler.h",\n'
        '    "//chrome/browser/ui/webui/kite/kite_profiles_handler.h",\n'
        '    "//chrome/browser/ui/webui/kite/kite_panel_handler.h",\n'
        '    "//chrome/browser/ui/webui/kite/kite_password_handler.h",\n'
        '    "//chrome/browser/ui/webui/kite/kite_prefs_handler.h",\n'
        '    "//chrome/browser/ui/webui/kite/kite_sites_handler.h",\n'
        '    "//chrome/browser/ui/webui/kite/kite_start_handler.h",\n'
        '    "//chrome/browser/ui/webui/kite/kite_vane_handler.h",\n'
        '    "//chrome/browser/ui/webui/kite/kite_vpn_handler.h",\n'
        '    "//chrome/browser/kite/helper_process.h",\n'
        '    "//chrome/browser/kite/secret_box.h",\n'
        '    "//chrome/browser/kite/sync_bookmarks.h",\n'
        '    "//chrome/browser/kite/sync_service.h",\n'
        '    "//chrome/browser/ui/webui/kite/kite_sync_handler.h",\n'
        '    "//chrome/browser/kite/page_translator.h",\n'
        '    "//chrome/browser/kite/translator_service.h",\n'
        '    "//chrome/browser/kite/update_service.h",\n'
        '    "//chrome/browser/ui/webui/kite/kite_translator_handler.h",\n'
        '    "//chrome/browser/ui/webui/kite/kite_update_handler.h",\n'
        '    "//chrome/browser/kite/vane_account.h",\n'
        '    "//chrome/browser/kite/vpn_service.h",\n'
        '    "//chrome/browser/ui/webui/kite/kite_workspaces_handler.h",\n'
        '    "//chrome/browser/ui/webui/kite/kite_ui.h",\n  ]\n',
    )
    replace_once(
        ntp / "BUILD.gn",
        '    "new_tab_page_third_party_ui.cc",\n  ]\n',
        '    "new_tab_page_third_party_ui.cc",\n'
        '    "//chrome/browser/ui/webui/kite/kite_bookmark_import.cc",\n'
        '    "//chrome/browser/ui/webui/kite/kite_containers_handler.cc",\n'
        '    "//chrome/browser/ui/webui/kite/kite_downloads_handler.cc",\n'
        '    "//chrome/browser/ui/webui/kite/kite_languages_handler.cc",\n'
        '    "//chrome/browser/ui/webui/kite/kite_profiles_handler.cc",\n'
        '    "//chrome/browser/ui/webui/kite/kite_panel_handler.cc",\n'
        '    "//chrome/browser/ui/webui/kite/kite_password_handler.cc",\n'
        '    "//chrome/browser/ui/webui/kite/kite_prefs_handler.cc",\n'
        '    "//chrome/browser/ui/webui/kite/kite_sites_handler.cc",\n'
        '    "//chrome/browser/ui/webui/kite/kite_start_handler.cc",\n'
        '    "//chrome/browser/ui/webui/kite/kite_vane_handler.cc",\n'
        '    "//chrome/browser/ui/webui/kite/kite_vpn_handler.cc",\n'
        '    "//chrome/browser/kite/helper_process.cc",\n'
        '    "//chrome/browser/kite/secret_box.cc",\n'
        '    "//chrome/browser/kite/sync_bookmarks.cc",\n'
        '    "//chrome/browser/kite/sync_service.cc",\n'
        '    "//chrome/browser/ui/webui/kite/kite_sync_handler.cc",\n'
        '    "//chrome/browser/kite/page_translator.cc",\n'
        '    "//chrome/browser/kite/translator_service.cc",\n'
        '    "//chrome/browser/kite/update_service.cc",\n'
        '    "//chrome/browser/ui/webui/kite/kite_translator_handler.cc",\n'
        '    "//chrome/browser/ui/webui/kite/kite_update_handler.cc",\n'
        '    "//chrome/browser/kite/vane_account.cc",\n'
        '    "//chrome/browser/kite/vpn_service.cc",\n'
        '    "//chrome/browser/ui/webui/kite/kite_workspaces_handler.cc",\n'
        '    "//chrome/browser/ui/webui/kite/kite_ui.cc",\n  ]\n',
    )
    replace_once(
        ntp / "BUILD.gn",
        '    "//components/prefs",\n',
        '    "//components/prefs",\n    "//components/search_engines",\n    "//chrome/browser:browser_process",\n'
        '    "//chrome/browser/search_engines",\n'
        '    "//chrome/browser/content_settings:content_settings_factory",\n'
        '    "//components/content_settings/core/browser",\n'
        '    "//components/content_settings/core/common",\n'
        '    "//chrome/browser/bookmarks",\n'
        '    "//components/bookmarks/browser",\n'
        '    "//chrome/browser/profiles:profile_manager",\n'
        '    "//chrome/browser/spellchecker",\n'
        '    "//components/language/core/browser",\n'
        '    "//components/spellcheck/browser",\n'
        '    "//components/os_crypt/async/browser",\n'
        '    "//ui/shell_dialogs",\n'
        '    "//components/user_data_importer/common",\n'
        '    "//components/download/content/public",\n'
        '    "//components/download/public/common:public",\n'
        '    "//net/traffic_annotation",\n'
        '    "//components/tabs:public",\n',
    )
    ui = ntp / "new_tab_page_third_party_ui.cc"
    replace_once(
        ui,
        '#include "chrome/browser/ui/webui/favicon_source.h"\n',
        '#include "chrome/browser/ui/webui/favicon_source.h"\n'
        '#include "chrome/browser/ui/webui/kite/kite_prefs_handler.h"\n'
        '#include "chrome/browser/ui/webui/kite/kite_update_handler.h"\n',
    )
    replace_once(ui, NTP_CONSTRUCTOR, KITE_NTP_CONSTRUCTOR)
    replace_once(ui, NTP_BODY, KITE_NTP_BODY)
    configs = src / "chrome/browser/ui/webui/chrome_web_ui_configs.cc"
    replace_once(
        configs,
        '#include "chrome/browser/ui/webui/new_tab_page_third_party/new_tab_page_third_party_ui.h"\n',
        '#include "chrome/browser/ui/webui/kite/kite_ui.h"\n'
        '#include "chrome/browser/ui/webui/new_tab_page_third_party/new_tab_page_third_party_ui.h"\n',
    )
    replace_once(
        configs,
        "  map.AddWebUIConfig(std::make_unique<NewTabPageThirdPartyUIConfig>());\n",
        "  map.AddWebUIConfig(std::make_unique<NewTabPageThirdPartyUIConfig>());\n"
        "  map.AddWebUIConfig(std::make_unique<KiteUIConfig>());\n",
    )
    replace_once(
        src / "chrome/browser/prefs/browser_prefs.cc",
        '  TRACE_EVENT0("browser", "chrome::RegisterProfilePrefs");\n',
        '  TRACE_EVENT0("browser", "chrome::RegisterProfilePrefs");\n'
        '  registry->RegisterDictionaryPref("kite.ui");\n',
    )


def host_target():
    sources = "".join(f'    "{name}",\n' for name in ANDROID_HOST_FILES)
    deps = "".join(f'    "{name}",\n' for name in ANDROID_HOST_DEPS)
    return (
        "assert(is_android)\n\n"
        'static_library("kite") {\n'
        f"  sources = [\n{sources}  ]\n\n"
        '  public_deps = [\n    "//content/public/browser",\n    "//content/public/common",\n    "//ui/webui",\n  ]\n\n'
        f"  deps = [\n{deps}  ]\n"
        "}\n"
    )


def apply_android(src, kite):
    count = copy_pages(src, kite, ANDROID_PAGES, "kite_ui_android.cc")
    reserve_resource_ids(src)
    folder = src / "chrome/browser/ui/webui/kite"
    folder.mkdir(parents=True, exist_ok=True)
    for name in ANDROID_HOST_FILES:
        shutil.copyfile(kite / "engine/kite/webui" / name, folder / name)
    write(folder / "BUILD.gn", host_target())
    webui = src / "chrome/browser/ui/webui"
    for path, old, new in (
        (
            webui / "BUILD.gn",
            '      "//chrome/browser/ui/webui/chrome_finds_internals",\n',
            '      "//chrome/browser/ui/webui/chrome_finds_internals",\n'
            '      "//chrome/browser/ui/webui/kite",\n',
        ),
        (
            webui / "chrome_web_ui_configs.cc",
            '#include "chrome/browser/ui/webui/feed_internals/feed_internals_ui.h"\n',
            '#include "chrome/browser/ui/webui/feed_internals/feed_internals_ui.h"\n'
            '#include "chrome/browser/ui/webui/kite/kite_ui.h"\n',
        ),
        (
            webui / "chrome_web_ui_configs.cc",
            "  map.AddWebUIConfig(std::make_unique<FeedInternalsUIConfig>());\n",
            "  map.AddWebUIConfig(std::make_unique<FeedInternalsUIConfig>());\n"
            "  map.AddWebUIConfig(std::make_unique<KiteUIConfig>());\n",
        ),
    ):
        replace_once(path, old, new)
    replace_once(src / "chrome/chrome_paks.gni", ANDROID_PAK, ANDROID_KITE_PAK)
    return count


FONT_FOLDER = "ui/webui/resources/kite"
RESOURCE_LIST = "ui/webui/resources/BUILD.gn"
RESOURCE_LIST_START = '  input_files = [ "test_loader.html" ]\n'


def font_faces(src, kite):
    folder = kite / "node_modules/@fontsource-variable/plus-jakarta-sans/files"
    target = src / FONT_FOLDER
    target.mkdir(parents=True, exist_ok=True)
    faces = []
    listed = []
    for name, unicode_range in FONT_FILES:
        path = folder / name
        if not path.is_file():
            raise WebUIError(f"{path} is missing; run npm ci first")
        shutil.copyfile(path, target / name)
        listed.append(f'"kite/{name}"')
        faces.append(
            "@font-face {\n"
            f"  font-family: '{FONT_FAMILY}';\n"
            "  font-style: normal;\n"
            "  font-weight: 200 800;\n"
            f"  src: url(../kite/{name}) format('woff2');\n"
            f"  unicode-range: {unicode_range};\n"
            "}\n"
        )
    for name, (_, unicode_range) in zip(SERIF_FILES, FONT_FILES):
        path = kite / "node_modules/@fontsource/instrument-serif/files" / name
        if not path.is_file():
            raise WebUIError(f"{path} is missing; run npm ci first")
        shutil.copyfile(path, target / name)
        listed.append(f'"kite/{name}"')
        faces.append(
            "@font-face {\n"
            f"  font-family: '{SERIF_FAMILY}';\n"
            "  font-style: normal;\n"
            "  font-weight: 400;\n"
            f"  src: url(../kite/{name}) format('woff2');\n"
            f"  unicode-range: {unicode_range};\n"
            "}\n"
        )
    replace_once(
        src / RESOURCE_LIST,
        RESOURCE_LIST_START,
        RESOURCE_LIST_START + f"  input_files += [ {', '.join(listed)} ]\n",
    )
    return "".join(faces)


def kite_fonts(src, kite):
    text = read(src / "ui/webui/resources/css/text_defaults_md.css")
    if FONT_FAMILY in text:
        return "".join(re.findall(r"@font-face \{\n  font-family: 'Kite [^}]*\}\n", text))
    return font_faces(src, kite)


def style_internal_pages(src, kite):
    kite_internals.apply(src, kite, kite_fonts(src, kite))


def restyle_chromium_pages(src, kite):
    text = src / "ui/webui/resources/css/text_defaults_md.css"
    content = read(text)
    if FONT_FAMILY not in content:
        original = "font-family: $i18nRaw{fontfamilyMd};"
        if content.count(original) != 2:
            raise WebUIError("text_defaults_md.css changed; review the Kite font override")
        content = font_faces(src, kite) + "\n" + content.replace(
            original, f"font-family: '{FONT_FAMILY}', $i18nRaw{{fontfamilyMd}};"
        )
        write(text, content)
    shared = src / "ui/webui/resources/cr_elements/cr_shared_vars.css"
    content = read(shared)
    for original, kite in CARD_VALUES:
        if kite in content:
            continue
        if content.count(original) != 1:
            print(f"::warning title=Kite card style::{original} not found once in cr_shared_vars.css; Chromium's value is kept")
            continue
        content = content.replace(original, kite, 1)
    write(shared, content)


def apply(src, kite):
    count = copy_pages(src, kite)
    register_resources(src)
    serve_on_new_tab_page(src)
    add_kite_host(src, kite)
    restyle_chromium_pages(src, kite)
    try:
        kite_errors.apply(src, kite)
        style_internal_pages(src, kite)
        kite_extensions.apply(src)
        rules = kite_features.apply(src, kite)
    except (kite_extensions.ExtensionError, kite_features.FeatureError) as error:
        raise WebUIError(str(error)) from error
    print(f"Kite features added: Shield with {rules} rules, site identity, workspaces, tab zoom, the VPN, sync and the extension store")
    return count


def main():
    if len(sys.argv) != 3:
        print("usage: webui.py <chromium src> <kite checkout>", file=sys.stderr)
        return 2
    src, kite = Path(sys.argv[1]), Path(sys.argv[2])
    try:
        count = apply(src, kite)
    except WebUIError as error:
        print(f"::error title=Kite pages::{error}")
        return 1
    print(f"Kite pages built in: {count} files, served as the new tab page")
    return 0


if __name__ == "__main__":
    sys.exit(main())
