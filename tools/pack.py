#!/usr/bin/env python3
"""Turn the drawn source art (art-src/) into what the game loads (public/assets/ + src/data/atlas.json).

    python3 pack.py [maps] [chars] [fx] [towers] [props] [ui]     (no arguments = everything)

Every drawing is scaled so that one atlas pixel is one map pixel times `res`, trimmed, anchored (feet / base /
centre) and shelf-packed. Each sheet is also written at half size for phones.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageSequence

Image.MAX_IMAGE_PIXELS = None
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "art-src")
OUT = os.path.join(ROOT, "public", "assets")
ATLAS_JSON = os.path.join(ROOT, "src", "data", "atlas.json")
PPU = 128.0
PAD = 6


# ----------------------------------------------------------------------------------------------- helpers
def gif_frames(path):
    im = Image.open(path)
    out = [f.convert("RGBA") for f in ImageSequence.Iterator(im)]
    dur = im.info.get("duration", 90) / 1000.0
    return out, dur


def bbox(a, thr=24):
    ys, xs = np.nonzero(a[:, :, 3] > thr)
    if len(xs) == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def centroid_x(a):
    al = a[:, :, 3].astype(np.float64)
    s = al.sum()
    return float((al.sum(axis=0) * np.arange(a.shape[1])).sum() / s) if s > 0 else a.shape[1] / 2


def resize_rgba(im, scale):
    """Premultiplied resample so transparent pixels do not smear a dark or white fringe into the edge."""
    w = max(2, int(round(im.width * scale)))
    h = max(2, int(round(im.height * scale)))
    a = np.asarray(im).astype(np.float32) / 255.0
    a[:, :, :3] *= a[:, :, 3:4]
    chans = [Image.fromarray(a[:, :, i]).resize((w, h), Image.LANCZOS if scale < 1 else Image.BICUBIC) for i in range(4)]
    b = np.stack([np.asarray(c) for c in chans], axis=2)
    al = np.clip(b[:, :, 3:4], 0, 1)
    rgb = np.where(al > 1e-4, b[:, :, :3] / np.maximum(al, 1e-4), 0)
    out = np.concatenate([np.clip(rgb, 0, 1), al], axis=2)
    return Image.fromarray((out * 255 + 0.5).astype(np.uint8))


def bleed(im, n=4):
    """Push edge colours out into the fully transparent pixels around them, so filtering never picks up black."""
    a = np.asarray(im).astype(np.float32)
    rgb = a[:, :, :3].copy()
    known = a[:, :, 3] > 0
    for _ in range(n):
        if known.all():
            break
        acc = np.zeros_like(rgb)
        cnt = np.zeros(known.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            k = np.roll(known, (dy, dx), axis=(0, 1))
            acc += np.roll(rgb, (dy, dx), axis=(0, 1)) * k[:, :, None]
            cnt += k
        new = (~known) & (cnt > 0)
        rgb[new] = acc[new] / cnt[new][:, None]
        known = known | new
    out = np.concatenate([rgb, a[:, :, 3:4]], axis=2)
    return Image.fromarray(out.astype(np.uint8))


class Sheet:
    def __init__(self, name, maxw=2048):
        self.name = name
        self.maxw = maxw
        self.items = []  # (key, [frame images], [anchor (ox, oy)], ppm, dur)

    def add(self, key, frames, anchors, ppm, dur=0.09, extra=None):
        self.items.append((key, frames, anchors, ppm, dur, extra or {}))

    def layout(self, rects, maxw):
        order = sorted(range(len(rects)), key=lambda i: -rects[i][2].height)
        x = y = PAD
        rowh = 0
        pos = {}
        W = 0
        for i in order:
            f = rects[i][2]
            w = f.width + (f.width & 1)
            h = f.height + (f.height & 1)
            if x + w + PAD > maxw:
                x = PAD
                y += rowh + PAD
                rowh = 0
            pos[i] = (x, y)
            x += w + PAD
            rowh = max(rowh, h)
            W = max(W, x)
        return pos, W, y + rowh + PAD

    def pack(self, anims):
        rects = []
        for key, frames, anchors, ppm, dur, extra in self.items:
            for i, f in enumerate(frames):
                rects.append((key, i, f))
        pos, W, H = self.layout(rects, self.maxw)
        if H > 4096:
            # a big cast member with many drawings: go wide rather than past what every GPU takes
            pos, W, H = self.layout(rects, 4096)
        W += W & 1
        H += H & 1
        W = (W + 3) // 4 * 4
        H = (H + 3) // 4 * 4
        sheet = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        placed = {}
        for i, (key, fi, f) in enumerate(rects):
            px, py = pos[i]
            sheet.paste(f, (px, py))
            placed[(key, fi)] = (px, py, f.width, f.height)
        sheet = bleed(sheet, 5)
        os.makedirs(os.path.join(OUT, "atlas"), exist_ok=True)
        sheet.save(os.path.join(OUT, "atlas", f"{self.name}.webp"), quality=92, method=6, exact=True)
        half = resize_rgba(sheet, 0.5)
        bleed(half, 3).save(os.path.join(OUT, "atlas", f"{self.name}@half.webp"), quality=92, method=6, exact=True)
        for key, frames, anchors, ppm, dur, extra in self.items:
            fr = []
            for i in range(len(frames)):
                px, py, w, h = placed[(key, i)]
                ox, oy = anchors[i]
                fr.append([px, py, w, h, round(ox, 1), round(oy, 1)])
            anims[key] = {"sheet": self.name, "ppm": round(ppm, 3), "dur": round(dur, 3), "frames": fr, **extra}
        return {"w": W, "h": H}


def cut(frames, scale, anchor_fn):
    """Scale + trim each frame; anchor_fn(i) gives the anchor in source pixels. Returns (images, anchors)."""
    imgs, anchors = [], []
    for i, f in enumerate(frames):
        a = np.asarray(f)
        bb = bbox(a)
        ax, ay = anchor_fn(i)
        if bb is None:
            imgs.append(Image.new("RGBA", (2, 2), (0, 0, 0, 0)))
            anchors.append((1, 1))
            continue
        x0, y0, x1, y1 = bb
        crop = f.crop((x0, y0, x1, y1))
        small = resize_rgba(crop, scale)
        imgs.append(small)
        anchors.append(((ax - x0) * scale, (ay - y0) * scale))
    return imgs, anchors


# ----------------------------------------------------------------------------------------------- characters
# metres tall in the reference stance, and how sharp to keep the drawing (atlas px per map px)
CHARS = {
    "snuffer": (1.3, 1.0), "wickrat": (0.8, 1.0), "dampling": (1.05, 1.0), "ironlid": (2.2, 0.9), "hexer": (2.1, 0.9),
    "boss": (4.2, 0.62), "gloombat": (1.05, 1.0), "wickguard": (1.6, 1.0), "lamplighter": (1.8, 1.0), "archer": (1.55, 1.0),
    # Mosswater's own tower keeps a heron
    "heron": (1.15, 1.0),
}
# the per-level casts are drawn at the size the game shows them: heights come straight from src/data/defs.ts
FLYERS = set()
HOPPERS = set()


def _read_defs():
    import re
    src = open(os.path.join(ROOT, "src", "data", "defs.ts")).read()
    for m in re.finditer(r"foe\(\{(.*?)\n  \}\),", src, re.S):
        body = m.group(1)
        kind = re.search(r"kind: '(\w+)'", body).group(1)
        height = float(re.search(r"height: ([\d.]+)", body).group(1))
        if re.search(r"sprite: '(\w+)'", body) and re.search(r"sprite: '(\w+)'", body).group(1) != kind:
            continue
        if "flying: true" in body:
            FLYERS.add(kind)
        if "hop: true" in body:
            HOPPERS.add(kind)
        if kind not in CHARS:
            CHARS[kind] = (height, 0.62 if height >= 3.2 else 0.9 if height >= 1.9 else 1.0)


_read_defs()
FLYERS.add("heron")
# per-animation size corrections found by eye (a view where the model sheet came out bigger or smaller)
FUDGE = {"wickrat.walk_front": 1.25, "wickrat.walk_back": 1.2, "wickrat.attack": 1.2, "wickrat.death": 1.3,
         "dampling.walk_side": 1.0, "gloombat.fly_front": 1.0}
# the ones that do not walk on two legs: their loops keep the body's own sway
FOUR = {"wickrat", "thistlekin", "rimestoat", "scuttler", "scarabling", "slagskink", "duskhound"}
NOT_BIPED = FOUR | {"dampling", "bogtoad", "gloombat"}


def torso_x(a, bb):
    """Centre of the middle band of a figure: the body, without the swing of arms, legs and weapons."""
    x0, y0, x1, y1 = bb
    h = y1 - y0
    band = a[int(y0 + h * 0.3):int(y0 + h * 0.62), :, 3].astype(np.float64)
    s = band.sum()
    return float((band.sum(axis=0) * np.arange(a.shape[1])).sum() / s) if s > 0 else (x0 + x1) / 2


def step_span(a, bb):
    """Distance between the two feet in the bottom band of a drawing, in source pixels; None if they are not apart."""
    x0, y0, x1, y1 = bb
    band = a[int(y1 - (y1 - y0) * 0.07):y1, :, 3] > 60
    cols = band.any(axis=0)
    runs, i = [], 0
    while i < len(cols):
        if cols[i]:
            j = i
            while j < len(cols) and cols[j]:
                j += 1
            if j - i > 4:
                runs.append((i, j))
            i = j
        else:
            i += 1
    if len(runs) < 2:
        return None
    return (runs[-1][0] + runs[-1][1]) / 2 - (runs[0][0] + runs[0][1]) / 2


def stride(ch, arrs, bbs, ref_h, height):
    """Metres one walk cycle (two steps) carries this character, measured from the side walk where the feet are apart."""
    spans = [s for s in (step_span(a, b) for a, b in zip(arrs, bbs) if b) if s]
    lo, hi, guess = (1.8, 2.6, 2.3) if ch in FOUR else (0.8, 1.2, 1.0) if ch == "dampling" else (0.7, 1.1, 0.9)
    if not spans:
        return round(guess * height, 3)
    m = 2 * max(spans) * height / ref_h
    return round(min(hi * height, max(lo * height, m)), 3)


STRIDES = {}


def pack_chars(anims, sheets, only=None):
    files = sorted(os.listdir(os.path.join(SRC, "chars")))
    for ch, (height, res) in CHARS.items():
        if only and ch not in only:
            continue
        sh = Sheet(ch)
        for fn in files:
            if not fn.startswith(ch + "_") or not fn.endswith(".gif"):
                continue
            an = fn[len(ch) + 1:-4]
            frames, dur = gif_frames(os.path.join(SRC, "chars", fn))
            arrs = [np.asarray(f) for f in frames]
            bbs = [bbox(a) for a in arrs]
            loop = an.startswith("walk") or an.startswith("fly")
            if loop:
                hs = [b[3] - b[1] for b in bbs if b]
                ref_h = float(np.median(hs))
                if ch == "dampling":
                    ref_h = (bbs[0][3] - bbs[0][1])
                if ch == "gloombat" or ch in FLYERS:
                    # wings up / wings down change the height a lot: allow for it
                    ref_h = float(np.median([b[3] - b[1] for b in bbs if b])) * 1.05
                if ch in HOPPERS:
                    # a leap stretches it out: size it by how it sits when gathered
                    ref_h = float(np.percentile(hs, 25))
                cx = float(np.median([centroid_x(a) for a in arrs]))
                ground = float(np.percentile([b[3] for b in bbs if b], 85))
                if ch not in NOT_BIPED and ch not in FLYERS and all(bbs):
                    # a walk on the spot keeps its body over its feet: take out most of the drift between drawings
                    tx = [torso_x(a, b) for a, b in zip(arrs, bbs)]
                    med = float(np.median(tx))
                    offs = [0.8 * (t - med) for t in tx]
                    anchor = lambda i, cx=cx, ground=ground, offs=offs: (cx + offs[i], ground)
                else:
                    anchor = lambda i, cx=cx, ground=ground: (cx, ground)
                if an == "walk_side" and ch not in HOPPERS and all(bbs):
                    STRIDES[ch] = stride(ch, arrs, bbs, ref_h, height)
            else:
                b0 = bbs[0]
                ref_h = b0[3] - b0[1]
                cx = centroid_x(arrs[0])
                ground = float(max(b[3] for b in bbs[:3] if b))
                anchor = lambda i, cx=cx, ground=ground: (cx, ground)
            key = f"{ch}.{an}"
            scale = height * PPU * res / ref_h * FUDGE.get(key, 1.0)
            imgs, anchors = cut(frames, scale, anchor)
            sh.add(key, imgs, anchors, PPU * res, dur)
        if sh.items:
            sheets[ch] = sh.pack(anims)
            print("chars", ch, sheets[ch])


# ----------------------------------------------------------------------------------------------- effects
# name: (source file, metres across the whole source frame, res, anchor as a fraction of the frame, frame cut-off on the left)
FX = {
    "flame": ("test_flame.gif", 1.5, 0.8, (0.5, None), 0),
    "puff": ("test_puff.gif", 3.4, 0.7, (0.5, 0.72), 0),
    "explosion": ("explosion.gif", 4.6, 0.7, (0.5, 0.78), 0),
    "flash": ("flash.gif", 3.4, 0.7, (0.17, 0.5), 0.15),
    "spark": ("spark.gif", 2.0, 0.8, (0.5, 0.5), 0),
    "ember_hit": ("ember_hit.gif", 1.9, 0.8, (0.5, 0.62), 0),
    "coin": ("coin.gif", 0.62, 1.0, (0.5, 0.5), 0),
    "meteor": ("meteor.gif", 2.6, 0.7, (0.5, None), 0),
    "heal": ("heal.gif", 2.3, 0.8, (0.5, None), 0),
    "sparkle": ("sparkle.gif", 1.9, 0.8, (0.5, 0.5), 0),
    "jet": ("jet.gif", 3.6, 0.8, (0.5, None), 0),
    "shatter": ("shatter.gif", 4.2, 0.7, (0.5, 0.62), 0),
    "cannon_1": ("test_cannon_turn.gif", 1.75, 1.0, (0.5, 0.6), 0),
    "cannon_2": ("cannon_2.gif", 2.05, 1.0, (0.5, 0.6), 0),
    "cannon_3": ("cannon_3.gif", 2.45, 1.0, (0.5, 0.6), 0),
}


def pack_fx(anims, sheets):
    sh = Sheet("fx")
    for name, (fn, size, res, (afx, afy), cutl) in FX.items():
        if not os.path.exists(os.path.join(SRC, "fx", fn)):
            print("fx: no drawing yet for", name)
            continue
        frames, dur = gif_frames(os.path.join(SRC, "fx", fn))
        W = frames[0].width
        if cutl:
            cl = int(W * cutl)
            for f in frames:
                f.paste((0, 0, 0, 0), (0, 0, cl, f.height))
        # thin stray lines along the frame border are a model artefact; clear a small margin
        for f in frames:
            m = 6
            f.paste((0, 0, 0, 0), (0, 0, W, m))
            f.paste((0, 0, 0, 0), (0, 0, m, f.height))
            f.paste((0, 0, 0, 0), (W - m, 0, W, f.height))
        scale = size * PPU * res / W
        bbs = [bbox(np.asarray(f)) for f in frames]
        if afy is None:
            ay = float(np.percentile([b[3] for b in bbs if b], 70))
        else:
            ay = afy * frames[0].height
        if name.startswith("cannon"):
            # sit the turntable disc on the tower: anchor at the middle of the disc, which is the lowest part of the drawing
            cx = float(np.median([centroid_x(np.asarray(f)) for f in frames]))
            bot = float(np.median([b[3] for b in bbs if b]))
            top = float(np.median([b[1] for b in bbs if b]))
            ay = bot - (bot - top) * 0.2
            ax = cx
        else:
            ax = afx * W
        imgs, anchors = cut(frames, scale, lambda i, ax=ax, ay=ay: (ax, ay))
        sh.add("fx." + name, imgs, anchors, PPU * res, dur)
    sheets["fx"] = sh.pack(anims)
    print("fx", sheets["fx"])


# ----------------------------------------------------------------------------------------------- towers + props
# metres across the foot of the building once it stands on its pad
TOWER_FOOT = {"archer_1": 1.75, "archer_2": 1.8, "archer_3": 2.1, "bombard_1": 1.95, "bombard_2": 2.1, "bombard_3": 2.25,
              "storm_1": 1.7, "storm_2": 1.9, "storm_3": 2.15, "guard_1": 2.0, "guard_2": 2.1, "guard_3": 2.2}


def foot_metrics(a):
    """Width and centre of the lowest part of a building, to stand it on a pad."""
    x0, y0, x1, y1 = bbox(a)
    h = y1 - y0
    band = a[int(y1 - h * 0.16):y1, :, 3] > 40
    cols = np.nonzero(band.any(axis=0))[0]
    return float(cols.min()), float(cols.max() + 1), float(y1)


def tower_marks():
    path = os.path.join(ROOT, "tools", "tower_marks.json")
    return json.load(open(path)) if os.path.exists(path) else {}


def add_tower(sh, name, foot, marks, meta):
    """One building, stood on its pad by the width of its foot, with its marked points in metres from the anchor."""
    im = Image.open(os.path.join(SRC, "towers", name + ".png")).convert("RGBA")
    a = np.asarray(im)
    fx0, fx1, bottom = foot_metrics(a)
    fw = fx1 - fx0
    res = 1.0
    scale = foot * PPU * res / fw
    ax = (fx0 + fx1) / 2
    ay = bottom - fw * 0.2
    imgs, anchors = cut([im], scale, lambda i: (ax, ay))
    sh.add("tower." + name, imgs, anchors, PPU * res)
    # marked points (archers, brazier, gun deck, crystal, door) from fractions of the source image to metres from the anchor
    mk = {}
    for k, pts in marks.get(name, {}).items():
        if isinstance(pts, (int, float)):
            mk[k] = pts
            continue
        one = isinstance(pts[0], (int, float))
        conv = [[round((p[0] * im.width - ax) * scale / (PPU * res), 3), round((p[1] * im.height - ay) * scale / (PPU * res), 3)] for p in ([pts] if one else pts)]
        mk[k] = conv[0] if one else conv
    mk["height"] = round((ay - bbox(a)[1]) * scale / (PPU * res), 3)
    meta[name] = mk


def pack_towers(anims, sheets, meta):
    sh = Sheet("towers")
    marks = tower_marks()
    for name, foot in TOWER_FOOT.items():
        add_tower(sh, name, foot, marks, meta)
    sc = Image.open(os.path.join(SRC, "props", "scaffold.png")).convert("RGBA")
    a = np.asarray(sc)
    fx0, fx1, bottom = foot_metrics(a)
    scale = 2.75 * PPU / (fx1 - fx0)
    imgs, anchors = cut([sc], scale, lambda i: ((fx0 + fx1) / 2, bottom - (fx1 - fx0) * 0.2))
    sh.add("prop.scaffold", imgs, anchors, PPU)
    # the prop sheet: 4 x 2 cells
    ps = Image.open(os.path.join(SRC, "props", "sheet.png")).convert("RGBA")
    names = [["arrow", "bomb", "block", "mallet"], ["flag", "scorch", "shield", "lantern"]]
    sizes = {"arrow": 1.0, "bomb": 0.42, "block": 0.55, "mallet": 0.7, "flag": 1.05, "scorch": 2.6, "shield": 0.6, "lantern": 0.5}
    cw, chh = ps.width / 4, ps.height / 2
    for r in range(2):
        for c in range(4):
            n = names[r][c]
            cell = ps.crop((int(c * cw), int(r * chh), int((c + 1) * cw), int((r + 1) * chh)))
            bb = bbox(np.asarray(cell))
            w = bb[2] - bb[0]
            scale = sizes[n] * PPU / w
            if n == "flag":
                anchor = (bb[0] + w * 0.06, bb[3])
            elif n in ("block", "mallet", "shield", "lantern"):
                anchor = ((bb[0] + bb[2]) / 2, bb[3])
            else:
                anchor = ((bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2)
            imgs, anchors = cut([cell], scale, lambda i, anchor=anchor: anchor)
            sh.add("prop." + n, imgs, anchors, PPU)
    sheets["towers"] = sh.pack(anims)
    print("towers", sheets["towers"])


# ----------------------------------------------------------------------------------------------- each level's own tower
# level: (tower kind, metres across the foot of tiers I to III, the extra pieces on its sheet)
UNIQUE = {
    "marigold": ("beehive", (1.65, 1.76, 1.96), ["bee"]),
    "mosswater": ("heron", (1.34, 1.75, 1.9), []),
    "frostspire": ("hearth", (1.85, 2.05, 2.25), []),
    "saltwind": ("harpoon", (1.2, 2.09, 2.15), ["harpoon", "hgun"]),
    "dunehold": ("mirror", (0.95, 1.65, 2.25), []),
    "kilnrock": ("quench", (1.72, 1.88, 1.95), ["drop", "splash"]),
    "starfall": ("orrery", (1.81, 1.95, 1.77), ["star"]),
}
# the 2 x 2 prop sheet for them: name -> (cell, metres across, anchor as a fraction of the drawing's box)
UNIQUE_PROPS = {"harpoon": ((0, 0), 1.25, (0.9, 0.5)), "bee": ((0, 1), 0.2, (0.5, 0.5)), "star": ((1, 0), 0.34, (0.5, 0.5)),
                "drop": ((1, 1), 0.16, (0.5, 0.5))}
# the harpoon guns turn like the cannons: metres across the whole frame
HGUN = {"hgun_1": 1.55, "hgun_2": 1.8, "hgun_3": 2.1}


def pack_unique(anims, sheets, meta):
    marks = tower_marks()
    props = Image.open(os.path.join(SRC, "props", "unique.png")).convert("RGBA")
    cw, chh = props.width / 2, props.height / 2
    for level, (kind, feet, extras) in UNIQUE.items():
        if not all(os.path.exists(os.path.join(SRC, "towers", f"{kind}_{t}.png")) for t in (1, 2, 3)):
            print("unique: no drawings yet for", kind)
            continue
        sh = Sheet("u_" + level)
        for t, foot in enumerate(feet, 1):
            add_tower(sh, f"{kind}_{t}", foot, marks, meta)
        for ex in extras:
            if ex in UNIQUE_PROPS:
                (r, c), size, (fx, fy) = UNIQUE_PROPS[ex]
                cell = props.crop((int(c * cw), int(r * chh), int((c + 1) * cw), int((r + 1) * chh)))
                bb = bbox(np.asarray(cell))
                w = bb[2] - bb[0]
                res = 2.0 if ex in ("bee", "drop", "star") else 1.0
                scale = size * PPU * res / w
                anchor = (bb[0] + w * fx, bb[1] + (bb[3] - bb[1]) * fy)
                imgs, anchors = cut([cell], scale, lambda i, anchor=anchor: anchor)
                sh.add("prop." + ex, imgs, anchors, PPU * res)
            elif ex == "hgun":
                for name, size in HGUN.items():
                    frames, dur = gif_frames(os.path.join(SRC, "fx", name + ".gif"))
                    W = frames[0].width
                    for f in frames:
                        m = 6
                        f.paste((0, 0, 0, 0), (0, 0, W, m))
                        f.paste((0, 0, 0, 0), (0, 0, m, f.height))
                        f.paste((0, 0, 0, 0), (W - m, 0, W, f.height))
                    bbs = [bbox(np.asarray(f)) for f in frames]
                    cx = float(np.median([centroid_x(np.asarray(f)) for f in frames]))
                    bot = float(np.median([b[3] for b in bbs if b]))
                    top = float(np.median([b[1] for b in bbs if b]))
                    ay = bot - (bot - top) * 0.2
                    imgs, anchors = cut(frames, size * PPU / W, lambda i, cx=cx, ay=ay: (cx, ay))
                    sh.add("fx." + name, imgs, anchors, PPU, dur)
            elif ex == "splash":
                frames, dur = gif_frames(os.path.join(SRC, "fx", "splash.gif"))
                W = frames[0].width
                imgs, anchors = cut(frames, 2.2 * PPU * 0.8 / W, lambda i: (0.5 * W, 0.74 * frames[0].height))
                sh.add("fx.splash", imgs, anchors, PPU * 0.8, dur)
        sheets["u_" + level] = sh.pack(anims)
        print("unique", level, sheets["u_" + level])


# ----------------------------------------------------------------------------------------------- each level's own mechanism
# name: (metres across the drawing, where it stands: fraction of its width and height)
MECH_CELLS = [["brazier", "bale", "signpost"], ["ice", "buoy", "straw"]]
MECH_SIZE = {"brazier": (1.05, (0.5, 0.93)), "bale": (1.95, (0.5, 0.5)), "signpost": (1.7, (0.5, 0.97)), "ice": (1.35, (0.5, 0.9)),
             "buoy": (0.8, (0.5, 0.86)), "straw": (0.9, (0.5, 0.5))}


def pack_mech(anims, sheets):
    d = os.path.join(SRC, "mech")
    sh = Sheet("mech")
    if os.path.exists(os.path.join(d, "sheet.png")):
        from scipy import ndimage
        ps = Image.open(os.path.join(d, "sheet.png")).convert("RGBA")
        px = np.asarray(ps)
        cw, chh = ps.width / 3, ps.height / 2
        # the props are not drawn exactly inside their grid squares, so take each one as the ink that hangs together,
        # and give every island of ink to the square its middle falls in
        lab, count = ndimage.label(px[:, :, 3] > 24)
        mids = ndimage.center_of_mass(px[:, :, 3] > 24, lab, range(1, count + 1))
        owner = np.zeros(count + 1, dtype=np.int32) - 1
        for i, (cy, cx) in enumerate(mids, 1):
            owner[i] = min(1, int(cy / chh)) * 3 + min(2, int(cx / cw))
        for r in range(2):
            for c in range(3):
                n = MECH_CELLS[r][c]
                keep = ndimage.binary_dilation(owner[lab] == r * 3 + c, iterations=2)
                one = px.copy()
                one[~keep] = 0
                cell = Image.fromarray(one, "RGBA")
                bb = bbox(one)
                w, h = bb[2] - bb[0], bb[3] - bb[1]
                size, (fx, fy) = MECH_SIZE[n]
                imgs, anchors = cut([cell], size * PPU / w, lambda i, bb=bb, w=w, h=h, fx=fx, fy=fy: (bb[0] + w * fx, bb[1] + h * fy))
                sh.add("mech." + n, imgs, anchors, PPU)
    if os.path.exists(os.path.join(d, "raft.png")):
        im = Image.open(os.path.join(d, "raft.png")).convert("RGBA")
        bb = bbox(np.asarray(im))
        w, h = bb[2] - bb[0], bb[3] - bb[1]
        fx, fy = RAFT_PAD
        imgs, anchors = cut([im], RAFT_WIDTH * PPU / w, lambda i: (bb[0] + w * fx, bb[1] + h * fy))
        sh.add("mech.raft", imgs, anchors, PPU)
    if sh.items:
        sheets["mech"] = sh.pack(anims)
        print("mech", sheets["mech"])


# the raft: metres across, and where the middle of its stone pad is in the drawing
RAFT_WIDTH = 3.6
RAFT_PAD = (0.505, 0.56)


# ----------------------------------------------------------------------------------------------- maps + ui
def pack_maps():
    os.makedirs(os.path.join(OUT, "maps"), exist_ok=True)
    for fn in sorted(os.listdir(os.path.join(SRC, "maps"))):
        if not fn.endswith(".png"):
            continue
        im = Image.open(os.path.join(SRC, "maps", fn)).convert("RGB")
        base = fn[:-4]
        im.save(os.path.join(OUT, "maps", base + ".webp"), quality=90, method=6)
        im.resize((im.width // 2, im.height // 2), Image.LANCZOS).save(os.path.join(OUT, "maps", base + "@half.webp"), quality=90, method=6)
        im.resize((im.width // 8, im.height // 8), Image.LANCZOS).save(os.path.join(OUT, "maps", base + "@thumb.webp"), quality=82, method=6)
        print("map", base, os.path.getsize(os.path.join(OUT, "maps", base + ".webp")) // 1024, "KB")


ICONS_A = [["lantern", "coin", "horn", "snuffer"], ["hourglass", "star", "lock", "sword"], ["shield", "bolt", "bomb", "bow"]]
ICONS_B = [["pause", "play", "fast", "gear", "sound"], ["music", "up", "bag", "flag", "back"], ["restart", "home", "close", "ember", "watch"]]
ICONS_C = [["p_watchfires", "p_bale", "p_fork", "p_icewall"], ["p_ferry", "p_sun", "p_vents", "p_lens"]]
# the sheet's eighth cell (a honey dipper) only filled out the grid, so it is not cut
ICONS_D = [["u_beehive", "u_heron", "u_hearth", "u_harpoon"], ["u_mirror", "u_quench", "u_orrery", None]]


def trim(im, pad=4):
    bb = bbox(np.asarray(im), 8)
    return im.crop((max(0, bb[0] - pad), max(0, bb[1] - pad), min(im.width, bb[2] + pad), min(im.height, bb[3] + pad)))


def pack_ui():
    d = os.path.join(OUT, "ui")
    os.makedirs(os.path.join(d, "icons"), exist_ok=True)
    for fn, grid in (("icons_a.png", ICONS_A), ("icons_b.png", ICONS_B), ("icons_c.png", ICONS_C), ("icons_d.png", ICONS_D)):
        if not os.path.exists(os.path.join(SRC, "ui", fn)):
            print("ui: no drawing yet for", fn)
            continue
        im = Image.open(os.path.join(SRC, "ui", fn)).convert("RGBA")
        rows, cols = len(grid), len(grid[0])
        cw, chh = im.width / cols, im.height / rows
        for r in range(rows):
            for c in range(cols):
                if grid[r][c] is None:
                    continue
                cell = trim(im.crop((int(c * cw), int(r * chh), int((c + 1) * cw), int((r + 1) * chh))))
                s = 160 / max(cell.size)
                cell = bleed(resize_rgba(cell, s), 3)
                sq = Image.new("RGBA", (168, 168), (0, 0, 0, 0))
                sq.paste(cell, ((168 - cell.width) // 2, (168 - cell.height) // 2))
                sq.save(os.path.join(d, "icons", grid[r][c] + ".webp"), quality=92, method=6, exact=True)
    for fn, w in (("button.png", 320), ("plank.png", 900), ("panel.png", 1100), ("ribbon.png", 1100)):
        im = trim(Image.open(os.path.join(SRC, "ui", fn)).convert("RGBA"), 2)
        im = bleed(resize_rgba(im, w / im.width), 3)
        im.save(os.path.join(d, fn[:-4] + ".webp"), quality=92, method=6, exact=True)
        print("ui", fn, im.size)
    # the corrected paintings (archer's bow, the goblins' march) replace the first concept versions
    Image.open(os.path.join(SRC, "ui", "title_wide2.png")).convert("RGB").save(os.path.join(d, "title_wide.webp"), quality=90, method=6)
    Image.open(os.path.join(SRC, "ui", "title_tall_fixed.png")).convert("RGB").save(os.path.join(d, "title_tall.webp"), quality=90, method=6)


PORTRAIT_PX = 256


def pack_portraits():
    """Each foe's close-up, trimmed to a square and written as its own small image for the interface."""
    src = os.path.join(SRC, "portraits")
    out = os.path.join(OUT, "ui", "portraits")
    if not os.path.isdir(src):
        return []
    os.makedirs(out, exist_ok=True)
    done = []
    for fn in sorted(os.listdir(src)):
        if not fn.endswith(".png"):
            continue
        im = Image.open(os.path.join(src, fn)).convert("RGBA")
        bb = bbox(np.asarray(im))
        if not bb:
            continue
        x0, y0, x1, y1 = bb
        side = max(x1 - x0, y1 - y0)
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
        sq.paste(im.crop((x0, y0, x1, y1)), (int(side / 2 - (x1 - x0) / 2), int(side / 2 - (y1 - y0) / 2)))
        small = bleed(resize_rgba(sq, PORTRAIT_PX / side), 3)
        small.save(os.path.join(out, fn[:-4] + ".webp"), quality=90, method=6, exact=True)
        done.append(fn[:-4])
    print("portraits", len(done))
    return done


