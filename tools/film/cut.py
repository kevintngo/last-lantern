"""Cut the trailer: the filmed shots laid on the music's beat grid, the game's own sounds mixed under the music.

    python3 tools/film/cut.py <shots dir> <out.mp4> [--check]

Each shot folder (from trailer.mjs) holds numbered JPEG frames and sfx.json, the sounds the game asked for while it
was filmed. Every cut lands on a beat of the Starfall theme; the sounds are mixed the way the game mixes them
(same samples, gains, repeat gaps and pitch scatter), panned by where on screen they happened.
--check writes a contact sheet of each shot's first, middle and last frame instead of the film.
"""
import json
import math
import os
import random
import shutil
import subprocess
import sys
import tempfile

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FPS = 60
SR = 48000

MUSIC = os.path.join(ROOT, 'public/assets/audio/music/starfall.mp3')
BPM = 143.99
FIRST = 0.203          # the first beat of the track, seconds
START_BEAT = 92        # the trailer opens on this beat: a quiet breath before the hero theme comes in at beat 100
BEAT = 60.0 / BPM

# (shot, length in beats, first frame used)
EDIT = [
    ('ember_open', 5, 0),       # a horde and the Grand Snuffer under the player's Ember Rain
    ('ember_close', 3, 12),     # snuffers marching
    ('barleymow', 4, 20),       # the theme comes in: Baron Barleymow meets the guards
    ('bale', 5, 0),             # the Harvest Bale
    ('muckmaw', 3, 12),
    ('moss_close', 3, 12),
    ('icewall', 5, 0),          # the Ice Wall rises
    ('yeti', 3, 12),
    ('ferry', 4, 4),            # the harbour ferry
    ('dowse', 4, 4),            # on the strongest hit of the piece
    ('dune_ember', 5, 0),       # Ember Rain over the Colossus
    ('vents', 4, 0),            # the Great Bellows
    ('furnaceking', 3, 20),
    ('starfall_wide', 7, 10),   # three roads; a tower goes up
    ('greatgloom', 6, 0),       # the Great Gloom under the embers
    ('title', 8, 0),            # the four closing hits land on the title
]

SKIP = {'horn'}                # the wave horn: a cue for players, noise in a trailer
ROAR = [('barleymow', 0.12, -9.0)]  # (shot, seconds in, peak dBFS before the final level): the boss's roar as the theme comes in
SFX_LEVEL = 1.0
# How loud each shot's own sounds sit against the music under them (dB, by RMS): the fire from the sky is the
# loudest moment of a shot, everything else sits under the theme. None leaves the shot as the game mixed it.
SFX_UNDER = {'ember_open': -1.0, 'dune_ember': -3.0, 'greatgloom': -3.0, 'title': None}
SFX_UNDER_DEFAULT = -8.0
SFX_TRIM_MAX = 9.0
TAIL = 0.3                     # a sound started in one shot rings this long into the next before it is faded
TARGET_LUFS = -14.0


def ff(*args, inp=None):
    return subprocess.run(['ffmpeg', '-v', 'error', '-y', *args], input=inp, capture_output=True, check=True).stdout


