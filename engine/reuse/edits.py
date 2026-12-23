import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import textfiles


def make(source, edits):
    made = 0
    for name, before, after in edits:
        path = Path(source) / name
        text = textfiles.read(path)
        if after in text and before not in text:
            continue
        if text.count(before) != 1:
            sys.exit(f"::error title=Small fix does not fit::{name} has the line {text.count(before)} times")
        textfiles.write(path, text.replace(before, after))
        made += 1
    return made
