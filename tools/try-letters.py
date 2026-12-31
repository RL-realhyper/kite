import io
import json
import math
import sys
import zipfile
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageOps, ImageStat, UnidentifiedImageError

BIG = 120
WEIGHTS = (400, 500, 600, 700)
CLOSE = 0.2
SURE = 0.02


def set_weight(font, weight):
    try:
        axes = font.get_variation_axes()
    except OSError:
        return False
    values = [min(max(weight, axis["minimum"]), axis["maximum"]) if b"eight" in axis["name"] else axis["default"] for axis in axes]
    font.set_variation_by_axes(values)
    return True


def candidates(app, phone_font):
    sources = [("Android", Path(phone_font).read_bytes())] if Path(phone_font).is_file() else []
    with zipfile.ZipFile(app) as archive:
        sources += [("Kite", archive.read(name)) for name in archive.namelist() if name.endswith((".ttf", ".otf"))]
    found = {}
    for owner, data in sources:
        for weight in WEIGHTS:
            font = ImageFont.truetype(io.BytesIO(data), BIG)
            family = font.getname()[0]
            moves = set_weight(font, weight)
            found[(owner, family, weight if moves else 0)] = font
    return found


def ink(picture):
    grey = ImageOps.grayscale(picture)
    histogram = grey.histogram()
    paper = histogram.index(max(histogram))
    marks = ImageChops.difference(grey, Image.new("L", grey.size, paper))
    strongest = marks.getextrema()[1]
    if strongest < 50:
        return None
    marks = marks.point(lambda value: min(255, value * 255 // strongest))
    box = marks.point(lambda value: 255 if value > 90 else 0).getbbox()
    return marks.crop(box) if box else None


def drawn(font, text):
    left, top, right, bottom = font.getbbox(text)
    canvas = Image.new("L", (right - left + 20, bottom - top + 20), 0)
    ImageDraw.Draw(canvas).text((10 - left, 10 - top), text, font=font, fill=255)
    return canvas.crop(canvas.getbbox())


def distance(seen, font, text):
    wanted = drawn(font, text)
    stretch = abs(math.log((seen.width / seen.height) / (wanted.width / wanted.height)))
    same_size = wanted.resize(seen.size, Image.LANCZOS)
    return ImageStat.Stat(ImageChops.difference(seen, same_size)).mean[0] / 255 + 1.5 * stretch


def opened(path):
    try:
        return Image.open(path).convert("RGB")
    except UnidentifiedImageError:
        print(f"{path.name} is empty, because Android keeps private tabs out of pictures")
        return None


def main():
    folder, app, phone_font = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
    fonts = candidates(app, phone_font)
    asked = json.loads((folder / "letters.json").read_text(encoding="utf-8"))
    pictures = {}
    owners = {}
    seen_texts = set()
    for item in asked:
        key = (item["picture"].split("-")[0], item["text"])
        if key in seen_texts:
            continue
        seen_texts.add(key)
        if item["picture"] not in pictures:
            pictures[item["picture"]] = opened(folder / item["picture"])
        if pictures[item["picture"]] is None:
            continue
        left, top, right, bottom = item["box"]
        if right - left < 40 or not 18 <= bottom - top <= 260:
            continue
        marks = ink(pictures[item["picture"]].crop((left, top, right, bottom)))
        if marks is None or marks.height < 14:
            continue
        ranks = sorted((distance(marks, font, item["text"]), name) for name, font in fonts.items())
        best, owner = ranks[0][0], ranks[0][1][0]
        other = next((score for score, name in ranks if name[0] != owner), 9)
        if best > CLOSE or other - best < SURE:
            continue
        owners.setdefault(owner, []).append(f"{item['text']} ({item['picture'].removesuffix('.png')})")
    kite, android = owners.get("Kite", []), owners.get("Android", [])
    lines = [f"{len(kite)} texts in Kite's letters, {len(android)} in Android's"]
    if android:
        lines.append("Android's: " + " · ".join(android[:60]))
    if kite:
        lines.append("Kite's: " + " · ".join(kite[:40]))
    answer = "\n".join(lines)
    (folder / "letters.txt").write_text(answer + "\n", encoding="utf-8")
    escaped = answer.replace("%", "%25").replace("\n", "%0A")
    print(f"::notice title=The letters {folder.name}::{escaped}")


main()
