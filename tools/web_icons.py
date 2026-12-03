#!/usr/bin/env python3
"""Write the browser icons and the link-preview card into public/:

    python3 tools/web_icons.py

favicon-32.png / favicon-64.png   the brass lantern on a clear ground, for browser tabs
apple-touch-icon.png, icon-192/512   the lantern on the night-blue ground, for home screens (they may not be clear)
og.jpg                             1200 x 630 card for link previews on X and elsewhere, cut from the title painting
"""
import os

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(ROOT, "public")
NIGHT = (20, 15, 36)


def lantern():
    """The lantern from the first icon sheet, trimmed to its ink."""
    im = Image.open(os.path.join(ROOT, "art-src", "ui", "icons_a.png")).convert("RGBA")
    cell = im.crop((0, 0, im.width // 4, im.height // 3))
    a = np.asarray(cell)[:, :, 3]
    ys, xs = np.nonzero(a > 24)
    return cell.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))


def square(art, size, fill, ground=None):
    """`art` centred in a `size` square, its longer side `fill` of the square."""
    s = size * fill / max(art.size)
    art = art.resize((max(1, round(art.width * s)), max(1, round(art.height * s))), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), ground + (255,) if ground else (0, 0, 0, 0))
    out.alpha_composite(art, ((size - art.width) // 2, (size - art.height) // 2))
    return out


def main():
    art = lantern()
    square(art, 32, 0.98).save(os.path.join(PUB, "favicon-32.png"))
    square(art, 64, 0.98).save(os.path.join(PUB, "favicon-64.png"))
    square(art, 180, 0.74, NIGHT).convert("RGB").save(os.path.join(PUB, "apple-touch-icon.png"))
    square(art, 192, 0.74, NIGHT).convert("RGB").save(os.path.join(PUB, "icon-192.png"))
    square(art, 512, 0.74, NIGHT).convert("RGB").save(os.path.join(PUB, "icon-512.png"))
    title = Image.open(os.path.join(ROOT, "art-src", "ui", "title_wide2.png")).convert("RGB")
    h = round(title.width * 630 / 1200)
    y0 = (title.height - h) // 2
    title.crop((0, y0, title.width, y0 + h)).resize((1200, 630), Image.LANCZOS).save(os.path.join(PUB, "og.jpg"), quality=88, optimize=True, progressive=True)
    for f in ("favicon-32.png", "favicon-64.png", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "og.jpg"):
        print(f, os.path.getsize(os.path.join(PUB, f)) // 1024, "KB")


if __name__ == "__main__":
    main()
