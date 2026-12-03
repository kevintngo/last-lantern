"""Turn the chosen screenshot candidates into numbered JPEGs ready for X.  python3 tools/film/pick.py <stills dir> <out dir>

X takes images up to 5 MB; at 2560x1440 a high-quality JPEG with full colour resolution stays well inside that,
and X's own recompression starts from a clean picture.
"""
import os
import sys

from PIL import Image

# posting order: (still, chosen frame, file name)
PICKS = [
    ('ember_rain', 4, 'emberfall-ember-rain-on-the-grand-snuffer'),
    ('starfall_build', 75, 'starfall-observatory-building-a-storm-spire'),
    ('barleymow', 60, 'marigold-baron-barleymow-meets-the-guards'),
    ('greatgloom', 44, 'starfall-the-great-gloom-under-ember-rain'),
    ('bale', 40, 'marigold-the-harvest-bale'),
    ('muckmaw', 80, 'mosswater-old-muckmaw-in-the-lightning'),
    ('hexer', 15, 'mosswater-a-hexer-and-the-damplings'),
    ('icewall', 40, 'frostspire-the-ice-wall'),
    ('yeti', 10, 'frostspire-the-hoarfrost-yeti'),
    ('ferry', 10, 'saltwind-the-harbour-ferry'),
    ('dowse', 10, 'saltwind-captain-dowse'),
    ('dune_rain', 4, 'dunehold-ember-rain-on-the-colossus'),
    ('colossus', 45, 'dunehold-the-dune-colossus'),
    ('vents', 36, 'kilnrock-the-great-bellows'),
    ('furnaceking', 60, 'kilnrock-the-furnace-king'),
    ('snuffers', 20, 'emberfall-snuffers-on-the-march'),
    ('emberfall_wide', 50, 'emberfall-pass'),
    ('saltwind_wide', 50, 'saltwind-quay'),
    ('select', 39, 'eight-lands-to-defend'),
    ('title', 39, 'the-last-lantern'),
]
LIMIT = 5 * 1024 * 1024


def main():
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    for i, (still, frame, name) in enumerate(PICKS, 1):
        im = Image.open(os.path.join(src, still, f'{frame:04d}.png')).convert('RGB')
        path = os.path.join(out, f'{i:02d}-{name}.jpg')
        for q in (94, 92, 90, 88, 85):
            im.save(path, quality=q, subsampling=0, optimize=True, progressive=True)
            if os.path.getsize(path) <= LIMIT:
                break
        print(f'{os.path.basename(path):60s} {im.size[0]}x{im.size[1]}  q{q}  {os.path.getsize(path) / 1e6:.2f} MB')


if __name__ == '__main__':
    main()
