import sounds from '../data/sounds.json';

interface SfxDef {
  n: number;
  gain: number;
  gap: number;
}
interface LoopDef {
  gain: number;
}

const SFX = sounds.sfx as unknown as Record<string, SfxDef>;
const LOOPS = sounds.loops as unknown as Record<string, LoopDef>;
const MUSIC = sounds.music as unknown as Record<string, LoopDef>;
const BASE = import.meta.env.BASE_URL + 'assets/audio/';

/** Equal-power fade curves, shared by every crossfade. */
const FADE_IN = new Float32Array(33);
const FADE_OUT = new Float32Array(33);
for (let i = 0; i <= 32; i++) {
  FADE_IN[i] = Math.sin((i / 32) * Math.PI * 0.5);
  FADE_OUT[i] = Math.cos((i / 32) * Math.PI * 0.5);
}

/**
 * A piece of sound that plays for ever. Rather than trust a compressed file to loop without a click, each pass
 * is faded into the next, so any recording loops cleanly in every browser.
 */
class Loop {
  readonly out: GainNode;
  private timer = 0;
  private stopped = false;

  constructor(private readonly ctx: AudioContext, private readonly buffer: AudioBuffer, dest: AudioNode, private readonly xf: number, gain: number) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(dest);
    this.level = gain;
  }

  private level: number;

  start(fade: number): void {
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(0, t);
    this.out.gain.linearRampToValueAtTime(this.level, t + fade);
    this.spawn(t, 0.05);
  }

  setLevel(v: number, over = 0.6): void {
    this.level = v;
    if (this.stopped) return;
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(v, t, over / 3);
  }

  private spawn(at: number, fade: number): void {
    const ctx = this.ctx;
    const when = Math.max(at, ctx.currentTime);
    const dur = this.buffer.duration;
    const xf = Math.min(this.xf, dur * 0.3);
    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.setValueCurveAtTime(FADE_IN, when, Math.max(0.02, fade));
    g.gain.setValueCurveAtTime(FADE_OUT, when + dur - xf, xf);
    src.connect(g).connect(this.out);
    src.start(when);
    src.stop(when + dur + 0.1);
    const next = when + dur - xf;
    this.timer = window.setTimeout(() => {
      if (!this.stopped) this.spawn(next, xf);
    }, Math.max(0, (next - ctx.currentTime - 1.5) * 1000));
  }

  stop(fade: number): void {
    if (this.stopped) return;
    this.stopped = true;
    clearTimeout(this.timer);
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(0, t, fade / 3);
    window.setTimeout(() => this.out.disconnect(), fade * 1000 + 600);
  }
}

