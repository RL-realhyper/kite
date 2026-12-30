import os
import sys

MOST_CHANGES = 12000
LEFT_ALONE = (
    "out/",
    "uc_staging/",
    "content/test/data/",
    "buildtools/",
    "rustup/",
    "crubit/",
    "third_party/rust-toolchain",
    "third_party/llvm-build/",
    "third_party/node/",
    "third_party/ninja/",
    "third_party/dawn/tools/golang/",
    "third_party/devtools-frontend/src/node_modules/esbuild",
    "third_party/devtools-frontend/src/third_party/esbuild",
)
NOT_SOURCE = {".git", "__pycache__", ".cipd"}


def is_source(name):
    return not name.startswith(LEFT_ALONE) and not name.endswith(".pyc") and NOT_SOURCE.isdisjoint(name.split("/"))


def source_files(root):
    waiting = [""]
    while waiting:
        folder = waiting.pop()
        with os.scandir(os.path.join(root, folder)) as entries:
            for entry in entries:
                name = f"{folder}{entry.name}"
                if entry.is_dir(follow_symlinks=False):
                    if is_source(f"{name}/"):
                        waiting.append(f"{name}/")
                elif is_source(name):
                    yield name, entry


def was_kites(name):
    return "kite" in name.lower() and is_source(name)


def report(changed, removed):
    folders = {}
    for name in changed:
        folder = "/".join(name.split("/")[:3])
        folders[folder] = folders.get(folder, 0) + 1
    most = ", ".join(f"{folder} {count}" for folder, count in sorted(folders.items(), key=lambda item: -item[1])[:25])
    if len(changed) > MOST_CHANGES:
        print(f"::error title=Too much changed to reuse the earlier build::{len(changed)} source files differ: {most}")
        sys.exit(1)
    print(f"::notice title=Reusing the earlier build::{len(changed)} source files changed and {len(removed)} are gone: {most}")
