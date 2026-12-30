import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from textfiles import read, write

CHROME = re.compile(r"\b(?:Google )?Chrome(?!OS|book|cast|driver|Vox|\s+(?:OS|Web Store|Enterprise|Root Store|Remote Desktop|for Testing)\b)")
PRIVATE = re.compile(r"(>\s*|[.!?]\s+)?(\b[Aa]n )?\bIncognito ([Tt]ab|[Ww]indow)(s?)\b")
GOOGLE_COPYRIGHT = re.compile(r"(Copyright <ph name=\"year\"[^>]*(?:/>|>[^<]*<ex>[^<]*</ex></ph>) )Google LLC\b", re.I)
MESSAGE = re.compile(r"(<message [^>]*>)(.*?)(</message>)", re.S)
PRIVATE_WORDS = [
    (re.compile(r"\b(Open in )Incognito \w+ tab\b"), r"\1a private tab"),
    (re.compile(r"\b(Open in )Incognito (?!mode\b)\w+\b"), r"\1private mode"),
    (re.compile(r"\b\w+ Incognito(?=\s*$)"), lambda match: re.sub("Incognito", "private tabs", match[0])),
    (re.compile(r"\bIncognito sessions\b"), "private tabs"),
    (re.compile(r"\b(in|of|to|outside|voice,) Incognito\b(?=[.,?]|\s*$)"), r"\1 private tabs"),
    (re.compile(r"(^\s*|[.!?]\s+)Incognito is\b"), r"\1Private mode is"),
    (re.compile(r"(^\s*|[.!?]\s+)Incognito\b"), r"\1Private"),
    (re.compile(r"\b[Ii]ncognito\b"), "private"),
]
ANDROID_TABLES = ["chrome/android", "chrome/browser", "components", "ui/android"]
NAME = re.compile(r"\bChromium\b(?!\s+(?:Authors|OS\b|open[\s-]+source|[Pp]roject|Embedded))")
STRING_TABLES = [
    "chrome/app/chromium_strings.grd",
    "components/components_chromium_strings.grd",
    "components/components_strings.grd",
    "chrome/browser/ui/android/strings/android_chromium_strings.grd",
    "chrome/app/generated_resources.grd",
    "extensions/strings/extensions_strings.grd",
]
TABLES_NAMING_CHROME = {
    "components/components_strings.grd",
    "chrome/app/generated_resources.grd",
    "extensions/strings/extensions_strings.grd",
}
TRANSLATION = re.compile(r'(<translation id=")(\d+)(">)(.*?)(</translation>)', re.S)
TRANSLATION_FILE = re.compile(r'<file path="([^"]+\.xtb)"')
PART_FILE = re.compile(r'<part file="([^"]+)"')


class StringsError(Exception):
    pass


def rename(text, product):
    return NAME.sub(product, text)


def rename_browser(text, product):
    return CHROME.sub(product, rename(text, product))


def private(match):
    start, article, thing, plural = match.groups()
    word = "Private" if start is not None and not article else "private"
    article = "" if not article else article.replace("n ", " ")
    return f"{start or ''}{article}{word} {thing.lower()}{plural}"


def rename_android(text, product):
    text = GOOGLE_COPYRIGHT.sub(rf"\1The {product} Authors and The Chromium Authors", text)
    return PRIVATE.sub(private, rename_browser(text, product))


def name_private_tabs(message):
    text = message[2]
    for pattern, words in PRIVATE_WORDS:
        text = pattern.sub(words, text)
    return message[1] + text + message[3]


def rename_android_source(text, product):
    return MESSAGE.sub(name_private_tabs, rename_android(text, product))


def android_tables(src):
    for root in ANDROID_TABLES:
        for folder, _, names in os.walk(src / root):
            relative = Path(folder).relative_to(src).as_posix()
            if "android" not in relative or "webapk" in relative or "/test" in relative:
                continue
            for name in sorted(names):
                if name.endswith(".grd"):
                    yield f"{relative}/{name}"


