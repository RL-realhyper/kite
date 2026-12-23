import json
import sys
import zipfile
from pathlib import Path

KITE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(KITE / "engine"))

import kite_icons
import kite_look
import textfiles


def drawings():
    wanted = {f"{target}.icon": name for name, targets in kite_icons.ICONS.items() for target in targets}
    wanted |= {f"chrome/app/vector_icons/{name}.icon": drawing for name, drawing in kite_look.DRAWN_ICONS.items()}
    return {path: kite_icons.convert(textfiles.read(KITE / "assets/icons" / f"{name}.svg")) for path, name in wanted.items()}


def main():
    target = Path(sys.argv[1])
    files = drawings()
    if target.suffix == ".zip":
        with zipfile.ZipFile(target, "w") as archive:
            for path, text in files.items():
                archive.writestr(f"files/{path}", text)
            archive.writestr("removed.json", json.dumps([]))
        print(f"Packed {len(files)} icons")
        return
    changed = [path for path, text in files.items() if textfiles.read(target / path) != text]
    for path in changed:
        textfiles.write(target / path, files[path])
    print(f"Redrew {len(changed)} icons: {', '.join(changed) or 'none needed it'}")


main()
