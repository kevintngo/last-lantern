#!/usr/bin/env python3
"""Find where the painter actually put the road and the build pads on each map.

    python3 trace.py masks [level_variant ...]   # ask SAM-3 for road + pad masks (saved in tools/traced/masks)
    python3 trace.py fit [level_variant ...]     # snap the planned layout onto the masks -> tools/traced/<level>_<variant>.json

The painter follows the layout guide closely but not exactly; this pulls the layout the last few
dozen pixels onto the painting so that feet land on cobbles and towers sit on their pads.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fal  # noqa: E402
import layouts as LY  # noqa: E402

ROOT = LY.ROOT
MASKS = os.path.join(ROOT, "tools", "traced", "masks")
Image.MAX_IMAGE_PIXELS = None


def names(args):
    if args:
        return [tuple(a.split("_")) for a in args]
    return [(l, v) for l in LY.L for v in ("wide", "tall")]


def masks(args):
    import concurrent.futures as cf

    os.makedirs(MASKS, exist_ok=True)

    def one(level, variant):
        src = os.path.join(ROOT, "art-src", "maps", f"{level}_{variant}.png")
        small = os.path.join(MASKS, f"{level}_{variant}_in.jpg")
        im = Image.open(src).convert("RGB")
        im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
        im.save(small, quality=90)
        url = fal.upload(small)
        acc = None
        got = []
        for prompt in ("paved path", "path", "winding road", "trail"):
            res = fal.run("fal-ai/sam-3/image", {
                "image_url": url, "prompt": prompt, "apply_mask": False, "output_format": "png",
                "return_multiple_masks": True, "max_masks": 6, "include_boxes": True, "include_scores": True,
            }, label=f"{level}_{variant}_road")
            for i, m in enumerate(res.get("masks") or []):
                sc = (res.get("scores") or [0])[i] if i < len(res.get("scores") or []) else 0
                if sc < 0.5:
                    continue
                p = os.path.join(MASKS, f"{level}_{variant}_tmp_{prompt.replace(' ', '')}_{i}.png")
                fal.download(m["url"], p)
                a = np.asarray(Image.open(p).convert("L")) > 127
                os.remove(p)
                if a.mean() > 0.6:
                    continue
                got.append((prompt, round(sc, 2), round(float(a.mean()), 3)))
                acc = a if acc is None else (acc | a)
        if acc is not None:
            Image.fromarray((acc * 255).astype(np.uint8)).save(os.path.join(MASKS, f"{level}_{variant}_road.png"))
        meta = {"n": 0}
        if not os.path.exists(os.path.join(MASKS, f"{level}_{variant}_pads.json")):
            res = fal.run("fal-ai/sam-3/image", {
                "image_url": url, "prompt": "round stone platform", "apply_mask": False, "output_format": "png",
                "return_multiple_masks": True, "max_masks": 32, "include_boxes": True, "include_scores": True,
            }, label=f"{level}_{variant}_pads")
            meta = {"boxes": res.get("boxes"), "scores": res.get("scores"), "n": len(res.get("masks") or [])}
            json.dump(meta, open(os.path.join(MASKS, f"{level}_{variant}_pads.json"), "w"))
        return f"{level}_{variant}: road {got}"

    with cf.ThreadPoolExecutor(max_workers=4) as ex:
        for r in ex.map(lambda a: one(*a), names(args)):
            print(r, flush=True)


def fit(args):
    from scipy import ndimage as ndi

    for level, variant in names(args):
        d = dict(LY.L[level][variant])
        W, H = d["size"]
        out = {}
        # ---- pads: nearest detected platform
        pm = json.load(open(os.path.join(MASKS, f"{level}_{variant}_pads.json")))
        det = []
        for b in pm.get("boxes") or []:
            if not b:
                continue
            cx, cy, w, h = b[0] * W, b[1] * H, b[2] * W, b[3] * H
            if not (200 < w < 420 and 90 < h < 260):
                continue
            top = cy - h / 2
            det.append((cx, top + w / 4, w, h))
        pads, used, miss = [], set(), []
        for i, (px, py) in enumerate(d["pads"]):
            best, bd = None, 1e9
            for j, (cx, cy, w, h) in enumerate(det):
                dd = ((cx - px) ** 2 + (cy - py) ** 2) ** 0.5
                if dd < bd and j not in used:
                    best, bd = j, dd
            if best is not None and bd < 260:
                used.add(best)
                pads.append([round(det[best][0]), round(det[best][1])])
            else:
                miss.append(i)
                pads.append([px, py])
        extra = [j for j in range(len(det)) if j not in used]
        out["pads"] = pads
        out["pad_w"] = round(float(np.median([det[j][2] for j in used])) if used else 0)

        # ---- road: slide each sample of the planned centre line to the middle of the painted road
        rp = os.path.join(MASKS, f"{level}_{variant}_road.png")
        road = np.asarray(Image.open(rp).convert("L").resize((W // 2, H // 2), Image.NEAREST)) > 127
        road = ndi.binary_closing(road, iterations=6)
        dt = ndi.distance_transform_edt(road)
        dt = ndi.gaussian_filter(dt, 3.0)
        half = float(np.percentile(dt[dt > 30], 80)) * 2 if (dt > 30).any() else LY.ROAD_HALF
        paths = []
        for ctrl in d["paths"]:
            poly = np.array(LY.catmull(ctrl, 40.0), dtype=float)  # full-res px, every 40 px of ground
            for _ in range(3):
                tan = np.gradient(poly, axis=0)
                tan /= np.maximum(np.linalg.norm(tan, axis=1, keepdims=True), 1e-6)
                nor = np.stack([-tan[:, 1], tan[:, 0]], axis=1)
                moved = poly.copy()
                for i in range(len(poly)):
                    best, bv = 0.0, -1.0
                    for s in np.arange(-170, 171, 6.0):
                        q = poly[i] + nor[i] * s
                        x, y = int(q[0] / 2), int(q[1] / 2)
                        if 0 <= x < dt.shape[1] and 0 <= y < dt.shape[0]:
                            v = dt[y, x] - abs(s) * 0.02
                            if v > bv:
                                best, bv = s, v
                    if bv > 18:  # only where there is real road under the search window
                        moved[i] = poly[i] + nor[i] * best
                # keep the two ends (cave mouth / gate are often not "road" to the segmenter)
                k = 5
                moved[:k] = poly[:k] + (moved[k] - poly[k]) * np.linspace(0, 1, k)[:, None]
                moved[-k:] = poly[-k:] + (moved[-k - 1] - poly[-k - 1]) * np.linspace(1, 0, k)[:, None]
                # smooth
                sm = moved.copy()
                for _ in range(6):
                    sm[1:-1] = 0.25 * sm[:-2] + 0.5 * sm[1:-1] + 0.25 * sm[2:]
                poly = sm
            step = 4
            pts = [[round(float(x)), round(float(y))] for x, y in poly[::step]]
            last = [round(float(poly[-1][0])), round(float(poly[-1][1]))]
            if pts[-1] != last:
                pts.append(last)
            paths.append(pts)
        out["paths"] = paths
        out["road_half"] = round(min(max(half, 95.0), 150.0), 1)
        ents = LY.entrances(d)
        out["entrance"] = [paths[i][0] for i in range(len(paths))] if len(ents) == len(paths) else ents
        out["exit"] = paths[0][-1]
        json.dump(out, open(os.path.join(LY.TRACED, f"{level}_{variant}.json"), "w"))
        print(f"{level}_{variant}: pads matched {len(used)}/{len(d['pads'])} missing {miss} extra {[(round(det[j][0]), round(det[j][1])) for j in extra]} road_half {out['road_half']} pad_w {out['pad_w']}")


if __name__ == "__main__":
    cmd = sys.argv[1]
    {"masks": masks, "fit": fit}[cmd](sys.argv[2:])
