import py_compile
import sys
from pathlib import Path

NATIVE_PLATFORM = "GetHostSysrootPlatform()"

EDITS = {
    "tools/rust/build_rust.py": [
        ("    GetHostSysrootPlatform,\n", "    GetHostSysrootPlatform,\n    GitCherryPick,\n"),
        ('replace("amd64", GetHostSysrootPlatform()}', 'replace("amd64", GetHostSysrootPlatform())}'),
        ("        return 'x86_64-unknown-linux-gnu'\n", "        return f'{platform.machine()}-unknown-linux-gnu'\n"),
        (
            "        '--disable-asserts',\n        '--no-tools',\n",
            "        '--disable-asserts',\n        '--use-system-cmake',\n        '--host-cc=clang',\n"
            "        '--host-cxx=clang++',\n        '--no-tools',\n",
        ),
        ("DownloadDebianSysroot('amd64', args.skip_checkout)", f"DownloadDebianSysroot({NATIVE_PLATFORM}, args.skip_checkout)"),
    ],
    "tools/rust/host_tools.py": [
        ("from build import DownloadDebianSysroot, RunCommand\n", "from build import DownloadDebianSysroot, GetHostSysrootPlatform, RunCommand\n"),
        ("DownloadDebianSysroot('amd64', skip_download=True)", f"DownloadDebianSysroot({NATIVE_PLATFORM}, skip_download=True)"),
    ],
    "tools/rust/build_bindgen.py": [
        ("    'header_issue_753_h',\n", "    'header_issue_753_h',\n    'test_wrap_static_fns',\n"),
        ('replace("amd64", GetHostSysrootPlatform()}', 'replace("amd64", GetHostSysrootPlatform())}'),
    ],
}


def repair(path, edits):
    text = path.read_text(encoding="utf-8")
    for old, new in edits:
        if new in text:
            continue
        if text.count(old) != 1:
            raise SystemExit(f"::error title=ARM toolchain fix-up::{path.name} changed; review: {old.strip()[:70]}")
        text = text.replace(old, new, 1)
    path.write_text(text, encoding="utf-8", newline="\n")
    py_compile.compile(str(path), doraise=True)


def main():
    src = Path(sys.argv[1])
    for name, edits in EDITS.items():
        repair(src / name, edits)
    print("ARM toolchain scripts repaired")


main()
