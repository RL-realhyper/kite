import re
import xml.etree.ElementTree as ElementTree

import kite_features as features

ICONS = {
    "back": ["components/vector_icons/back_arrow_chrome_refresh_old"],
    "forward": ["components/vector_icons/forward_arrow_chrome_refresh_old"],
    "reload": ["components/vector_icons/reload_chrome_refresh_old"],
    "close": ["chrome/app/vector_icons/navigate_stop_chrome_refresh_old"],
    "more": ["chrome/app/vector_icons/browser_tools_chrome_refresh_old"],
    "home": ["chrome/app/vector_icons/navigate_home_chrome_refresh_old"],
    "plus": ["components/vector_icons/add_old"],
    "extensions": ["components/vector_icons/extension_chrome_refresh_old"],
    "search": ["components/vector_icons/search_chrome_refresh_old"],
    "downloads": [
        "chrome/app/vector_icons/download_toolbar_button_chrome_refresh_old",
        "chrome/app/vector_icons/download_in_progress_chrome_refresh_old",
    ],
    "bookmark-add": ["components/omnibox/browser/vector_icons/star_chrome_refresh_old"],
    "lock": ["components/omnibox/browser/vector_icons/secure_page_info_chrome_refresh_old"],
    "chevron-down": ["chrome/app/vector_icons/tab_search_tab_strip_old"],
    "cloud": ["chrome/app/vector_icons/crashed_tab_old", "chrome/app/vector_icons/sad_tab"],
    "translate": ["components/vector_icons/g_translate", "chrome/app/vector_icons/g_translate"],
}

COMMANDS = {
    "M": ("MOVE_TO", 2),
    "L": ("LINE_TO", 2),
    "H": ("H_LINE_TO", 1),
    "V": ("V_LINE_TO", 1),
    "C": ("CUBIC_TO", 6),
    "S": ("CUBIC_TO_SHORTHAND", 4),
    "Q": ("QUADRATIC_TO", 4),
    "T": ("QUADRATIC_TO_SHORTHAND", 2),
    "A": ("ARC_TO", 7),
}

KNOWN = set(
    "NEW_PATH STROKE MOVE_TO R_MOVE_TO ARC_TO R_ARC_TO LINE_TO R_LINE_TO H_LINE_TO R_H_LINE_TO V_LINE_TO R_V_LINE_TO "
    "CUBIC_TO R_CUBIC_TO CUBIC_TO_SHORTHAND QUADRATIC_TO R_QUADRATIC_TO QUADRATIC_TO_SHORTHAND R_QUADRATIC_TO_SHORTHAND "
    "CIRCLE OVAL ROUND_RECT CLOSE CANVAS_DIMENSIONS".split()
)

NUMBER = re.compile(r"[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?")


class IconError(Exception):
    pass


def number(value):
    text = f"{float(value):.3f}".rstrip("0").rstrip(".")
    return "0" if text in ("-0", "") else f"{text}f" if "." in text else text


def read_numbers(text, count):
    values, at = [], 0
    while True:
        while at < len(text) and text[at] in " ,\t\n":
            at += 1
        if at >= len(text):
            break
        if count == 7 and len(values) % 7 in (3, 4):
            values.append(text[at])
            at += 1
            continue
        found = NUMBER.match(text, at)
        if not found:
            raise IconError(f"cannot read {text[at:at + 12]!r}")
        values.append(found.group())
        at = found.end()
    if not values or len(values) % count:
        raise IconError(f"wrong number of values in {text!r}")
    return [values[i:i + count] for i in range(0, len(values), count)]


def next_handle(command, values):
    if command not in "CcSs":
        return [0, 0]
    x2, y2, x, y = map(float, values[-4:])
    return [x - x2, y - y2]


def path_lines(data):
    lines = []
    handle = [0, 0]
    for command, rest in re.findall(r"([A-Za-z])([^A-Za-z]*)", data):
        if command in "Zz":
            lines.append("CLOSE")
            handle = [0, 0]
            continue
        if command.upper() not in COMMANDS:
            raise IconError(f"unknown path command {command}")
        name, count = COMMANDS[command.upper()]
        for index, values in enumerate(read_numbers(rest, count)):
            used = "LINE_TO" if command in "Mm" and index else name
            prefix = "R_" if command.islower() else ""
            drawn = values
            if command == "s":
                used, drawn = "CUBIC_TO", [*handle, *values]
            handle = next_handle(command, values)
            lines.append(", ".join([prefix + used, *map(number, drawn)]))
    return lines


def shape_lines(shape, style):
    tag = shape.tag.rsplit("}", 1)[-1]
    get = lambda name, default="0": shape.get(name, default)
    if tag == "path":
        lines = path_lines(get("d"))
    elif tag == "circle":
        lines = [f"CIRCLE, {number(get('cx'))}, {number(get('cy'))}, {number(get('r'))}"]
    elif tag == "ellipse":
        lines = [f"OVAL, {', '.join(number(get(name)) for name in ('cx', 'cy', 'rx', 'ry'))}"]
    elif tag == "rect":
        lines = [f"ROUND_RECT, {', '.join(number(get(name)) for name in ('x', 'y', 'width', 'height'))}, {number(get('rx'))}"]
    else:
        raise IconError(f"cannot convert <{tag}>")
    stroke = shape.get("stroke", style["stroke"])
    if stroke == "none":
        return lines
    return [f"STROKE, {number(shape.get('stroke-width', style['width']))}", *lines]


def convert(svg):
    root = ElementTree.fromstring(svg)
    if root.get("viewBox") != "0 0 24 24":
        raise IconError("icons are drawn on a 24 by 24 grid")
    style = {"stroke": root.get("stroke", "none"), "width": root.get("stroke-width", "1.75")}
    blocks = [",\n".join(shape_lines(shape, style)) for shape in root]
    unknown = {line.split(",")[0] for block in blocks for line in block.split("\n")} - KNOWN
    if unknown:
        raise IconError(f"the engine cannot draw {', '.join(sorted(unknown))}")
    return "CANVAS_DIMENSIONS, 24,\n" + ",\nNEW_PATH,\n".join(blocks) + "\n"


def apply(src, kite):
    for name, targets in ICONS.items():
        icon = convert((kite / "assets/icons" / f"{name}.svg").read_text(encoding="utf-8"))
        for target in targets:
            path = src / f"{target}.icon"
            features.read(path)
            features.write(path, icon)
