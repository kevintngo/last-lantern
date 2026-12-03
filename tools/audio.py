#!/usr/bin/env python3
"""Trim, level and encode the generated audio from art-src/audio into public/assets/audio, then set the mix.

    python3 tools/audio.py [sfx] [loops] [music] [mix]

`mix` measures how loud every finished file really sounds (BS.1770 K-weighted loudness) and writes the playback
gain of each sound into src/data/sounds.json so that it lands on its "lufs" target there. The targets are the
mix: change a target, run `mix`, and the game follows.
"""
import glob
import json
import os
import subprocess
import sys

import numpy as np
from scipy.signal import butter, lfilter, sosfilt

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "art-src/audio")
OUT = os.path.join(ROOT, "public/assets/audio")
SR = 44100


def decode(path, ch):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", str(ch), "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, ch).copy()


def encode(a, path, kbps):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", str(a.shape[1]), "-ar", str(SR), "-i", "-", "-codec:a", "libmp3lame", "-b:a", f"{kbps}k", path],
                   input=a.astype(np.float32).tobytes(), check=True)


def trim(a, head_db=-38.0, tail_db=-50.0):
    env = np.abs(a).max(axis=1)
    peak = env.max() or 1.0
    hi = np.nonzero(env > peak * 10 ** (head_db / 20))[0]
    lo = np.nonzero(env > peak * 10 ** (tail_db / 20))[0]
    if len(hi) == 0:
        return a
    start = max(0, hi[0] - int(0.004 * SR))
    end = min(len(a), lo[-1] + int(0.03 * SR))
    return a[start:end]


