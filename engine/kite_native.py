import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import kite_colors


class NativeError(Exception):
    pass


def read(path):
    with open(path, encoding="utf-8", newline="") as handle:
        return handle.read()


def write(path, text):
    with open(path, "w", encoding="utf-8", newline="") as handle:
        handle.write(text)


def replace_once(path, old, new):
    text = read(path)
    if new in text:
        return
    if text.count(old) != 1:
        raise NativeError(f"expected text not found exactly once in {path}: {old.strip()[:80]}")
    write(path, text.replace(old, new, 1))


def cpp_string(text):
    return '"' + text.replace("\\", "\\\\").replace('"', '\\"') + '"'


def load_flags(kite):
    flags = json.loads(read(kite / "engine/flags.json"))
    seen = set()
    for flag in flags:
        for key in ("name", "feature", "title", "description", "enabled", "platforms"):
            if key not in flag:
                raise NativeError(f"flag {flag.get('name', '?')} is missing {key}")
        if not flag["feature"].startswith("kKite") or not flag["name"].startswith("kite-"):
            raise NativeError(f"flag {flag['name']} must use the kite- and kKite prefixes")
        if flag["name"] in seen:
            raise NativeError(f"flag {flag['name']} is listed twice")
        seen.add(flag["name"])
    return flags


def add_features(src, flags):
    declarations = "".join(f"BASE_DECLARE_FEATURE({flag['feature']});\n" for flag in flags)
    definitions = "".join(
        f"BASE_FEATURE({flag['feature']}, base::FEATURE_{'ENABLED' if flag['enabled'] else 'DISABLED'}_BY_DEFAULT);\n"
        for flag in flags
    )
    replace_once(
        src / "chrome/browser/browser_features.h",
        "}  // namespace features\n\n#endif  // CHROME_BROWSER_BROWSER_FEATURES_H_",
        declarations + "\n}  // namespace features\n\n#endif  // CHROME_BROWSER_BROWSER_FEATURES_H_",
    )
    replace_once(
        src / "chrome/browser/browser_features.cc",
        "}  // namespace features\n",
        definitions + "\n}  // namespace features\n",
    )


def add_flag_entries(src, flags):
    entries = "".join(
        f"    {{{cpp_string(flag['name'])}, {cpp_string(flag['title'])},\n"
        f"     {cpp_string(flag['description'] + ' Kite flag.')}, {flag['platforms']},\n"
        f"     FEATURE_VALUE_TYPE(features::{flag['feature']})}},\n"
        for flag in flags
    )
    write(src / "chrome/browser/kite_flag_entries.h", entries)
    replace_once(
        src / "chrome/browser/about_flags.cc",
        '#include "chrome/browser/ungoogled_platform_flag_entries.h"\n',
        '#include "chrome/browser/ungoogled_platform_flag_entries.h"\n#include "chrome/browser/kite_flag_entries.h"\n',
    )


def apply(src, kite):
    flags = load_flags(kite)
    add_features(src, flags)
    add_flag_entries(src, flags)
    try:
        kite_colors.apply(src, kite)
    except kite_colors.ColorError as error:
        raise NativeError(str(error)) from error
    return len(flags)


def main():
    if len(sys.argv) != 3:
        print("usage: kite_native.py <chromium src> <kite checkout>", file=sys.stderr)
        return 2
    try:
        count = apply(Path(sys.argv[1]), Path(sys.argv[2]))
    except NativeError as error:
        print(f"::error title=Kite native code::{error}")
        return 1
    print(f"Kite flags added: {count}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
