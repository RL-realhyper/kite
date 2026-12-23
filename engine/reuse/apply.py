import json
import os
import shutil
import sys
import zipfile

import edits

START = "files/"


def main():
    kept, changes = sys.argv[1:3]
    with zipfile.ZipFile(changes) as archive:
        names = [name for name in archive.namelist() if name.startswith(START)]
        for name in names:
            path = os.path.join(kept, name[len(START) :])
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with archive.open(name) as source, open(path, "wb") as target:
                shutil.copyfileobj(source, target)
        removed = json.loads(archive.read("removed.json"))
        wanted = json.loads(archive.read("edits.json")) if "edits.json" in archive.namelist() else []
    for name in removed:
        os.remove(os.path.join(kept, name))
    print(f"Swapped in {len(names)} files, removed {len(removed)} and edited {edits.make(kept, wanted)}")


main()