/** Everything you hear: one-shot effects with variations, looping ambience, and music that crossfades between places. */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private ambBus!: GainNode;
  private readonly buffers = new Map<string, AudioBuffer | null>();
  private readonly pending = new Map<string, Promise<AudioBuffer | null>>();
  private readonly last = new Map<string, number>();
  private readonly lastPick = new Map<string, number>();
  private voices = 0;
  private musicOn = true;
  private soundOn = true;
  private wantMusic: string | null = null;
  private curMusic: { name: string; loop: Loop } | null = null;
  private wantAmb: string | null = null;
  private curAmb: { name: string; loop: Loop } | null = null;
  private fireLoop: Loop | null = null;
  private fireLevel = 0;
  private duckUntil = 0;

  /** Call from a real tap or key press: browsers will not make a sound before one. */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC({ latencyHint: 'interactive' });
      this.ctx = ctx;
      const master = ctx.createDynamicsCompressor();
      master.threshold.value = -10;
      master.knee.value = 12;
      master.ratio.value = 4;
      master.attack.value = 0.004;
      master.release.value = 0.2;
      master.connect(ctx.destination);
      // every sound is placed by loudness in sounds.json (tools/audio.py mix); this is the one overall volume
      const mix = ctx.createGain();
      mix.gain.value = 1.6;
      mix.connect(master);
      this.sfxBus = ctx.createGain();
      this.musicBus = ctx.createGain();
      this.ambBus = ctx.createGain();
      this.sfxBus.connect(mix);
      this.musicBus.connect(mix);
      this.ambBus.connect(mix);
      this.applySwitches(0);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) void ctx.suspend();
        else void ctx.resume();
      });
      this.preload();
      if (this.wantMusic) this.music(this.wantMusic);
      if (this.wantAmb) this.ambience(this.wantAmb);
      if (this.fireLevel > 0) this.fire(this.fireLevel);
    }
    if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume();
  }

  setSwitches(music: boolean, sound: boolean): void {
    this.musicOn = music;
    this.soundOn = sound;
    if (this.ctx) this.applySwitches(0.25);
  }

  private applySwitches(over: number): void {
    const t = this.ctx!.currentTime;
    this.musicBus.gain.setTargetAtTime(this.musicOn ? 1 : 0, t, over / 3 + 0.001);
    this.sfxBus.gain.setTargetAtTime(this.soundOn ? 1 : 0, t, over / 3 + 0.001);
    this.ambBus.gain.setTargetAtTime(this.soundOn ? 1 : 0, t, over / 3 + 0.001);
  }

  private load(path: string): Promise<AudioBuffer | null> {
    const have = this.pending.get(path);
    if (have) return have;
    const p = (async (): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch(BASE + path);
        if (!res.ok || !(res.headers.get('content-type') ?? '').includes('audio')) return null;
        const data = await res.arrayBuffer();
        return await this.ctx!.decodeAudioData(data);
      } catch {
        return null;
      }
    })();
    this.pending.set(path, p);
    void p.then((b) => this.buffers.set(path, b));
    return p;
  }

  private preload(): void {
    const all: string[] = [];
    for (const [name, d] of Object.entries(SFX)) for (let i = 1; i <= d.n; i++) all.push(`sfx/${name}_${i}.mp3`);
    let i = 0;
    const next = (): void => {
      if (i >= all.length) return;
      void this.load(all[i++]).then(next);
    };
    for (let k = 0; k < 6; k++) next();
  }

  /** One-shot effect. `pan` runs from -1 (left edge of the screen) to 1. */
  sfx(name: string, pan = 0, gain = 1): void {
    const ctx = this.ctx;
    const d = SFX[name];
    if (!ctx || !d || !this.soundOn || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - (this.last.get(name) ?? -9) < d.gap) return;
    if (this.voices > 26) return;
    let pick = 1 + Math.floor(Math.random() * d.n);
    if (d.n > 1 && pick === this.lastPick.get(name)) pick = (pick % d.n) + 1;
    const buf = this.buffers.get(`sfx/${name}_${pick}.mp3`);
    if (!buf) return;
    this.last.set(name, now);
    this.lastPick.set(name, pick);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    // short sounds get a little pitch scatter so a volley never sounds like one sample repeated
    if (d.gap < 0.5) src.playbackRate.value = 0.93 + Math.random() * 0.14;
    const g = ctx.createGain();
    g.gain.value = d.gain * gain;
    let node: AudioNode = src.connect(g);
    if (pan !== 0 && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.8, Math.min(0.8, pan * 0.8));
      node = node.connect(p);
    }
    node.connect(this.sfxBus);
    this.voices++;
    src.onended = () => {
      this.voices--;
    };
    src.start();
    if (d.gap >= 2) this.duck(buf.duration);
  }

  /** Pull the music down for a moment so a fanfare can be heard. */
  duck(seconds: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.curMusic) return;
    this.duckUntil = ctx.currentTime + seconds;
    const g = this.curMusic.loop.out.gain;
    const lv = MUSIC[this.curMusic.name]?.gain ?? 0.5;
    g.cancelScheduledValues(ctx.currentTime);
    g.setTargetAtTime(lv * 0.2, ctx.currentTime, 0.12);
    g.setTargetAtTime(lv, this.duckUntil, 0.6);
  }

  music(name: string | null): void {
    this.wantMusic = name;
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.curMusic?.name === name) return;
    if (this.curMusic) {
      this.curMusic.loop.stop(1.6);
      this.curMusic = null;
    }
    if (!name || !MUSIC[name]) return;
    void this.load(`music/${name}.mp3`).then((buf) => {
      if (!buf || this.wantMusic !== name || this.curMusic) return;
      const loop = new Loop(ctx, buf, this.musicBus, 3.0, MUSIC[name].gain);
      loop.start(1.2);
      this.curMusic = { name, loop };
      // keep only the piece that is playing in memory
      for (const k of [...this.buffers.keys()]) {
        if (k.startsWith('music/') && k !== `music/${name}.mp3`) {
          this.buffers.delete(k);
          this.pending.delete(k);
        }
      }
    });
  }

  ambience(name: string | null): void {
    this.wantAmb = name;
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.curAmb?.name === name) return;
    if (this.curAmb) {
      this.curAmb.loop.stop(1.5);
      this.curAmb = null;
    }
    if (!name || !LOOPS[name]) return;
    void this.load(`loops/${name}.mp3`).then((buf) => {
      if (!buf || this.wantAmb !== name || this.curAmb) return;
      const loop = new Loop(ctx, buf, this.ambBus, 2.0, LOOPS[name].gain);
      loop.start(1.5);
      this.curAmb = { name, loop };
    });
  }

  /** How much fire is burning on the field, 0 to 1: the crackle of the braziers follows it. */
  fire(level: number): void {
    this.fireLevel = level;
    const ctx = this.ctx;
    if (!ctx) return;
    if (level <= 0) {
      this.fireLoop?.stop(1);
      this.fireLoop = null;
      return;
    }
    const lv = LOOPS.fire.gain * (0.35 + 0.65 * Math.min(1, level));
    if (this.fireLoop) {
      this.fireLoop.setLevel(lv);
      return;
    }
    void this.load('loops/fire.mp3').then((buf) => {
      if (!buf || this.fireLoop || this.fireLevel <= 0) return;
      this.fireLoop = new Loop(ctx, buf, this.ambBus, 1.5, lv);
      this.fireLoop.start(1.2);
    });
  }
}