def grit_modules(src):
    sys.path.insert(0, str(src / "tools/grit"))
    from grit import grd_reader
    return grd_reader


KNOWN = {"os", "defs", "pp_ifdef", "pp_if", "and", "or", "not", "in", "True", "False"}
CONDITION = re.compile(r'expr="([^"]*)"')
IDENTIFIER = re.compile(r"\b[A-Za-z_][A-Za-z0-9_]*\b")


def conditions(texts):
    names = set()
    for text in texts:
        for expr in CONDITION.findall(text):
            for name in IDENTIFIER.findall(expr.replace("&quot;", "\"")):
                if name not in KNOWN and not name.startswith("is_"):
                    names.add(name)
    return {name: False for name in names}


def message_ids(grd_reader, path, defines):
    root = grd_reader.Parse(str(path), debug=False, defines=defines, target_platform="linux")
    ids = []
    for node in root.Preorder():
        if node.name == "message" and node.clique is not None:
            ids.append((node.attrs.get("name"), node.clique.GetMessage().GetId()))
    return ids


def with_parts(grd):
    texts = {}
    waiting = [grd]
    while waiting:
        path = waiting.pop(0)
        if path in texts or not path.is_file():
            continue
        texts[path] = read(path)
        waiting += [path.parent / part for part in PART_FILE.findall(texts[path])]
    return texts


def rebrand_table(src, grd_reader, relative, product, rename=rename, rename_source=None):
    rename_source = rename_source or rename
    grd = src / relative
    if not grd.is_file():
        if relative == STRING_TABLES[0]:
            raise StringsError(f"missing {relative}")
        return 0, 0
    original = read(grd)
    texts = with_parts(grd)
    if all(rename_source(text, product) == text for text in texts.values()):
        return 0, 0
    defines = conditions(texts.values())
    before = message_ids(grd_reader, grd, defines)
    for path, text in texts.items():
        write(path, rename_source(text, product))
    after = message_ids(grd_reader, grd, defines)
    if [n for n, _ in before] != [n for n, _ in after]:
        for path, text in texts.items():
            write(path, text)
        raise StringsError(f"{relative}: message list changed while renaming")
    moved = {old: new for (_, old), (_, new) in zip(before, after) if old != new}
    translations = 0
    for xtb_path in TRANSLATION_FILE.findall(original):
        xtb = grd.parent / xtb_path
        if not xtb.is_file():
            continue
        text = read(xtb)
        taken = {match.group(2) for match in TRANSLATION.finditer(text) if match.group(2) not in moved}

        def move(match):
            ident = moved.get(match.group(2), match.group(2))
            if match.group(2) in moved:
                if ident in taken:
                    return ""
                taken.add(ident)
            return f"{match.group(1)}{ident}{match.group(3)}{rename(match.group(4), product)}{match.group(5)}"

        updated = TRANSLATION.sub(move, text)
        if updated != text:
            write(xtb, updated)
            translations += 1
    return len(moved), translations


def rebrand_strings(src, product):
    grd_reader = grit_modules(src)
    report = []
    for relative in STRING_TABLES:
        naming = rename_browser if relative in TABLES_NAMING_CHROME else rename
        messages, files = rebrand_table(src, grd_reader, relative, product, naming)
        report.append(f"{relative}: {messages} messages renamed, {files} translation files updated")
    return report


def rebrand_android(src, product):
    grd_reader = grit_modules(src)
    total = 0
    for relative in android_tables(src):
        total += rebrand_table(src, grd_reader, relative, product, rename_android, rename_android_source)[0]
    return total


def main():
    if len(sys.argv) != 3:
        print("usage: strings.py <chromium src> <product name>", file=sys.stderr)
        return 2
    try:
        for line in rebrand_strings(Path(sys.argv[1]), sys.argv[2]):
            print(line)
    except StringsError as error:
        print(f"::error title=Kite strings::{error}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
