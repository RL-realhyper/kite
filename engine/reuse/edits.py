import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import textfiles


def restyle(source, pattern, before, after):
    pages = [path for path in sorted(source.glob(pattern)) if before in textfiles.read(path)]
    for path in pages:
        textfiles.write(path, textfiles.read(path).replace(before, after))
    return len(pages)


def make(source, edits):
    made = 0
    for name, before, after in edits:
        if "*" in name:
            made += restyle(Path(source), name, before, after)
            continue
        path = Path(source) / name
        text = textfiles.read(path)
        if after in text and (before in after or before not in text):
            continue
        if text.count(before) != 1:
            sys.exit(f"::error title=Small fix does not fit::{name} has the line {text.count(before)} times")
        textfiles.write(path, text.replace(before, after))
        made += 1
    return made