def fade(a, head, tail):
    n = len(a)
    h = min(n // 2, int(head * SR))
    t = min(n // 2, int(tail * SR))
    if h:
        a[:h] *= np.linspace(0, 1, h)[:, None]
    if t:
        a[-t:] *= np.linspace(1, 0, t)[:, None]
    return a


def level(a, peak_db, rms_db=None):
    peak = np.abs(a).max() or 1.0
    g = 10 ** (peak_db / 20) / peak
    if rms_db is not None:
        # loud part only, so a long tail does not push a short hit up
        env = np.abs(a).max(axis=1)
        body = a[env > env.max() * 0.1]
        rms = float(np.sqrt((body ** 2).mean())) or 1e-6
        g = min(g, 10 ** (rms_db / 20) / rms)
    return a * g


def kweight(a):
    """The ear's sensitivity curve from BS.1770: a high shelf and a low cut."""
    def biquad(b, a_):
        return np.array(b) / a_[0], np.array(a_) / a_[0]
    g, q, fc = 4.0, 1 / np.sqrt(2), 1500.0
    A = 10 ** (g / 40)
    w = 2 * np.pi * fc / SR
    al = np.sin(w) / (2 * q)
    c = np.cos(w)
    b1, a1 = biquad([A * ((A + 1) + (A - 1) * c + 2 * np.sqrt(A) * al), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - 2 * np.sqrt(A) * al)],
                    [(A + 1) - (A - 1) * c + 2 * np.sqrt(A) * al, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - 2 * np.sqrt(A) * al])
    w = 2 * np.pi * 38.0 / SR
    al = np.sin(w) / (2 * 0.5)
    c = np.cos(w)
    b2, a2 = biquad([(1 + c) / 2, -(1 + c), (1 + c) / 2], [1 + al, -2 * c, 1 - al])
    return lfilter(b2, a2, lfilter(b1, a1, a, axis=0), axis=0)


def blocks(a, win=0.4, hop=0.05):
    """Loudness of every 400 ms stretch, in LUFS."""
    k = kweight(np.concatenate([a, np.zeros((int(win * SR), a.shape[1]), dtype=a.dtype)]))
    p = (k ** 2).sum(axis=1)
    cs = np.concatenate([[0.0], np.cumsum(p)])
    n = int(win * SR)
    h = int(hop * SR)
    idx = np.arange(0, max(1, len(p) - n + 1), h)
    ms = (cs[idx + n] - cs[idx]) / n
    return -0.691 + 10 * np.log10(np.maximum(ms, 1e-12))


def loud_peak(a):
    """How loud a one-shot sounds at its loudest (short sounds count for less, as they do to the ear)."""
    return float(blocks(a).max())


def loud_whole(a):
    """Programme loudness of a long piece: the gated average of BS.1770."""
    b = blocks(a, 0.4, 0.1)
    b = b[b > -70]
    if len(b) == 0:
        return -70.0
    mean = 10 * np.log10(np.mean(10 ** (b / 10)))
    b = b[b > mean - 10]
    return float(10 * np.log10(np.mean(10 ** (b / 10))))


# Sounds that get more than a trim: the wave horn is heard from far up the pass, soft and short.
def treat(name, a):
    if name == "horn":
        a = sosfilt(butter(2, [170, 1500], btype="band", fs=SR, output="sos"), a, axis=0)
        a = a[: int(1.9 * SR)]
        a = fade(a, 0.09, 0.9)
    return a


def stem(path):
    return os.path.basename(path).rsplit("_", 1)[0]


def main():
    what = set(sys.argv[1:]) or {"sfx", "loops", "music", "mix"}
    if "sfx" in what:
        groups = {}
        for p in sorted(glob.glob(os.path.join(SRC, "sfx/*.mp3"))):
            groups.setdefault(stem(p), []).append(p)
        for name, paths in groups.items():
            takes = [level(treat(name, fade(trim(decode(p, 1)), 0.002, 0.04)), -1.5, -14.0) for p in paths]
            # the takes of one sound are matched to the quietest, so no single variation jumps out
            ls = [loud_peak(a) for a in takes]
            for p, a, l in zip(paths, takes, ls):
                a = a * 10 ** ((min(ls) - l) / 20)
                encode(a, os.path.join(OUT, "sfx", os.path.basename(p)), 96)
                print(f"sfx   {os.path.basename(p):22s} {len(a) / SR:5.2f}s  {min(ls):6.1f} LUFS")
    if "loops" in what:
        for p in sorted(glob.glob(os.path.join(SRC, "loops/*.mp3"))):
            a = decode(p, 2)
            a = a * min(10 ** (-1.5 / 20) / (np.abs(a).max() or 1.0), 10 ** ((-24.0 - loud_whole(a)) / 20))
            encode(a, os.path.join(OUT, "loops", os.path.basename(p)), 112)
            print(f"loop  {os.path.basename(p):22s} {len(a) / SR:5.2f}s")
    if "music" in what:
        for p in sorted(glob.glob(os.path.join(SRC, "music/*.mp3"))):
            a = trim(decode(p, 2), -45.0, -45.0)
            a = fade(a, 0.01, 0.3)
            a = a * min(10 ** (-1.0 / 20) / (np.abs(a).max() or 1.0), 10 ** ((-17.0 - loud_whole(a)) / 20))
            encode(a, os.path.join(OUT, "music", os.path.basename(p)), 128)
            print(f"music {os.path.basename(p):22s} {len(a) / SR:5.2f}s")
    if "mix" in what:
        mix()


def mix():
    path = os.path.join(ROOT, "src/data/sounds.json")
    data = json.load(open(path))
    rows = []
    for kind, measure, ch in (("sfx", loud_peak, 1), ("loops", loud_whole, 2), ("music", loud_whole, 2)):
        for name, d in data[kind].items():
            files = sorted(glob.glob(os.path.join(OUT, kind, name + ("_*.mp3" if kind == "sfx" else ".mp3"))))
            if not files:
                print(f"  (no file for {kind}/{name})")
                continue
            have = max(measure(decode(f, ch)) for f in files)
            want = d.get("lufs", have)
            g = 10 ** ((want - have) / 20)
            if g > 1.0:
                print(f"  {name}: cannot reach {want} LUFS (file is {have:.1f}); playing it at full level")
                g = 1.0
            d["gain"] = round(g, 3)
            rows.append((kind, name, have, want, g))
    out = ["{"]
    kinds = list(data.keys())
    for ki, kind in enumerate(kinds):
        out.append(f'  "{kind}": {{')
        items = list(data[kind].items())
        for i, (name, d) in enumerate(items):
            body = ", ".join(f'"{k}": {json.dumps(v, ensure_ascii=False)}' for k, v in d.items())
            out.append(f'    "{name}": {{ {body} }}' + ("," if i < len(items) - 1 else ""))
        out.append("  }" + ("," if ki < len(kinds) - 1 else ""))
    out.append("}")
    open(path, "w").write("\n".join(out) + "\n")
    for kind, name, have, want, g in rows:
        print(f"mix   {kind:5s} {name:14s} file {have:6.1f}  plays at {want:6.1f} LUFS  gain {g:.3f}")


if __name__ == "__main__":
    main()
