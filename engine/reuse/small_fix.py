import json
import sys
import zipfile
from pathlib import Path

KITE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(KITE / "engine"))

import kite_colors
import kite_dialogs
import kite_extensions
import kite_features
import kite_glass
import kite_icons
import kite_look
import kite_pages
import kite_sidebar
import kite_tabs
import kite_translate
import kite_updates
import kite_version_page
import textfiles

import edits


CODE = {
    "chrome/browser/kite/kite_menu_rows.cc": "engine/kite/native/kite_menu_rows.cc",
    "chrome/browser/kite/kite_panel.cc": "engine/kite/native/kite_panel.cc",
    "chrome/browser/kite/kite_popover.cc": "engine/kite/native/kite_popover.cc",
    "chrome/browser/kite/page_motion.cc": "engine/kite/native/page_motion.cc",
    "chrome/browser/kite/page_motion.h": "engine/kite/native/page_motion.h",
    "chrome/browser/kite/toolbar_buttons.cc": "engine/kite/native/toolbar_buttons.cc",
    "chrome/browser/kite/toolbar_buttons.h": "engine/kite/native/toolbar_buttons.h",
    "content/browser/webui/kite_page_look.h": "engine/kite/native/page_look.h",
    "ui/views/kite_glass.cc": "engine/kite/views/kite_glass.cc",
    "ui/views/kite_tab_motion.cc": "engine/kite/views/kite_tab_motion.cc",
    "ui/views/kite_tab_motion.h": "engine/kite/views/kite_tab_motion.h",
}
BUILT_PAGES = "chrome/browser/resources/kite/dist/assets"
ACCENT_BAR = "color-mix(in srgb, var(--kite-ui-accent) 55%, transparent) padding-box;"
QUIET_BAR = "color-mix(in srgb, var(--kite-theme-text-secondary) 34%, transparent) padding-box;"
HOVERED_BAR = "color-mix(in srgb, var(--kite-theme-text-secondary) 62%, transparent)"
PAGE_EDITS = [
    [f"{BUILT_PAGES}/*.{kind}", before, after]
    for kind, before, after in (
        ("css", "var(--kite-theme-accent-halo) 22%", "var(--kite-theme-accent-blush) 22%"),
        ("css", "::-webkit-scrollbar{width:12px;height:12px}", "::-webkit-scrollbar{width:10px;height:10px}"),
        ("css", f"background:{ACCENT_BAR}border:3.5px", f"background:{QUIET_BAR}border:3px"),
        ("css", "background-color:var(--kite-ui-accent);border-width:2.5px", f"background-color:{HOVERED_BAR};border-width:2px"),
        ("css", "html,body{min-height:100%;margin:0}body{", "html,body{min-height:100%;margin:0}html{overflow-x:hidden}body{"),
        ("css", "html{overflow-x:hidden}body{", "html{overflow-x:hidden}html:root[data-theme=oled] body{background:var(--kite-theme-bg-canvas)}body{"),
        ("js", "::-webkit-scrollbar { width: 12px; height: 12px; }", "::-webkit-scrollbar { width: 10px; height: 10px; }"),
        (
            "js",
            f"border: 3.5px solid transparent; border-radius: 999px; background: {ACCENT_BAR}",
            f"border: 3px solid transparent; border-radius: 999px; background: {QUIET_BAR}",
        ),
        ("js", "{ border-width: 2.5px; background-color: var(--kite-ui-accent); }", f"{{ border-width: 2px; background-color: {HOVERED_BAR}; }}"),
        ("js", ".panel { width: min(1080px, 100%);", ".panel { box-sizing: border-box; width: min(1168px, 100%);"),
        ("js", "width: min(600px, 100%); } kite-welcome-preview", "width: min(660px, 100%); } kite-welcome-preview"),
    )
]
EDITS = [
    [kite_features.RESTORE_NOTICE, kite_features.RESTORE_NOTICE_ON, kite_features.RESTORE_NOTICE_OFF],
    [kite_features.GEMINI, kite_features.GEMINI_ON, kite_features.GEMINI_OFF],
    kite_look.EXTENSIONS_BUTTON,
    [kite_dialogs.DIY_PAGE, kite_dialogs.DIY_WORDS, kite_dialogs.DIY_TITLE],
    *kite_look.TOOLTIP_EDITS,
    *kite_look.SOFT_EDITS,
    *kite_colors.suggestion_edits(KITE),
    *kite_colors.soft_edits(KITE),
    *kite_glass.SMALL_FIX,
    *kite_tabs.BUILD_EDITS,
    *kite_tabs.EDITS,
    *kite_pages.small_fix(KITE),
    *kite_translate.BUBBLE_EDITS,
    *kite_extensions.SMALL_FIX,
    *kite_version_page.OWN_NUMBER,
    kite_updates.SMALL_FIX,
    *kite_sidebar.UPGRADES,
    *kite_sidebar.EDITS,
    *PAGE_EDITS,
]


def drawings():
    wanted = {f"{target}.icon": name for name, targets in kite_icons.ICONS.items() for target in targets}
    wanted |= {f"chrome/app/vector_icons/{name}.icon": drawing for name, drawing in kite_look.DRAWN_ICONS.items()}
    return {path: kite_icons.convert(textfiles.read(KITE / "assets/icons" / f"{name}.svg")) for path, name in wanted.items()}


def code():
    return {path: textfiles.read(KITE / ours) for path, ours in CODE.items()}


def main():
    target = Path(sys.argv[1])
    files = drawings() | code()
    if target.suffix == ".zip":
        with zipfile.ZipFile(target, "w") as archive:
            for path, text in files.items():
                archive.writestr(f"files/{path}", text)
            archive.writestr("removed.json", json.dumps([]))
            archive.writestr("edits.json", json.dumps(EDITS))
        print(f"Packed {len(files)} files and {len(EDITS)} edits")
        return
    changed = [path for path, text in files.items() if not (target / path).is_file() or textfiles.read(target / path) != text]
    for path in changed:
        textfiles.write(target / path, files[path])
    print(f"Replaced {len(changed)} files: {', '.join(changed) or 'none needed it'}")
    print(f"Edited {edits.make(target, EDITS)} files")


main()
