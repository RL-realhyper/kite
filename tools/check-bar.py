import sys
from pathlib import Path

from PIL import Image

shots = Path(sys.argv[1])
problems = []


def light(colour):
    return sum(colour) / 3


def apart(one, two):
    return sum(abs(a - b) for a, b in zip(one, two))


def read(name):
    picture = Image.open(shots / name).convert("RGB")
    if picture.size != (1080, 2340):
        raise SystemExit(f"{name} has another size: {picture.size}")
    return picture.load()


def black_lines(pixels):
    return [y for y in range(1800, 2207) if all(light(pixels[x, y]) < 40 for x in range(4, 1080, 40))]


home = read("01-home.png")
if black_lines(home):
    problems.append(f"black line on the home page at {black_lines(home)[:4]}")
if apart(home[4, 2100], home[4, 2005]) > 30:
    problems.append(f"strip behind the bar on the home page: {home[4, 2005]} and {home[4, 2100]}")
for name in ("04-page.png", "05-page-later.png"):
    page = read(name)
    if apart(page[150, 2045], page[150, 2012]) < 90:
        problems.append(f"no glass over the page in {name}: {page[150, 2012]} and {page[150, 2045]}")
    if apart(page[4, 2100], page[4, 2012]) > 30:
        problems.append(f"strip behind the bar in {name}")
text = "%0A".join(problems) or "no black line, no strip, glass before the first scroll"
print(f"::{'error' if problems else 'notice'} title=The bar on an ARM phone::{text}")
sys.exit(bool(problems))
