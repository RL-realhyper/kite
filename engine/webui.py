import shutil
import sys
from pathlib import Path

PAGES = ["newtab.html", "whats-new.html"]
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
        "img-src 'self' data: blob:;");
    source->OverrideContentSecurityPolicy(
        network::mojom::CSPDirectiveName::FontSrc, "font-src 'self' data:;");
    source->OverrideContentSecurityPolicy(
        network::mojom::CSPDirectiveName::ConnectSrc, "connect-src 'self';");
  } else {
    webui::SetupWebUIDataSource(
        source, kNewTabPageThirdPartyResources,
        IDR_NEW_TAB_PAGE_THIRD_PARTY_NEW_TAB_PAGE_THIRD_PARTY_HTML);
  }"""


def read(path):
    with open(path, encoding="utf-8", newline="") as handle:
        return handle.read()


def write(path, text):
    with open(path, "w", encoding="utf-8", newline="") as handle:
        handle.write(text)


class WebUIError(Exception):
    pass


def replace_once(path, old, new):
    text = read(path)
    if new in text:
        return
    if text.count(old) != 1:
        raise WebUIError(f"expected text not found exactly once in {path}: {old.strip()[:80]}")
    write(path, text.replace(old, new, 1))


def copy_pages(src, kite):
    dist = kite / "chromium-ui/dist-webui"
    for page in PAGES:
        if not (dist / page).is_file():
            raise WebUIError(f"{dist / page} is missing; build the browser pages first (npm run ui:build)")
    target = src / "chrome/browser/resources/kite"
    if target.exists():
        shutil.rmtree(target)
    (target / "dist").mkdir(parents=True)
    for page in PAGES:
        shutil.copyfile(dist / page, target / "dist" / page)
    shutil.copytree(dist / "assets", target / "dist/assets")
    files = sorted(p.relative_to(target / "dist").as_posix() for p in (target / "dist").rglob("*") if p.is_file())
    listing = "\n".join(f'    "{name}",' for name in files)
    write(target / "BUILD.gn", BUILD_GN.format(prefix=PREFIX, files=listing))
    return len(files)


def register_resources(src):
    replace_once(
        src / "tools/gritsettings/resource_ids.spec",
        '  # END "everything else" section.',
        RESOURCE_IDS + '  # END "everything else" section.',
    )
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
    ui = folder / "new_tab_page_third_party_ui.cc"
    replace_once(
        ui,
        '#include "chrome/grit/new_tab_page_third_party_resources_map.h"\n',
        '#include "chrome/grit/new_tab_page_third_party_resources_map.h"\n'
        f'#include "chrome/grit/{PREFIX}_resources.h"\n'
        f'#include "chrome/grit/{PREFIX}_resources_map.h"\n'
        '#include "services/network/public/mojom/content_security_policy.mojom.h"\n',
    )
    replace_once(ui, NTP_SOURCE, KITE_SOURCE)


def apply(src, kite):
    count = copy_pages(src, kite)
    register_resources(src)
    serve_on_new_tab_page(src)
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