def decode(path, start=0.0, dur=None):
    a = ['-ss', f'{start:.4f}'] if start else []
    if dur:
        a += ['-t', f'{dur:.4f}']
    raw = ff(*a, '-i', path, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-')
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()


def timeline():
    """Start frame and frame count of each shot, from the beat grid."""
    out = []
    beat = 0
    for name, beats, first in EDIT:
        a = round(beat * BEAT * FPS)
        b = round((beat + beats) * BEAT * FPS)
        out.append({'name': name, 'start': a, 'n': b - a, 'first': first, 'beat': beat})
        beat += beats
    return out, round(beat * BEAT * FPS)


def check(shots, cuts, out):
    from PIL import Image, ImageDraw
    W, H = 384, 216
    sheet = Image.new('RGB', (W * 3, H * len(cuts)))
    d = ImageDraw.Draw(sheet)
    for r, c in enumerate(cuts):
        for k, i in enumerate((c['first'], c['first'] + c['n'] // 2, c['first'] + c['n'] - 1)):
            p = os.path.join(shots, c['name'], f'{i:04d}.jpg')
            if os.path.exists(p):
                sheet.paste(Image.open(p).convert('RGB').resize((W, H)), (k * W, r * H))
        d.text((4, r * H + 4), f"{c['name']} {c['n']}f", fill=(255, 255, 0))
    sheet.save(out, quality=85)
    print('sheet', out)


# ------------------------------------------------------------------------------------------------ sound
class Bank:
    def __init__(self):
        table = json.load(open(os.path.join(ROOT, 'src/data/sounds.json')))
        self.defs = table['sfx']
        self.cache = {}
        self.last_pick = {}
        self.rng = random.Random(7)

    def sample(self, name):
        d = self.defs[name]
        pick = 1 + self.rng.randrange(d['n'])
        if d['n'] > 1 and pick == self.last_pick.get(name):
            pick = pick % d['n'] + 1
        self.last_pick[name] = pick
        path = os.path.join(ROOT, f'public/assets/audio/sfx/{name}_{pick}.mp3')
        if path not in self.cache:
            self.cache[path] = decode(path).mean(axis=1)
        return self.cache[path]


def place(mix, x, at, gain, pan, fade_after=None):
    """Add mono sample x at sample index `at` (may be negative: it started before the cut), equal-power panned."""
    if at < 0:
        x = x[-at:]
        at = 0
    x = x[: max(0, len(mix) - at)]
    if not len(x):
        return
    if fade_after is not None and at + len(x) > fade_after:
        # ring on past the cut for TAIL seconds, then gone
        k = max(0, fade_after - at)
        tail = int(TAIL * SR)
        env = np.ones(len(x), dtype=np.float32)
        env[k:k + tail] = np.cos(np.linspace(0, np.pi / 2, len(env[k:k + tail]))) ** 2
        env[k + tail:] = 0
        x = x * env
    a = (pan + 1) * np.pi / 4
    mix[at:at + len(x), 0] += x * gain * math.cos(a)
    mix[at:at + len(x), 1] += x * gain * math.sin(a)


def sounds(shots, cuts, total, mus):
    bank = Bank()
    mix = np.zeros((int(total / FPS * SR) + SR, 2), dtype=np.float32)
    rng = random.Random(11)
    count = 0
    rms = lambda x: float(np.sqrt((x ** 2).mean())) + 1e-9
    for c in cuts:
        own = np.zeros_like(mix)
        path = os.path.join(shots, c['name'], 'sfx.json')
        if not os.path.exists(path):
            continue
        events = sorted(json.load(open(path)), key=lambda e: e['t'])
        t_in = c['first'] / FPS
        t_out = (c['first'] + c['n']) / FPS
        at0 = c['start'] / FPS
        end = int((c['start'] + c['n']) / FPS * SR)
        last = {}
        for e in events:
            name = e['name']
            if name in SKIP or name not in bank.defs:
                continue
            d = bank.defs[name]
            # the game drops a repeat of the same sound inside its gap; so does the mix
            if e['t'] - last.get(name, -9) < d['gap']:
                continue
            last[name] = e['t']
            if e['t'] < t_in - 0.12 or e['t'] >= t_out - 0.02:
                continue
            x = bank.sample(name)
            if d['gap'] < 0.5:
                rate = 0.93 + rng.random() * 0.14
                idx = np.arange(0, len(x) - 1, rate)
                x = np.interp(idx, np.arange(len(x)), x).astype(np.float32)
            g = d['gain'] * e.get('gain', 1) * SFX_LEVEL
            sx = e.get('sx')
            if sx is not None:
                pan = max(-1.0, min(1.0, sx * 2 - 1)) * 0.6
                if sx < -0.05 or sx > 1.05:
                    g *= 0.35
            else:
                pan = max(-0.8, min(0.8, e.get('pan', 0))) * 0.6
            place(own, x, int((at0 + e['t'] - t_in) * SR), g, pan, fade_after=end)
            count += 1
        # level this shot's sounds against the music playing under it
        under = SFX_UNDER.get(c['name'], SFX_UNDER_DEFAULT)
        a = int(at0 * SR)
        if under is not None and own[a:end].any():
            trim = 20 * math.log10(rms(mus[a:end])) + under - 20 * math.log10(rms(own[a:end]))
            trim = max(-SFX_TRIM_MAX, min(SFX_TRIM_MAX, trim))
            own *= 10 ** (trim / 20)
            c['trim'] = trim
        mix += own
    for name, sec, peak in ROAR:
        c = next(c for c in cuts if c['name'] == name)
        x = bank.sample('boss_roar')
        place(mix, x, int((c['start'] / FPS + sec) * SR), 10 ** (peak / 20) / (float(np.abs(x).max()) + 1e-9), 0.0)
    print('sounds placed', count)
    return mix


def music(total):
    dur = total / FPS
    start = FIRST + START_BEAT * BEAT
    m = decode(MUSIC, start, dur + 0.5)[: int(dur * SR)]
    if len(m) < int(dur * SR):
        m = np.concatenate([m, np.zeros((int(dur * SR) - len(m), 2), dtype=np.float32)])
    n = len(m)
    env = np.ones(n, dtype=np.float32)
    k = int(0.012 * SR)
    env[:k] = np.linspace(0, 1, k)
    # the theme's last big chord is beat 159; let what follows it die away under the title
    f0 = int((159 + 1 - START_BEAT) * BEAT * SR)
    env[f0:] = np.cos(np.linspace(0, np.pi / 2, n - f0)) ** 1.5
    return m * env[:, None]


def loudness(path):
    """Integrated loudness (LUFS) and true peak of a file, from ffmpeg's EBU R128 meter."""
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True)
    lufs = peak = None
    for line in r.stderr.splitlines()[::-1]:
        s = line.strip()
        if s.startswith('I:') and lufs is None:
            lufs = float(s.split()[1])
        if s.startswith('Peak:') and peak is None:
            peak = float(s.split()[1])
    return lufs, peak


def write_wav(path, x):
    pcm = np.clip(x, -1, 1).astype('<f4').tobytes()
    ff('-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_f32le', path, inp=pcm)


def main():
    shots, out = sys.argv[1], sys.argv[2]
    cuts, total = timeline()
    for c in cuts:
        have = len([f for f in os.listdir(os.path.join(shots, c['name'])) if f.endswith('.jpg')])
        if c['first'] + c['n'] > have:
            raise SystemExit(f"{c['name']}: needs frames up to {c['first'] + c['n']}, has {have}")
        print(f"{c['name']:14s} beat {c['beat']:3d}  {c['start'] / FPS:6.2f}s  {c['n'] / FPS:5.2f}s  from frame {c['first']}")
    print('total', total, 'frames', total / FPS, 's')
    if '--check' in sys.argv:
        check(shots, cuts, out)
        return
    tmp = tempfile.mkdtemp(prefix='cut_', dir=os.path.dirname(os.path.abspath(out)))
    try:
        # the picture: the chosen frames, renumbered in order
        k = 0
        for c in cuts:
            for i in range(c['first'], c['first'] + c['n']):
                os.symlink(os.path.abspath(os.path.join(shots, c['name'], f'{i:04d}.jpg')), os.path.join(tmp, f'{k:05d}.jpg'))
                k += 1
        # the sound: music and the game's sounds, then the whole brought to a streaming loudness
        mus = music(total)
        sfx = sounds(shots, cuts, total, mus)[: len(mus)]
        rm = float(np.sqrt((mus ** 2).mean()))
        rs = float(np.sqrt((sfx ** 2).mean()))
        print(f'music rms {20 * math.log10(rm + 1e-9):.1f} dB, sounds rms {20 * math.log10(rs + 1e-9):.1f} dB')
        for c in cuts:
            a, b = int(c['start'] / FPS * SR), int((c['start'] + c['n']) / FPS * SR)
            db = lambda x: 20 * math.log10(float(np.sqrt((x[a:b] ** 2).mean())) + 1e-9)
            pk = 20 * math.log10(float(np.abs(sfx[a:b]).max()) + 1e-9)
            print(f"   {c['name']:14s} music {db(mus):6.1f}  sounds {db(sfx):6.1f}  sound peak {pk:6.1f}  trim {c.get('trim', 0):+5.1f}")
        raw = os.path.join(tmp, 'mix.wav')
        write_wav(raw, mus + sfx)
        lufs, peak = loudness(raw)
        print(f'mix before: {lufs} LUFS, peak {peak} dBFS')
        gain = TARGET_LUFS - lufs
        mixed = (mus + sfx) * (10 ** (gain / 20))
        # a gentle limiter so the loudest explosions never clip
        lim = 10 ** (-1.2 / 20)
        over = np.abs(mixed) > lim * 0.8
        mixed = np.where(over, np.sign(mixed) * (lim * 0.8 + (lim * 0.2) * np.tanh((np.abs(mixed) - lim * 0.8) / (lim * 0.2))), mixed)
        wav = os.path.join(tmp, 'final.wav')
        write_wav(wav, mixed)
        lufs, peak = loudness(wav)
        print(f'mix after: {lufs} LUFS, peak {peak} dBFS')
        # X wants H.264 High, 4:2:0, AAC; faststart so it plays before it has fully downloaded
        ff('-framerate', str(FPS), '-i', os.path.join(tmp, '%05d.jpg'), '-i', wav,
           # the browser's JPEGs decode to RGB; video players expect limited-range BT.709 (accurate rounding keeps
           # the colours exactly: the default rounding dulls reds and blues by a level or two)
           '-vf', 'format=rgb24,scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p',
           '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.2', '-pix_fmt', 'yuv420p', '-preset', 'slow', '-crf', '17',
           '-maxrate', '24M', '-bufsize', '48M', '-g', '60', '-bf', '2', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
           '-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709',
           '-c:a', 'aac', '-b:a', '192k', '-ar', str(SR), '-movflags', '+faststart', '-shortest', out)
        print('wrote', out, f'{os.path.getsize(out) / 1e6:.1f} MB')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main()