def main():
    what = set(sys.argv[1:]) or {"maps", "chars", "fx", "towers", "mech", "ui"}
    data = json.load(open(ATLAS_JSON)) if os.path.exists(ATLAS_JSON) else {"sheets": {}, "anims": {}, "towers": {}}
    anims, sheets = data["anims"], data["sheets"]
    if "maps" in what:
        pack_maps()
    for a in list(what):
        if a.startswith("chars:"):
            # chars:name1,name2 packs only those characters
            pack_chars(anims, sheets, set(a[6:].split(",")))
    if "chars" in what:
        pack_chars(anims, sheets)
    if "fx" in what:
        pack_fx(anims, sheets)
    if "towers" in what:
        data["towers"] = {}
        pack_towers(anims, sheets, data["towers"])
        pack_unique(anims, sheets, data["towers"])
    if "mech" in what:
        pack_mech(anims, sheets)
    if "ui" in what:
        pack_ui()
    if "portraits" in what or "chars" in what:
        data["portraits"] = pack_portraits()
    data["heights"] = {ch: h for ch, (h, _) in CHARS.items()}
    data["strides"] = {**data.get("strides", {}), **STRIDES}
    os.makedirs(os.path.dirname(ATLAS_JSON), exist_ok=True)
    json.dump(data, open(ATLAS_JSON, "w"), separators=(",", ":"))
    print("atlas.json", os.path.getsize(ATLAS_JSON) // 1024, "KB,", len(anims), "anims")


if __name__ == "__main__":
    main()
