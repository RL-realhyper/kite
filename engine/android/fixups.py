import sys
from pathlib import Path


class FixupError(Exception):
    pass


ANDROID_SB_TARGET = '"//chrome/browser/ui/android/safe_browsing:safe_browsing"'


def circular_includes_on_android(src):
    path = src / "chrome/browser/safe_browsing/BUILD.gn"
    text = path.read_text(encoding="utf-8")
    addition = f"    allow_circular_includes_from +=\n        [ {ANDROID_SB_TARGET} ]"
    guarded = (
        "    if (defined(allow_circular_includes_from)) {\n"
        f"      allow_circular_includes_from += [ {ANDROID_SB_TARGET} ]\n"
        "    } else {\n"
        f"      allow_circular_includes_from = [ {ANDROID_SB_TARGET} ]\n"
        "    }"
    )
    if guarded in text:
        return "already guarded"
    if text.count(addition) != 1:
        raise FixupError("chrome/browser/safe_browsing/BUILD.gn changed; review the Android circular include fix-up")
    path.write_text(text.replace(addition, guarded, 1), encoding="utf-8")
    return "guarded the Android circular include list, which the safe browsing removal patches leave undefined"


FIXUPS = [circular_includes_on_android]


def main():
    if len(sys.argv) != 2:
        print("usage: fixups.py <chromium src>", file=sys.stderr)
        return 2
    src = Path(sys.argv[1])
    try:
        for fixup in FIXUPS:
            print(f"{fixup.__name__}: {fixup(src)}")
    except FixupError as error:
        print(f"::error title=Android fix-up::{error}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
