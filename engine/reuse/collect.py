import json
import os
import sys
import traceback
import zipfile
import zlib
from concurrent.futures import ThreadPoolExecutor

import trees

ROOT = "src/"
BLOCK = 1 << 20


def checksum(path):
    value = 0
    with open(path, "rb") as file:
        while block := file.read(BLOCK):
            value = zlib.crc32(block, value)
    return value


def main():
    fresh, earlier, target = sys.argv[1:4]
    with zipfile.ZipFile(earlier) as archive:
        kept = {item.filename[len(ROOT) :]: (item.file_size, item.CRC) for item in archive.infolist() if not item.is_dir() and item.filename.startswith(ROOT)}
    if not kept:
        sys.exit("::error title=Nothing to reuse::The earlier build tree has no source.")
    files = [name for name, entry in trees.source_files(fresh) if not entry.is_symlink() and os.path.isfile(entry.path)]

    def differs(name):
        path = os.path.join(fresh, name)
        known = kept.get(name)
        return known is None or known[0] != os.path.getsize(path) or known[1] != checksum(path)

    with ThreadPoolExecutor(8) as pool:
        changed = [name for name, different in zip(files, pool.map(differs, files)) if different]
    present = set(files)
    removed = [name for name in kept if trees.was_kites(name) and name not in present]
    trees.report(changed, removed)
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, allowZip64=True) as archive:
        archive.writestr("removed.json", json.dumps(removed))
        for name in changed:
            archive.write(os.path.join(fresh, name), f"files/{name}")
    print(f"Packed {len(changed)} files: {os.path.getsize(target)} bytes")


try:
    main()
except Exception:
    problem = traceback.format_exc().replace("%", "%25").replace("\n", "%0A")
    print(f"::error title=Could not collect the changed source::{problem}")
    sys.exit(1)
