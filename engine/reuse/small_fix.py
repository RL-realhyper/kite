import json
import sys
import zipfile
from pathlib import Path

KITE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(KITE / "engine"))

import kite_features
import kite_icons
import kite_look
import textfiles

import edits


CODE = ["toolbar_buttons.cc"]
EDITS = [
    [kite_features.RESTORE_NOTICE, kite_features.RESTORE_NOTICE_ON, kite_features.RESTORE_NOTICE_OFF],
    [kite_features.GEMINI, kite_features.GEMINI_ON, kite_features.GEMINI_OFF],
    *kite_look.TOOLTIP_EDITS,
    ["chrome/browser/resources/kite/dist/assets/*.css", "var(--kite-theme-accent-halo) 22%", "var(--kite-theme-accent-blush) 22%"],
]


def drawings():
    wanted = {f"{target}.icon": name for name, targets in kite_icons.ICONS.items() for target in targets}
    wanted |= {f"chrome/app/vector_icons/{name}.icon": drawing for name, drawing in kite_look.DRAWN_ICONS.items()}
    return {path: kite_icons.convert(textfiles.read(KITE / "assets/icons" / f"{name}.svg")) for path, name in wanted.items()}


def code():
    return {f"{kite_features.NATIVE_FILES[name]}/{name}": textfiles.read(KITE / "engine/kite/native" / name) for name in CODE}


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
    changed = [path for path, text in files.items() if textfiles.read(target / path) != text]
    for path in changed:
        textfiles.write(target / path, files[path])
    print(f"Replaced {len(changed)} files: {', '.join(changed) or 'none needed it'}")
    print(f"Edited {edits.make(target, EDITS)} files")


main()
