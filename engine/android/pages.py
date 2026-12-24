import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import webui


def main():
    if len(sys.argv) != 3:
        print("usage: pages.py <chromium src> <kite checkout>", file=sys.stderr)
        return 2
    src, kite = Path(sys.argv[1]), Path(sys.argv[2])
    try:
        webui.apply_android(src, kite)
        webui.style_internal_pages(src, kite)
    except webui.WebUIError as error:
        print(f"::error title=Kite pages::{error}")
        return 1
    print("Kite's pages are up to date")
    return 0


if __name__ == "__main__":
    sys.exit(main())
