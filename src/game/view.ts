import { angDiff, clamp, easeOutBack, lerp, sat } from '../core/math';
import { EMBER, MECH, SOLDIERS, TOWERS } from '../data/defs';
import type { LayoutData, LevelTheme, TowerKind } from '../data/types';
import type { Anim, TowerMarks } from '../render/atlas';
import type { Renderer } from '../render/renderer';
import type { MechEvent } from '../sim/mech';
import type { PathSample } from '../sim/path';
import { LANE_PX, hopPhase, type Enemy, type GameEvent, type Soldier, type Tower, type World } from '../sim/world';
import { spriteOf } from './sprites';

/** Things the view asks the rest of the game to do. */
export interface ViewHooks {
  sfx(name: string, mapX?: number, gain?: number): void;
  coin(mapX: number, mapY: number, amount: number): void;
  /** A foe has reached the lantern and taken `lives` from it. */
  lifeLost(mapX: number, mapY: number, lives: number): void;
}

/** The sound each kind of voice makes when its owner goes. */
const VOICE = { goblin: 'goblin_die', squeak: 'squeak', splash: 'splash', bat: 'bat_die' } as const;
const tmpS: PathSample = { x: 0, y: 0, tx: 1, ty: 0 };
/** Which way each drawing of a cannon turntable points, degrees clockwise on screen from "right". */
const CANNON_ANGLES = [
  [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330],
  [0, 30, 60, 90, 120, 165, 180, 210, 240, 270, 300, 330],
  [0, 25, 55, 90, 125, 155, 180, 195, 235, 270, 305, 335],
];
const FLY_ALT = 1.55;
/**
 * Standing about: the settled drawings from each fighter's own sheet, held as a slow moving hold
 * (drawing number, seconds held).
 */
const IDLE: Record<string, number[][]> = {
  wickguard: [[0, 1.3], [7, 0.2], [6, 1.1], [7, 0.2]],
  lamplighter: [[0, 1.5], [1, 0.24], [7, 1.2], [1, 0.24]],
};
function idleFrame(seq: number[][], t: number): number {
  let total = 0;
  for (const s of seq) total += s[1];
  let u = t % total;
  for (const s of seq) {
    if (u < s[1]) return s[0];
    u -= s[1];
  }
  return seq[0][0];
}
/** Time on "threes": idle movement steps like held cels rather than gliding. */
const held = (t: number): number => Math.floor(t * 8) / 8;

interface EnemyView {
  /** The sprite set it is drawn with, and the scale that brings that set to this foe's height. */
  sprite: string;
  scale: number;
  t: number;
  dir: 0 | 1 | 2;
  flip: boolean;
  act: number;
  atkSeq: number;
  healSeq: number;
  hitSeq: number;
  flash: number;
  /** Seconds before another hit may flash this one again. */
  cool: number;
  lastStep: number;
}
interface SoldierView {
  t: number;
  /** Seconds spent standing still, and this one's own offset so a squad never moves as one. */
  idle: number;
  ph: number;
  dir: 0 | 1 | 2;
  act: number;
  atkSeq: number;
  hitSeq: number;
  flash: number;
}
interface TowerView {
  shotSeq: number;
  since: number;
  shooter: number;
  angle: number;
  recoil: number;
  slices: number;
  wasBuilding: boolean;
  pop: number;
  fromLevel: number;
  glow: number;
}
interface Fx {
  an: Anim;
  x: number;
  y: number;
  t: number;
  scale: number;
  rot: number;
  key: number;
  add: number;
  flipY: boolean;
  speed: number;
  vy: number;
  tint: number;
}
/** A foe that has got past the defence, in the air on its way to the flame. */
interface Leaper {
  an: Anim;
  fr: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number;
  dur: number;
  arc: number;
  scale: number;
  flip: boolean;
  boss: boolean;
  lives: number;
  r: number;
  g: number;
  b: number;
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  len: number;
  /** Ice rather than fire. */
  cold?: boolean;
}
/** A loose drawn scrap thrown into the air: straw off the bale. */
interface Bit {
  an: Anim;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  t: number;
  life: number;
  scale: number;
  key: number;
}
interface Corpse {
  an: Anim;
  x: number;
  y: number;
  t: number;
  scale: number;
  flip: boolean;
  alt: number;
  r: number;
  g: number;
  b: number;
}
interface Flash {
  x: number;
  y: number;
  radius: number;
  r: number;
  g: number;
  b: number;
  power: number;
  t: number;
  dur: number;
}
interface Bolt {
  pts: number[];
  t: number;
  dur: number;
}
interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  ph: number;
}
interface LightRec {
  x: number;
  y: number;
  radius: number;
  power: number;
}

export interface Selection {
  hoverPad: number;
  pad: number;
  tower: Tower | null;
  ghost: TowerKind | null;
  rally: boolean;
  /** A spell being aimed, or the level's own power ('power') when that is one you aim. */
  spell: 'ember' | 'watch' | 'power' | null;
  pointerX: number;
  pointerY: number;
  spellOk: boolean;
}

export class GameView {
  readonly sel: Selection = { hoverPad: -1, pad: -1, tower: null, ghost: null, rally: false, spell: null, pointerX: 0, pointerY: 0, spellOk: true };
  shake = 0;
  private readonly ev = new Map<number, EnemyView>();
  private readonly sv = new Map<number, SoldierView>();
  private readonly tv = new Map<number, TowerView>();
  private fx: Fx[] = [];
  private corpses: Corpse[] = [];
  private flashes: Flash[] = [];
  private bolts: Bolt[] = [];
  private scorch: { x: number; y: number; t: number; s: number }[] = [];
  private motes: Mote[] = [];
  private leapers: Leaper[] = [];
  private sparks: Spark[] = [];
  /** Lives the sim has already taken whose taker has not reached the flame yet: the counter waits for the hit. */
  livesInFlight = 0;
  /** How much darker than daylight the level's own colour model is: lifts the cels of a night level a little. */
  private readonly lift: number;
  private lights: LightRec[] = [];
  private readonly ppu: number;
  private readonly kk: number;
  private time = 0;
  /** 0..1, how tall the lantern flame stands; follows lives with a lag. */
  private flame = 1;
  private gutter = 0;
  private readonly A: Record<string, Anim> = {};
  private ringA = 0;
  /** Drawings for the level's own mechanism (whichever of them have been drawn). */
  private readonly MA: Record<string, Anim> = {};
  private bits: Bit[] = [];
  private baleAng = 0;
  private baleRoll = 0;
  private strawT = 0;
  private wallFlash = 0;
  private lensT = 0;
  private puffT = 0;
  private forkSide: [number, number] = [-1, 1];
  private lx = 0;
  private ly = 0;
  private llv = 0;

  constructor(private readonly r: Renderer, private readonly world: World, private readonly layout: LayoutData, private readonly theme: LevelTheme, private readonly hooks: ViewHooks) {
    this.ppu = layout.ppu;
    this.kk = layout.k;
    r.world.ppu = this.ppu;
    r.shadows.ppu = this.ppu;
    const lum = theme.ambient[0] * 0.3 + theme.ambient[1] * 0.59 + theme.ambient[2] * 0.11;
    this.lift = clamp((0.98 - lum) * 1.15, 0.1, 0.42);
    for (const n of ['flame', 'puff', 'explosion', 'flash', 'spark', 'ember_hit', 'coin', 'meteor', 'heal', 'sparkle']) this.A[n] = r.atlas.get('fx.' + n);
    for (const n of ['scaffold', 'arrow', 'bomb', 'block', 'mallet', 'flag', 'scorch', 'shield', 'lantern']) this.A[n] = r.atlas.get('prop.' + n);
    for (const n of ['jet', 'shatter']) if (r.atlas.has('fx.' + n)) this.A[n] = r.atlas.get('fx.' + n);
    for (const n of ['brazier', 'bale', 'signpost', 'ice', 'buoy', 'straw', 'raft']) if (r.atlas.has('mech.' + n)) this.MA[n] = r.atlas.get('mech.' + n);
    const f = world.mech.fork;
    if (f) {
      // which side of the post each arm of the road leaves by, so the lamp hangs over the road it lights
      const a = Math.sign(f.arms[0].x - f.x) || -1;
      const b = Math.sign(f.arms[1].x - f.x) || 1;
      this.forkSide = a !== b ? [a, b] : f.arms[0].x < f.arms[1].x ? [-1, 1] : [1, -1];
    }
  }

  private heightScale(sprite: string, height: number): number {
    return height / this.r.atlas.heightOf(sprite);
  }

  private px(x: number): number {
    return x * this.ppu;
  }

  private py(y: number): number {
    return y * this.ppu * this.kk;
  }

  // ----------------------------------------------------------------------------------------- events
  handle(events: GameEvent[]): void {
    for (const e of events) {
      switch (e.type) {
        case 'kill': {
          const en = e.enemy;
          const v = this.ev.get(en.id);
          const sprite = v ? v.sprite : spriteOf(this.r.atlas, en.def);
          const name = sprite + '.death';
          const x = this.px(en.x);
          const y = this.py(en.y);
          if (this.r.atlas.has(name)) {
            this.lightAt(x, y);
            const tint = this.tintFor(Math.max(this.llv, 0.16), 0.45);
            this.corpses.push({ an: this.r.atlas.get(name), x, y, t: 0, scale: this.heightScale(sprite, en.def.height), flip: v ? v.flip : false, alt: en.flying ? FLY_ALT : 0, r: tint[0], g: tint[1], b: tint[2] });
          } else this.spawnFx('puff', x, y, 0.7, y + 2);
          this.ev.delete(en.id);
          if (e.bounty > 0) this.hooks.coin(x, y - en.def.height * this.ppu * 0.5, e.bounty);
          this.hooks.sfx(en.def.boss ? 'boss_die' : VOICE[en.def.voice ?? 'goblin'], x);
          if (en.def.boss) {
            this.shake = Math.max(this.shake, 1);
            this.spawnFx('puff', x, y, 2.2, y + 2);
          }
          break;
        }
        case 'leak': {
          // through the gate: it springs at the lantern, and the hit lands when it gets there
          const en = e.enemy;
          const sprite = this.ev.get(en.id)?.sprite ?? spriteOf(this.r.atlas, en.def);
          const boss = !!en.def.boss;
          const L = this.layout.lantern;
          const x = this.px(en.x);
          const gy = this.py(en.y);
          const atk = sprite + '.attack';
          const pounce = this.r.atlas.has(atk);
          const an = pounce ? this.r.atlas.get(atk) : this.r.atlas.get(sprite + (en.flying ? '.fly_side' : '.walk_side'));
          this.lightAt(x, gy);
          const tint = this.tintFor(Math.max(this.llv, 0.35), 0.45);
          // the big one only has to reach up; the rest have to jump for it
          const reach = boss ? 0.34 : 1;
          this.leapers.push({
            an, fr: pounce ? Math.min(an.n - 1, Math.round(an.n * 0.3)) : 0,
            x0: x, y0: gy - (en.flying ? FLY_ALT * this.ppu : 0),
            x1: lerp(x, L[0], reach), y1: lerp(gy, L[1] + this.layout.flameH * 0.25, reach),
            t: 0, dur: boss ? 0.5 : 0.4, arc: (boss ? 0.35 : 0.95) * this.ppu,
            scale: this.heightScale(sprite, en.def.height), flip: L[0] < x, boss, lives: e.lives, r: tint[0], g: tint[1], b: tint[2],
          });
          this.livesInFlight += e.lives;
          if (!en.flying) this.spawnFx('puff', x, gy, boss ? 1.7 : 0.6, gy + 2);
          this.shake = Math.max(this.shake, boss ? 0.5 : 0.1);
          this.ev.delete(en.id);
          break;
        }
        case 'shoot': {
          const t = e.tower;
          const tx = this.px(t.x);
          if (t.kind === 'archer') this.hooks.sfx('bow', tx);
          else if (t.kind === 'bombard') {
            this.hooks.sfx('cannon', tx);
            this.shake = Math.max(this.shake, 0.12 + t.level * 0.05);
          } else this.hooks.sfx('zap', tx);
          break;
        }
        case 'arrowEnd': {
          const x = this.px(e.x);
          const y = this.py(e.y);
          const h = e.enemy ? e.enemy.def.height * 0.5 * this.ppu + (e.enemy.flying ? FLY_ALT * this.ppu : 0) : 0;
          this.spawnFx('ember_hit', x, y - h, 0.7, y + 3);
          if (e.hit) this.hooks.sfx('arrow_hit', x);
          break;
        }
        case 'blast': {
          const x = this.px(e.x);
          const y = this.py(e.y);
          const s = e.from === 'meteor' ? 0.9 : 0.8 + e.level * 0.18;
          this.spawnFx('explosion', x, y, s, y + 6);
          this.scorch.push({ x, y, t: 0, s: s * 0.8 });
          if (this.scorch.length > 24) this.scorch.shift();
          this.flashes.push({ x, y: y - 40, radius: 560 * s, r: 1, g: 0.72, b: 0.36, power: 0.95, t: 0, dur: 0.38 });
          this.shake = Math.max(this.shake, e.from === 'meteor' ? 0.3 : 0.22 + e.level * 0.08);
          this.hooks.sfx(e.from === 'meteor' ? 'meteor' : 'boom', x);
          break;
        }
        case 'bolt': {
          const t = e.tower;
          const m = this.marks(t);
          const pts: number[] = [];
          const cx = this.px(t.x) + (m.crystal ? m.crystal[0] : 0) * this.ppu;
          const cy = this.py(t.y) + (m.crystal ? m.crystal[1] : -2) * this.ppu;
          pts.push(cx, cy);
          for (const en of e.chain) {
            const x = this.px(en.x);
            const y = this.py(en.y) - (en.def.height * 0.5 + (en.flying ? FLY_ALT : 0)) * this.ppu;
            pts.push(x, y);
            this.spawnFx('spark', x, y, 0.75 + (en.def.boss ? 0.6 : 0), this.py(en.y) + 4);
          }
          this.bolts.push({ pts, t: 0, dur: 0.24 });
          this.flashes.push({ x: cx, y: cy + 120, radius: 420, r: 0.55, g: 0.78, b: 1, power: 0.7, t: 0, dur: 0.3 });
          this.flashes.push({ x: pts[2], y: pts[3] + 40, radius: 380, r: 0.55, g: 0.78, b: 1, power: 0.7, t: 0, dur: 0.3 });
          const v = this.tv.get(t.id);
          if (v) v.glow = 1;
          break;
        }
        case 'build': {
          const t = e.tower;
          this.spawnFx('puff', this.px(t.x), this.py(t.y), 0.9, this.py(t.y) + 8);
          this.hooks.sfx('build_start', this.px(t.x));
          break;
        }
        case 'upgrade': {
          const t = e.tower;
          const v = this.tview(t);
          v.fromLevel = t.level - 1;
          v.slices = 0;
          this.spawnFx('puff', this.px(t.x), this.py(t.y), 0.9, this.py(t.y) + 8);
          this.hooks.sfx('build_start', this.px(t.x));
          break;
        }
        case 'ready': {
          const t = e.tower;
          const v = this.tview(t);
          v.pop = 1;
          v.fromLevel = t.level;
          const x = this.px(t.x);
          const y = this.py(t.y);
          this.spawnFx('puff', x, y, 1.15, y + 9);
          this.spawnFx('sparkle', x, y - this.marks(t).height * this.ppu * 0.8, 1.1, y + 10);
          this.hooks.sfx('build_done', x);
          break;
        }
        case 'sell': {
          const t = e.tower;
          const x = this.px(t.x);
          const y = this.py(t.y);
          this.spawnFx('puff', x, y, 1.2, y + 8);
          this.hooks.coin(x, y - 100, e.refund);
          this.hooks.sfx('sell', x);
          this.tv.delete(t.id);
          break;
        }
        case 'soldierDie': {
          const s = e.soldier;
          const x = this.px(s.x);
          const y = this.py(s.y);
          const v = this.sv.get(s.id);
          if (e.faded) this.spawnFx('puff', x, y, 0.55, y + 2);
          else {
            const tint = this.tintFor(0.4);
            this.corpses.push({ an: this.r.atlas.get(s.kind + '.death'), x, y, t: 0, scale: this.heightScale(s.kind, SOLDIERS[s.kind].height), flip: s.faceX < 0, alt: 0, r: tint[0], g: tint[1], b: tint[2] });
            this.hooks.sfx('soldier_down', x);
          }
          if (v) this.sv.delete(s.id);
          break;
        }
        case 'soldierOut':
          if (e.soldier.kind === 'lamplighter') this.spawnFx('puff', this.px(e.soldier.x), this.py(e.soldier.y), 0.6, this.py(e.soldier.y) + 2);
          break;
        case 'melee':
          this.hooks.sfx(e.by === 'soldier' ? 'sword' : 'thud', this.px(e.x));
          break;
        case 'heal': {
          for (const o of e.targets) this.spawnFx('heal', this.px(o.x), this.py(o.y) - o.def.height * this.ppu * 0.3, 0.6, this.py(o.y) + 3);
          this.hooks.sfx('heal', this.px(e.enemy.x));
          break;
        }
        case 'spell':
          this.hooks.sfx(e.kind === 'ember' ? 'spell_ember' : 'spell_watch', this.px(e.x));
          break;
        case 'rally':
          this.hooks.sfx('rally', this.px(e.tower.rallyX));
          break;
        case 'spawn':
          if (e.enemy.def.boss) this.hooks.sfx('boss_roar', this.px(e.enemy.x));
          break;
        case 'enrage': {
          const en = e.enemy;
          const x = this.px(en.x);
          const y = this.py(en.y);
          const f = this.spawnFx('puff', x, y - en.def.height * this.ppu * 0.9, 0.5, y + 3);
          f.vy = -70;
          this.hooks.sfx('enrage', x);
          break;
        }
        case 'summon': {
          for (const c of e.helpers) this.spawnFx('puff', this.px(c.x), this.py(c.y), 0.6, this.py(c.y) + 2);
          this.hooks.sfx('summon', this.px(e.enemy.x));
          const v = this.ev.get(e.enemy.id);
          if (v) v.act = 0;
          break;
        }
        case 'mech':
          this.mechEvent(e.what, this.px(e.x), this.py(e.y));
          break;
        default:
          break;
      }
    }
  }

  private marks(t: Tower): TowerMarks {
    return this.r.atlas.towers[t.kind + '_' + (t.level + 1)];
  }

  private tview(t: Tower): TowerView {
    let v = this.tv.get(t.id);
    if (!v) {
      v = { shotSeq: t.shotSeq, since: 9, shooter: 0, angle: 0.6, recoil: 0, slices: 0, wasBuilding: true, pop: 0, fromLevel: -1, glow: 0 };
      this.tv.set(t.id, v);
    }
    return v;
  }

  private spawnFx(name: string, x: number, y: number, scale: number, key: number, rot = 0, flipY = false, add = 0): Fx {
    const f: Fx = { an: this.A[name], x, y, t: 0, scale, rot, key, add, flipY, speed: 1, vy: 0, tint: 1 };
    this.fx.push(f);
    return f;
  }

  /** The pounce lands: the flame is hit, sparks fly, smoke comes off the wick, and the life is counted. */
  private strike(l: Leaper): void {
    const L = this.layout.lantern;
    const fh = this.layout.flameH;
    this.livesInFlight = Math.max(0, this.livesInFlight - l.lives);
    this.gutter = 1;
    this.shake = Math.max(this.shake, l.boss ? 1 : Math.min(0.8, 0.46 + 0.08 * l.lives));
    const smoke = this.spawnFx('puff', L[0], L[1] + fh * 0.3, l.boss ? 1.5 : 0.85, 1e5 + 2);
    smoke.tint = 0.45;
    smoke.vy = -80;
    smoke.speed = 0.7;
    this.spawnFx('ember_hit', L[0], L[1] - fh * 0.35, l.boss ? 3.0 : 1.8, 1e5 + 3, 0, false, 0.35);
    const n = l.boss ? 30 : 12 + Math.min(8, l.lives * 2);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.9;
      const sp = (190 + Math.random() * 380) * (l.boss ? 1.25 : 1);
      this.sparks.push({ x: L[0] + (Math.random() - 0.5) * 26, y: L[1] - fh * 0.4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, t: 0, life: 0.4 + Math.random() * 0.45, len: 12 + Math.random() * 14 });
    }
    this.hooks.sfx('leak', L[0]);
    this.hooks.lifeLost(L[0], L[1] - fh, l.lives);
  }

  // ----------------------------------------------------------------------------------------- lighting helpers
  /** Firelight reaching a point on the ground: level in `llv`, and which way a shadow would be pushed in `lx, ly`. */
  private lightAt(x: number, y: number): void {
    let lv = 0;
    let sx = this.theme.shadowDir[0] * this.theme.shadowLen;
    let sy = this.theme.shadowDir[1] * this.theme.shadowLen;
    for (const L of this.lights) {
      const dx = x - L.x;
      const dy = (y - L.y) * 2;
      const q = (dx * dx + dy * dy) / (L.radius * L.radius);
      if (q >= 1) continue;
      const f = (1 - q) * (1 - q) * L.power;
      lv += f;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      // shadows stretch away from a fire, longer the nearer it burns
      sx += (dx / d) * f * 2.2;
      sy += ((dy / d) * f * 2.2) * 0.5;
    }
    const m = Math.hypot(sx, sy * 2);
    if (m > 1.35) {
      sx *= 1.35 / m;
      sy *= 1.35 / m;
    }
    this.lx = sx;
    this.ly = sy;
    this.llv = sat(lv * 1.5 * this.theme.lightGain + (1 - this.theme.lightGain) * 0.0);
  }

  private readonly tintOut: [number, number, number] = [1, 1, 1];
  /** The colour model a cel is painted with: the level's own away from fire, warm and bright beside it. */
  private tintFor(lv: number, own = 0): [number, number, number] {
    const a = this.theme.ambient;
    const w = this.theme.warm;
    const o = this.tintOut;
    // `own`: how much of its own paint a figure keeps in the dark (the night tints the scenery more than the cast)
    o[0] = lerp(lerp(a[0], 1, own), 1.0 + w[0] * 0.12, lv);
    o[1] = lerp(lerp(a[1], 1, own), 0.96 + w[1] * 0.08, lv);
    o[2] = lerp(lerp(a[2], 1, own), 0.86 + w[2] * 0.05, lv);
    return o;
  }

  // ----------------------------------------------------------------------------------------- per-frame update
  update(dt: number, simDt: number): void {
    this.time += dt;
    const w = this.world;
    for (const e of w.enemies) {
      let v = this.ev.get(e.id);
      if (!v) {
        const sprite = spriteOf(this.r.atlas, e.def);
        v = { sprite, scale: this.heightScale(sprite, e.def.height), t: Math.random() * 2, dir: 0, flip: false, act: -1, atkSeq: e.atkSeq, healSeq: e.healSeq, hitSeq: e.hitSeq, flash: 0, cool: 0, lastStep: -1 };
        this.ev.set(e.id, v);
      }
      const moving = !(e.blocker && e.engaged) && !e.atWall;
      const sp = w.speedOf(e) / e.def.speed;
      v.t += simDt * (moving ? 0.55 + 0.45 * sp : 1);
      if (v.act >= 0) v.act += simDt;
      if (e.atkSeq !== v.atkSeq) {
        v.atkSeq = e.atkSeq;
        v.act = 0;
      }
      if (e.healSeq !== v.healSeq) {
        v.healSeq = e.healSeq;
        v.act = 0;
      }
      if (e.hitSeq !== v.hitSeq) {
        v.hitSeq = e.hitSeq;
        // a foe under steady fire blinks now and then rather than turning white; the big ones blink least
        if (v.cool <= 0) {
          v.flash = 1;
          v.cool = e.def.boss ? 0.45 : 0.2;
        }
      }
      v.cool -= dt;
      v.flash = Math.max(0, v.flash - dt * 9);
      // facing: pick the drawing set from the way the road runs on screen, with a little stickiness
      const sx = e.tx;
      const sy = e.ty * this.kk;
      if (moving) {
        const ax = Math.abs(sx);
        const ay = Math.abs(sy);
        const side = v.dir === 0 ? ax > ay * 0.55 : ax > ay * 0.85;
        v.dir = side ? 0 : sy > 0 ? 1 : 2;
        if (Math.abs(sx) > 0.12) v.flip = sx < 0;
      } else if (e.blocker) {
        v.dir = 0;
        v.flip = e.blocker.x < e.x;
      }
    }
    for (const s of w.soldiers) {
      let v = this.sv.get(s.id);
      if (!v) {
        v = { t: Math.random(), idle: 0, ph: Math.random(), dir: 0, act: -1, atkSeq: s.atkSeq, hitSeq: s.hitSeq, flash: 0 };
        this.sv.set(s.id, v);
      }
      v.t += simDt;
      v.idle = v.act < 0 && Math.abs(s.vx) + Math.abs(s.vy) <= 0.2 && s.state === 'idle' ? v.idle + simDt : 0;
      if (v.act >= 0) v.act += simDt;
      if (s.atkSeq !== v.atkSeq) {
        v.atkSeq = s.atkSeq;
        v.act = 0;
      }
      if (s.hitSeq !== v.hitSeq) {
        v.hitSeq = s.hitSeq;
        if (v.flash < 0.3) v.flash = 1;
      }
      v.flash = Math.max(0, v.flash - dt * 8);
      const ax = Math.abs(s.vx);
      const ay = Math.abs(s.vy * this.kk);
      if (ax + ay > 0.2) v.dir = ax > ay * 0.6 ? 0 : s.vy > 0 ? 1 : 2;
      else v.dir = 0;
    }
    for (const t of w.towers) {
      const v = this.tview(t);
      v.since += simDt;
      v.recoil = Math.max(0, v.recoil - simDt * 3.2);
      v.pop = Math.max(0, v.pop - dt * 3);
      v.glow = Math.max(0, v.glow - dt * 3);
      if (t.shotSeq !== v.shotSeq) {
        v.shotSeq = t.shotSeq;
        v.since = 0;
        v.shooter ^= 1;
        v.recoil = 1;
        if (t.kind === 'bombard') {
          const m = this.marks(t);
          const gx = this.px(t.x) + (m.gun ? m.gun[0] : 0) * this.ppu;
          const gy = this.py(t.y) + (m.gun ? m.gun[1] : -1.5) * this.ppu;
          const a = Math.atan2(this.py(t.aimY) - this.py(t.y), this.px(t.aimX) - this.px(t.x));
          v.angle = a;
          const len = (0.62 + t.level * 0.14) * this.ppu;
          const mx = gx + Math.cos(a) * len;
          const my = gy + Math.sin(a) * len * 0.8 - 0.22 * this.ppu;
          this.spawnFx('flash', mx, my, 0.55 + t.level * 0.12, this.py(t.y) + 0.35, a, Math.cos(a) < 0);
          this.flashes.push({ x: mx, y: my + 150, radius: 620, r: 1, g: 0.78, b: 0.45, power: 0.9, t: 0, dur: 0.22 });
        }
      }
      if (t.kind === 'bombard' && t.buildT <= 0) {
        const want = Math.atan2(this.py(t.aimY) - this.py(t.y), this.px(t.aimX) - this.px(t.x));
        v.angle += angDiff(v.angle, want) * Math.min(1, simDt * 7);
      }
      // building: the storeys land one after another
      if (t.buildT > 0) {
        const p = 1 - t.buildT / t.buildDur;
        const want = p < 0.2 ? 0 : Math.min(4, 1 + Math.floor((p - 0.2) / 0.16));
        while (v.slices < want) {
          v.slices++;
          const x = this.px(t.x);
          const y = this.py(t.y);
          const h = this.marks(t).height * this.ppu * ((v.slices - 1) / 4);
          this.spawnFx('puff', x + (v.slices % 2 ? -30 : 30), y - h, 0.34, y + 9);
          this.hooks.sfx('hammer', x);
        }
        v.wasBuilding = true;
      } else if (v.wasBuilding) {
        v.wasBuilding = false;
        v.slices = 0;
      }
    }
    // tidy the records of things that are gone
    if (this.ev.size > w.enemies.length + 24) {
      const alive = new Set(w.enemies.map((e) => e.id));
      for (const id of this.ev.keys()) if (!alive.has(id)) this.ev.delete(id);
    }
    if (this.sv.size > w.soldiers.length + 12) {
      const alive = new Set(w.soldiers.map((s) => s.id));
      for (const id of this.sv.keys()) if (!alive.has(id)) this.sv.delete(id);
    }
    for (const f of this.fx) {
      f.t += simDt * f.speed;
      f.y += f.vy * simDt;
    }
    this.fx = this.fx.filter((f) => f.t < f.an.dur * f.an.n);
    for (const l of this.leapers) {
      l.t += simDt;
      if (l.t >= l.dur) this.strike(l);
    }
    this.leapers = this.leapers.filter((l) => l.t < l.dur);
    for (const p of this.sparks) {
      p.t += simDt;
      p.vy += 900 * simDt;
      p.vx *= 1 - 1.4 * simDt;
      p.x += p.vx * simDt;
      p.y += p.vy * simDt;
    }
    this.sparks = this.sparks.filter((p) => p.t < p.life);
    for (const b of this.bits) {
      b.t += simDt;
      b.vy += 620 * simDt;
      b.x += b.vx * simDt;
      b.y += b.vy * simDt;
      b.rot += b.vr * simDt;
    }
    this.bits = this.bits.filter((b) => b.t < b.life);
    this.stepMech(dt, simDt);
    for (const c of this.corpses) c.t += simDt;
    this.corpses = this.corpses.filter((c) => c.t < c.an.dur * c.an.n);
    for (const f of this.flashes) f.t += simDt;
    this.flashes = this.flashes.filter((f) => f.t < f.dur);
    for (const b of this.bolts) b.t += simDt;
    this.bolts = this.bolts.filter((b) => b.t < b.dur);
    for (const s of this.scorch) s.t += simDt;
    this.scorch = this.scorch.filter((s) => s.t < 14);
    const target = 0.28 + 0.72 * (Math.min(20, w.lives + this.livesInFlight) / 20);
    this.flame += (target - this.flame) * Math.min(1, dt * 2.5);
    this.gutter = Math.max(0, this.gutter - dt * 1.4);
    this.shake = Math.max(0, this.shake - dt * 2.6);
    const amp = (this.shake * this.shake * 16) / Math.max(0.2, this.r.cam.zoom);
    this.r.shakeX = (Math.random() - 0.5) * amp;
    this.r.shakeY = (Math.random() - 0.5) * amp;
    this.stepMotes(dt);
    const want = this.sel.tower || this.sel.pad >= 0 || this.sel.spell ? 1 : 0;
    this.ringA += (want - this.ringA) * Math.min(1, dt * 12);
  }

  private stepMotes(dt: number): void {
    const r = this.r;
    const kind = this.theme.weather;
    const want = kind === 'snow' ? 90 : kind === 'leaves' ? 26 : kind === 'fireflies' ? 34 : kind === 'petals' ? 30 : kind === 'sand' ? 46 : kind === 'stars' ? 40 : 30;
    const vw = r.vw / r.cam.zoom;
    const vh = r.vh / r.cam.zoom;
    const x0 = r.cam.x - vw / 2;
    const y0 = r.cam.y - vh / 2;
    while (this.motes.length < want) {
      const m: Mote = { x: x0 + Math.random() * vw, y: y0 + Math.random() * vh, vx: 0, vy: 0, life: Math.random() * 6, max: 4 + Math.random() * 5, size: 1, ph: Math.random() * 6.28 };
      if (kind === 'embers') {
        // most embers come off the lantern, the rest drift across the pass
        if (Math.random() < 0.6) {
          m.x = this.layout.lantern[0] + (Math.random() - 0.5) * 120;
          m.y = this.layout.lantern[1] - Math.random() * 120;
        }
        m.vx = 10 + Math.random() * 26;
        m.vy = -(30 + Math.random() * 50);
        m.size = 5 + Math.random() * 6;
      } else if (kind === 'leaves') {
        m.vx = -(40 + Math.random() * 50);
        m.vy = 35 + Math.random() * 40;
        m.size = 9 + Math.random() * 8;
        m.max = 7 + Math.random() * 5;
      } else if (kind === 'petals') {
        m.vx = 30 + Math.random() * 45;
        m.vy = 22 + Math.random() * 30;
        m.size = 8 + Math.random() * 6;
        m.max = 7 + Math.random() * 5;
      } else if (kind === 'sand') {
        m.vx = 170 + Math.random() * 150;
        m.vy = 14 + Math.random() * 22;
        m.size = 16 + Math.random() * 26;
        m.max = 2.5 + Math.random() * 2.5;
      } else if (kind === 'stars') {
        m.vx = (Math.random() - 0.5) * 8;
        m.vy = -(3 + Math.random() * 8);
        m.size = 4 + Math.random() * 5;
        m.max = 4 + Math.random() * 5;
      } else if (kind === 'fireflies') {
        m.vx = (Math.random() - 0.5) * 30;
        m.vy = (Math.random() - 0.5) * 18;
        m.size = 7 + Math.random() * 6;
        m.max = 5 + Math.random() * 6;
      } else {
        m.vx = -(14 + Math.random() * 30);
        m.vy = 55 + Math.random() * 60;
        m.size = 4 + Math.random() * 7;
        m.max = 6 + Math.random() * 5;
      }
      m.life = 0;
      this.motes.push(m);
    }
    for (const m of this.motes) {
      m.life += dt;
      m.ph += dt * 2.2;
      const sway = kind === 'sand' || kind === 'stars' ? 0.2 : 1;
      m.x += (m.vx + Math.sin(m.ph) * 18 * sway) * dt;
      m.y += (m.vy + Math.cos(m.ph * 0.7) * 8 * sway) * dt;
    }
    this.motes = this.motes.filter((m) => m.life < m.max && m.x > x0 - 200 && m.x < x0 + vw + 200 && m.y > y0 - 200 && m.y < y0 + vh + 200);
  }

  // ----------------------------------------------------------------------------------------- drawing
  draw(): void {
    const r = this.r;
    const w = this.world;
    const B = r.world;
    const S = r.shadows;
    const ppu = this.ppu;
    B.begin();
    S.begin();
    // the edge light comes from where the shadows point away from
    const am = this.theme.ambient;
    const rimK = clamp(this.lift * 1.5, 0.14, 0.6);
    B.setRim(-this.theme.shadowDir[0], this.theme.shadowDir[1], 1.7 * r.dpr, rimK, lerp(am[0], 1, 0.55), lerp(am[1], 1, 0.55), lerp(am[2], 1, 0.55));
    r.beginLights();
    this.lights.length = 0;
    const addLight = (x: number, y: number, radius: number, cr: number, cg: number, cb: number, power: number): void => {
      r.light(x, y, radius, cr, cg, cb, power);
      this.lights.push({ x, y, radius, power });
    };
    const flick = (seed: number, sp = 1): number => 0.86 + 0.09 * Math.sin(this.time * 9.1 * sp + seed) + 0.05 * Math.sin(this.time * 23.3 * sp + seed * 1.7);

    // --- the lantern
    const L = this.layout.lantern;
    const gut = this.gutter > 0 ? 1 - 0.55 * this.gutter * (0.6 + 0.4 * Math.sin(this.time * 46)) : 1;
    const flameLv = this.flame * gut;
    const warm = this.theme.warm;
    addLight(L[0], L[1] + 190, 1150 * (0.55 + 0.45 * flameLv), warm[0], warm[1], warm[2], 0.62 * flameLv * flick(1.3));
    r.setDim(L[0], L[1], 900, sat(1 - this.flame) * 0.75 + this.gutter * 0.12);
    {
      const an = this.A.flame;
      const natural = an.f[5] * (ppu / an.ppm);
      const sc = ((this.layout.flameH * 1.5) / natural) * (0.35 + 0.65 * flameLv);
      const fr = Math.floor(this.time / an.dur);
      B.put(an, fr, L[0], L[1] + 4, 1e5, sc, false, 1, 1, 1, 1, 0, 0.15);
    }
    for (const f of this.flashes) {
      const u = f.t / f.dur;
      addLight(f.x, f.y, f.radius, f.r, f.g, f.b, f.power * (1 - u) * (1 - u));
    }
    // --- towers' own fires
    for (const t of w.towers) {
      if (t.buildT > 0) continue;
      const m = this.marks(t);
      const x = this.px(t.x);
      const y = this.py(t.y);
      if (t.kind === 'archer' && m.flame) addLight(x + m.flame[0] * ppu, y + 40, 520, warm[0], warm[1], warm[2], 0.5 * flick(t.id));
      else if (t.kind === 'guard') addLight(x, y + 70, 330, warm[0], warm[1], warm[2], 0.3 * flick(t.id, 0.6));
      else if (t.kind === 'storm') addLight(x, y + 30, 360, 0.5, 0.74, 1, 0.2 + 0.4 * (this.tv.get(t.id)?.glow ?? 0));
    }
    for (const s of w.shots) {
      if (s.t < 0) continue;
      if (s.kind === 'arrow') addLight(this.px(s.x), this.py(s.y), 190, warm[0], warm[1], warm[2], 0.3);
      else if (s.kind === 'meteor') addLight(this.px(s.tx), this.py(s.ty), 420, 1, 0.7, 0.35, 0.3 + 0.5 * (s.t / s.dur));
    }
    for (const s of w.soldiers) addLight(this.px(s.x), this.py(s.y) + 10, s.kind === 'lamplighter' ? 250 : 200, warm[0], warm[1], warm[2], (s.kind === 'lamplighter' ? 0.24 : 0.17) * flick(s.id, 0.7));

    // --- ground marks
    for (let i = 0; i < this.scorch.length; i++) {
      const s = this.scorch[i];
      B.put(this.A.scorch, 0, s.x, s.y, -1e6 + i, s.s, false, 1, 1, 1, 0.7 * sat((14 - s.t) / 4));
    }

    // --- the level's own mechanism
    this.drawMech(addLight, flick);

    // --- towers
    for (const t of w.towers) this.drawTower(t);
    this.drawSelection();

    // --- soldiers
    for (const s of w.soldiers) this.drawSoldier(s);
    // --- enemies
    for (const e of w.enemies) this.drawEnemy(e);

    // --- the fallen play out their exits
    for (const c of this.corpses) {
      const fr = Math.min(c.an.n - 1, Math.floor(c.t / c.an.dur));
      B.put(c.an, fr, c.x, c.y - c.alt * ppu, c.y + 0.5, c.scale, c.flip, c.r, c.g, c.b, 1, 0, 0, 0, 1, 1, 1 + this.lift);
    }

    // --- shots
    for (const s of w.shots) {
      if (s.t < 0) continue;
      const u = Math.min(1, s.t / s.dur);
      if (s.kind === 'arrow') {
        const t = s.tower;
        let x0 = this.px(s.sx);
        let y0 = this.py(s.sy) - 2 * ppu;
        if (t && t.alive) {
          const m = this.marks(t);
          const a = m.archers ? m.archers[this.tv.get(t.id)?.shooter ?? 0] : [0, -2];
          x0 = this.px(t.x) + a[0] * ppu;
          y0 = this.py(t.y) + (a[1] - 0.55) * ppu;
        }
        const en = s.target;
        const hh = en ? (en.def.height * 0.55 + (en.flying ? FLY_ALT : 0)) * ppu : 0;
        const x1 = this.px(s.tx);
        const y1 = this.py(s.ty) - hh;
        const arc = Math.min(90, Math.hypot(x1 - x0, y1 - y0) * 0.12);
        const x = lerp(x0, x1, u);
        const y = lerp(y0, y1, u) - arc * 4 * u * (1 - u);
        const u2 = Math.min(1, u + 0.04);
        const xb = lerp(x0, x1, u2);
        const yb = lerp(y0, y1, u2) - arc * 4 * u2 * (1 - u2);
        B.putRot(this.A.arrow, 0, x, y, this.py(s.y) + 60, 0.9, Math.atan2(yb - y, xb - x));
      } else if (s.kind === 'shell') {
        const t = s.tower;
        let x0 = this.px(s.sx);
        let y0 = this.py(s.sy) - 1.6 * ppu;
        if (t && t.alive) {
          const m = this.marks(t);
          if (m.gun) {
            x0 = this.px(t.x) + m.gun[0] * ppu;
            y0 = this.py(t.y) + (m.gun[1] - 0.25) * ppu;
          }
        }
        const x1 = this.px(s.tx);
        const y1 = this.py(s.ty);
        const arc = (2.6 + Math.hypot(s.tx - s.sx, s.ty - s.sy) * 0.3) * ppu;
        const x = lerp(x0, x1, u);
        const y = lerp(y0, y1, u) - arc * u * (1 - u);
        const gy = lerp(this.py(s.sy), y1, u);
        B.put(this.A.bomb, 0, x, y, gy + 80, 0.85 + s.level * 0.15);
        S.rect(r.atlas.dot, lerp(this.px(s.sx), x1, u) - 26, gy - 9, 52, 18, 0, 1, 1, 1, 0.55);
      } else {
        const x = this.px(s.tx);
        const gy = this.py(s.ty);
        const y = gy - (1 - u) * (1 - u) * 9.5 * ppu - (1 - u) * 60;
        const an = this.A.meteor;
        B.put(an, Math.floor(this.time / an.dur), x + (1 - u) * 120, y, gy + 90, 1.05, false, 1, 1, 1, 1, 0, 0.12);
        S.rect(r.atlas.dot, x - 60 * u, gy - 20 * u, 120 * u, 40 * u, 0, 1, 1, 1, 0.5 * u);
      }
    }

    // --- drawn effects
    for (const f of this.fx) {
      const fr = Math.min(f.an.n - 1, Math.floor(f.t / f.an.dur));
      if (f.rot !== 0 || f.flipY) B.putRot(f.an, fr, f.x, f.y, f.key, f.scale, f.rot, f.tint, f.tint, f.tint, 1, f.add, f.flipY);
      else B.put(f.an, fr, f.x, f.y, f.key, f.scale, false, f.tint, f.tint, f.tint, 1, 0, f.add);
    }

    // --- foes in mid-pounce at the lantern, and what flies off the flame when they land
    for (const l of this.leapers) {
      const u = Math.min(1, l.t / l.dur);
      const x = lerp(l.x0, l.x1, u);
      const y = lerp(l.y0, l.y1, u) - l.arc * 4 * u * (1 - u);
      // stretched along the jump, the way a cel is drawn at speed
      const st = 1 + 0.1 * Math.sin(u * Math.PI);
      B.put(l.an, l.fr, x, y, 9e4, l.scale * (l.boss ? 1 : lerp(1, 0.86, u)), l.flip, l.r, l.g, l.b, 1, 0, 0, 0, 1, st, 1 + this.lift);
    }
    for (const p of this.sparks) {
      const u = p.t / p.life;
      const a = 1 - u * u;
      const ang = Math.atan2(p.vy, p.vx);
      if (p.cold) B.rect(r.atlas.white, p.x, p.y, p.len * (1 - 0.5 * u), 5, 2.5e5, 0.82, 0.94, 1, a, 0.3, ang);
      else B.rect(r.atlas.white, p.x, p.y, p.len * (1 - 0.5 * u), 4, 2.5e5, 1, 0.55 + 0.3 * (1 - u), 0.2, a, 0.7, ang);
    }
    for (const b of this.bits) {
      const u = b.t / b.life;
      B.putRot(b.an, 0, b.x, b.y, b.key, b.scale, b.rot, 1, 1, 1, sat((1 - u) * 3));
    }

    // --- lightning: a thin two-tone line, redrawn with a new jitter on every held frame
    for (const b of this.bolts) {
      const hold = Math.floor(b.t * 14);
      const a = b.t < b.dur * 0.7 ? 1 : 1 - (b.t - b.dur * 0.7) / (b.dur * 0.3);
      let seed = hold * 7.13 + b.pts[0];
      const rnd = (): number => {
        seed = (seed * 9301 + 49297) % 233280;
        return seed / 233280 - 0.5;
      };
      for (let i = 0; i + 3 < b.pts.length; i += 2) {
        const ax = b.pts[i];
        const ay = b.pts[i + 1];
        const bx = b.pts[i + 2];
        const by = b.pts[i + 3];
        const len = Math.hypot(bx - ax, by - ay);
        const n = Math.max(3, Math.round(len / 46));
        let px = ax;
        let py = ay;
        for (let k = 1; k <= n; k++) {
          const u = k / n;
          const j = k === n ? 0 : 30;
          const qx = lerp(ax, bx, u) + rnd() * j;
          const qy = lerp(ay, by, u) + rnd() * j;
          const ang = Math.atan2(qy - py, qx - px);
          const sl = Math.hypot(qx - px, qy - py);
          B.rect(r.atlas.white, px, py, sl, 9, 2e5, 0.45, 0.72, 1, a * 0.95, 0, ang);
          B.rect(r.atlas.white, px, py, sl, 3.4, 2e5 + 1, 1, 1, 1, a, 0, ang);
          px = qx;
          py = qy;
        }
      }
    }

    // --- air
    this.drawMotes();
  }

  private drawMotes(): void {
    const B = this.r.world;
    const dot = this.r.atlas.dot;
    const wh = this.r.atlas.white;
    const kind = this.theme.weather;
    for (const m of this.motes) {
      const u = m.life / m.max;
      const a = Math.min(1, u * 6) * Math.min(1, (1 - u) * 3);
      if (kind === 'embers') B.rect(dot, m.x, m.y, m.size, m.size, 3e5, 1, 0.62, 0.22, a * 0.85, 0.8);
      else if (kind === 'fireflies') B.rect(dot, m.x, m.y, m.size, m.size, 3e5, 0.85, 1, 0.45, a * (0.45 + 0.55 * Math.sin(m.ph * 2.3)), 0.8);
      else if (kind === 'snow') B.rect(dot, m.x, m.y, m.size, m.size, 3e5, 1, 1, 1, a * 0.8);
      else if (kind === 'stars') B.rect(dot, m.x, m.y, m.size, m.size, 3e5, 0.8, 0.9, 1, a * (0.35 + 0.65 * Math.abs(Math.sin(m.ph * 1.6))), 0.9);
      else if (kind === 'sand') B.rect(wh, m.x, m.y, m.size, 2.2, 3e5, 1, 0.9, 0.7, a * 0.34, 0, 0.08);
      else if (kind === 'petals') {
        const c = m.size > 11 ? [1, 0.72, 0.78] : [1, 0.9, 0.9];
        B.rect(wh, m.x, m.y, m.size, m.size * 0.55, 3e5, c[0], c[1], c[2], a * 0.9, 0, m.ph);
      }
      else {
        const c = m.size > 13 ? [0.9, 0.34, 0.12] : [0.98, 0.62, 0.16];
        B.rect(wh, m.x, m.y, m.size, m.size * 0.5, 3e5, c[0], c[1], c[2], a * 0.9, 0, m.ph);
      }
    }
  }

  // ----------------------------------------------------------------------------------------- the level's own mechanism
  private strawBurst(x: number, y: number, n: number): void {
    const an = this.MA.straw;
    if (!an) return;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
      const sp = 140 + Math.random() * 260;
      this.bits.push({ an, x: x + (Math.random() - 0.5) * 40, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 9, t: 0, life: 0.5 + Math.random() * 0.5, scale: 0.4 + Math.random() * 0.4, key: y + 200 });
    }
  }

  private mechEvent(what: MechEvent, x: number, y: number): void {
    const ppu = this.ppu;
    const bump = (v: number): void => {
      this.shake = Math.max(this.shake, v);
    };
    switch (what) {
      case 'light':
        this.hooks.sfx('brazier', x);
        this.spawnFx('ember_hit', x, y - 0.75 * ppu, 1.3, y + 3);
        this.flashes.push({ x, y: y + 30, radius: 720, r: 1, g: 0.75, b: 0.4, power: 0.8, t: 0, dur: 0.45 });
        break;
      case 'out': {
        const f = this.spawnFx('puff', x, y - 0.7 * ppu, 0.5, y + 3);
        f.tint = 0.5;
        f.vy = -50;
        break;
      }
      case 'bale':
        this.hooks.sfx('bale', x);
        this.spawnFx('puff', x, y, 1.2, y + 4);
        this.baleAng = 0;
        this.baleRoll = 0;
        bump(0.25);
        break;
      case 'baleHit':
        this.hooks.sfx('thud', x);
        this.spawnFx('puff', x, y, 0.6, y + 3);
        this.strawBurst(x, y - 0.6 * ppu, 3);
        bump(0.14);
        break;
      case 'baleEnd':
        this.hooks.sfx('thud', x);
        this.spawnFx('puff', x, y, 1.3, y + 4);
        this.strawBurst(x, y - 0.8 * ppu, 14);
        break;
      case 'fork':
        this.hooks.sfx('signpost', x);
        break;
      case 'wall':
        this.hooks.sfx('ice_wall', x);
        this.spawnFx('puff', x, y, 1.1, y - 2);
        bump(0.16);
        break;
      case 'wallHit':
        this.wallFlash = 1;
        this.hooks.sfx('arrow_hit', x, 0.7);
        break;
      case 'wallBreak': {
        this.hooks.sfx('ice_break', x);
        if (this.A.shatter) this.spawnFx('shatter', x, y, 1, y + 6);
        else this.spawnFx('puff', x, y, 1.3, y + 6);
        for (let i = 0; i < 16; i++) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 3;
          const sp = 160 + Math.random() * 320;
          this.sparks.push({ x: x + (Math.random() - 0.5) * 120, y: y - 40, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 0.4 + Math.random() * 0.4, len: 10 + Math.random() * 12, cold: true });
        }
        bump(0.3);
        break;
      }
      case 'ferry':
        this.hooks.sfx('ferry', x);
        break;
      case 'sun':
        this.hooks.sfx('sun', x);
        this.spawnFx('sparkle', x, y - 1.2 * ppu, 1.5, y + 300);
        break;
      case 'ventWarn':
        this.hooks.sfx('vent_warn', x);
        break;
      case 'vent':
        this.hooks.sfx('vent', x);
        this.flashes.push({ x, y: y + 20, radius: 640, r: 1, g: 0.6, b: 0.3, power: 0.9, t: 0, dur: 0.4 });
        bump(0.2);
        break;
      case 'bellows':
        this.hooks.sfx('bellows', x);
        break;
      case 'lens':
        this.hooks.sfx('lens', x);
        break;
      default:
        break;
    }
  }

  private stepMech(dt: number, simDt: number): void {
    const M = this.world.mech;
    this.wallFlash = Math.max(0, this.wallFlash - dt * 6);
    const b = M.bale;
    if (b) {
      // it turns the way it travels: toward the far end of the road
      this.baleAng += ((b.roll - this.baleRoll) / 0.95) * (b.tx > 0 ? -1 : 1);
      this.baleRoll = b.roll;
      this.strawT -= simDt;
      if (this.strawT <= 0) {
        this.strawT = 0.07;
        this.strawBurst(this.px(b.x), this.py(b.y) - 0.3 * this.ppu, 1);
      }
    }
    this.puffT -= simDt;
    this.lensT -= simDt;
    if (this.puffT <= 0) {
      this.puffT = 0.28;
      for (const v of M.vents) {
        if (v.warn <= 0) continue;
        const f = this.spawnFx('puff', this.px(v.x) + (Math.random() - 0.5) * 30, this.py(v.y), 0.34, this.py(v.y) + 2);
        f.tint = 0.6;
        f.vy = -90;
      }
      if (M.sun) {
        // sparks of sun on the roofs it is blessing
        for (const t of this.world.towers) {
          if (t.buildT > 0 || M.hasteOf(t) <= 1 || Math.random() > 0.3) continue;
          const h = this.marks(t).height * this.ppu;
          this.spawnFx('sparkle', this.px(t.x) + (Math.random() - 0.5) * 90, this.py(t.y) - h * (0.5 + Math.random() * 0.5), 0.45, this.py(t.y) + 12);
        }
      }
    }
    if (M.beam && this.lensT <= 0) {
      this.lensT = 0.16;
      const x = this.px(M.beam.x) + (Math.random() - 0.5) * 90;
      const y = this.py(M.beam.y) + (Math.random() - 0.5) * 40;
      this.spawnFx('ember_hit', x, y, 0.5, y + 3);
    }
  }

  private drawMech(addLight: (x: number, y: number, radius: number, r: number, g: number, b: number, power: number) => void, flick: (seed: number, sp?: number) => number): void {
    const r = this.r;
    const B = r.world;
    const S = r.shadows;
    const ppu = this.ppu;
    const w = this.world;
    const M = w.mech;
    const A = this.MA;
    const warm = this.theme.warm;
    const dot = r.atlas.dot;
    r.setSpot(0, 0, 0, 0);
    const prop = (an: Anim | undefined, x: number, y: number, key: number, scale = 1, flip = false, flash = 0, sy = 1, alpha = 1): void => {
      if (!an) return;
      this.lightAt(x, y + 10);
      const t = this.tintFor(Math.max(this.llv, 0.3));
      B.put(an, 0, x, y, key, scale, flip, t[0], t[1], t[2], alpha, flash, 0, 0, 1, sy);
    };
    switch (M.kind) {
      case 'watchfires': {
        const W = MECH.watchfires;
        M.braziers.forEach((b, i) => {
          const x = this.px(b.x);
          const y = this.py(b.y);
          S.rect(dot, x - 62, y - 22, 124, 44, 0, 1, 1, 1, 0.7);
          prop(A.brazier, x, y, y);
          if (b.lit > 0) {
            const fade = sat(b.lit / 1.5) * sat((W.lit - b.lit) / 0.3 + 0.15);
            addLight(x, y + 30, W.radius * ppu * 1.4, warm[0], warm[1], warm[2], 0.9 * fade * flick(i * 3.1 + 2));
            const fa = this.A.flame;
            B.put(fa, Math.floor(this.time / fa.dur + i * 3), x, y - 0.62 * ppu, y + 0.2, 0.7 * (0.45 + 0.55 * fade), false, 1, 1, 1, 1, 0, 0.15);
          } else if (b.rest > 0) addLight(x, y, 170, 1, 0.42, 0.2, 0.2 * sat(b.rest / 4));
        });
        break;
      }
      case 'bale': {
        const b = M.bale;
        if (!b || !A.bale) break;
        const x = this.px(b.x);
        const y = this.py(b.y);
        this.lightAt(x, y);
        const t = this.tintFor(Math.max(this.llv, 0.8));
        S.rect(dot, x - 120, y - 40, 240, 80, 0, 1, 1, 1, 0.8);
        // a little bounce over the ruts
        const hopY = Math.abs(Math.sin(b.roll * 1.9)) * 10;
        B.putRot(A.bale, 0, x, y - 0.95 * ppu - hopY, y + 30, 1, this.baleAng, t[0], t[1], t[2], 1);
        break;
      }
      case 'fork': {
        const f = M.fork;
        if (!f) break;
        const x = this.px(f.x);
        const y = this.py(f.y);
        S.rect(dot, x - 40, y - 14, 80, 28, 0, 1, 1, 1, 0.7);
        prop(A.signpost, x, y, y);
        // the lamp swings across to the other arm when the post is turned
        const u = sat((w.time - f.turned) / 0.35);
        const side = lerp(this.forkSide[f.to === 0 ? 1 : 0], this.forkSide[f.to], u * u * (3 - 2 * u));
        const lx = x + side * 0.56 * ppu;
        const ly = y - 1.02 * ppu + (1 - Math.abs(side)) * -14;
        B.put(this.A.lantern, 0, lx, ly, y + 0.3, 0.8, side < 0);
        addLight(lx, y + 20, 330, warm[0], warm[1], warm[2], 0.5 * flick(7.7, 0.7));
        const arm = f.arms[f.to];
        addLight(this.px(arm.x), this.py(arm.y), 300, warm[0], warm[1], warm[2], 0.42 * u);
        // lamplight beads run down the arm that is open
        const path = w.paths[f.to];
        for (let i = 0; i < 6; i++) {
          const along = (i + this.time * 0.9) % 6;
          path.at(f.d + 0.7 + along, tmpS);
          const a = sat(along / 1.2) * sat((6 - along) / 1.5) * 0.55 * u;
          B.rect(dot, this.px(tmpS.x) - 8, this.py(tmpS.y) - 5, 16, 10, -5e5, 1, 0.85, 0.5, a, 0.8);
        }
        break;
      }
      case 'icewall': {
        const spot = M.wallSpot;
        if (!spot) break;
        const sx = spot.tx;
        const sy = spot.ty * this.kk;
        const m = Math.hypot(sx, sy) || 1;
        const nx = -sy / m;
        const ny = sx / m;
        const x = this.px(spot.x);
        const y = this.py(spot.y);
        const half = this.layout.roadHalf * 1.05;
        const wl = M.wall;
        if (!wl) {
          // a line of frost on the road where the wall will stand, brighter when it is ready to call
          const a = M.ready ? 0.3 + 0.08 * Math.sin(this.time * 3) : 0.1;
          for (let i = 0; i < 7; i++) {
            const o = ((i - 3) / 3) * half;
            B.rect(dot, x + nx * o - 9, y + ny * o - 5, 18, 10, -5e5, 0.8, 0.93, 1, a, 0.7);
          }
          break;
        }
        const ending = wl.life < 2.5 ? 0.6 + 0.4 * Math.sin(this.time * 22) : 1;
        for (let i = 0; i < 4; i++) {
          const o = ((i - 1.5) / 1.5) * half;
          const cx = x + nx * o;
          const cy = y + ny * o;
          const rise = easeOutBack(sat((wl.age - i * 0.07) / 0.32));
          if (rise <= 0) continue;
          S.rect(dot, cx - 70, cy - 24, 140, 48, 0, 1, 1, 1, 0.7 * rise);
          if (A.ice) B.put(A.ice, 0, cx, cy + 8, cy + 8, 1.05 + (i % 2) * 0.12, i % 2 === 1, 0.95, 1, 1.05, 0.96 * ending, this.wallFlash * 0.55, 0, 0, 1, rise);
          else B.rect(r.atlas.white, cx - 40, cy - 150 * rise, 80, 150 * rise, cy, 0.7, 0.88, 1, 0.8 * ending);
        }
        addLight(x, y + 10, 420, 0.6, 0.82, 1, 0.3);
        if (wl.hp < wl.maxHp) this.healthBar(x, y - 1.45 * ppu, 120, sat(wl.hp / wl.maxHp), false);
        break;
      }
      case 'ferry': {
        const rf = M.raft;
        if (!rf) break;
        const x = this.px(rf.x);
        const y = this.py(rf.y);
        const s = this.sel;
        const hot = s.pad === rf.pad ? 0.16 : s.hoverPad === rf.pad && !w.pads[rf.pad].tower ? 0.1 + 0.03 * Math.sin(this.time * 4) : 0;
        S.rect(dot, x - 270, y - 105, 540, 230, 0, 1, 1, 1, 0.55);
        if (rf.moving) {
          // a wake behind it
          const g = rf.stops[rf.goal];
          const back = g.x > rf.x ? -1 : 1;
          for (let i = 0; i < 4; i++) B.rect(dot, x + back * (250 + i * 46) - 30, y + 40 + Math.sin(this.time * 6 + i) * 6 - 6, 60, 12, -4e5, 1, 1, 1, 0.3 - i * 0.06);
        }
        prop(A.raft, x, y, y - 70, 1, false, hot);
        rf.stops.forEach((st, i) => {
          const bx = this.px(st.x);
          const by = this.py(st.y) + 150;
          const bob = Math.sin(held(this.time + i * 0.7) * 2.1) * 3;
          B.rect(dot, bx - 34, by - 8, 68, 18, -4e5, 1, 1, 1, 0.22);
          prop(A.buoy, bx, by + bob, by + 1);
          addLight(bx, by - 30, 170, warm[0], warm[1], warm[2], 0.3 * flick(i * 2.9, 0.6));
        });
        break;
      }
      case 'sun': {
        const sn = M.sun;
        if (!sn) break;
        const fade = sat(sn.left / 0.8) * sat((MECH.sun.time - sn.left) / 0.35);
        r.setSpot(this.px(sn.x), this.py(sn.y), MECH.sun.radius * ppu * 1.12, 0.5 * fade, 1, 0.86, 0.52);
        addLight(this.px(sn.x), this.py(sn.y), MECH.sun.radius * ppu * 1.3, 1, 0.9, 0.6, 0.38 * fade);
        break;
      }
      case 'vents': {
        const V = MECH.vents;
        M.vents.forEach((v, i) => {
          const x = this.px(v.x);
          const y = this.py(v.y);
          if (v.burn > 0) {
            const el = V.burn - v.burn;
            const an = this.A.jet;
            if (an) {
              const fr = el < 0.18 ? (el < 0.09 ? 0 : 1) : v.burn < 0.18 ? (v.burn > 0.09 ? 6 : 7) : 2 + (Math.floor(el / 0.09) % 4);
              B.put(an, fr, x, y + 6, y + 40, 1, false, 1, 1, 1, 1, 0, 0.12);
            } else {
              const fa = this.A.flame;
              B.put(fa, Math.floor(this.time / fa.dur + i * 3), x, y + 6, y + 40, 2.3 * sat(el / 0.15) * sat(v.burn / 0.2), false, 1, 1, 1, 1, 0, 0.15);
            }
            addLight(x, y + 20, 640, 1, 0.62, 0.3, 0.95 * flick(i * 2.3 + 1, 1.4));
          } else if (v.warn > 0) {
            const u = 1 - sat(v.warn / V.warn);
            const fa = this.A.flame;
            B.put(fa, Math.floor(this.time / fa.dur + i * 3), x, y + 4, y + 1, 0.2 + 0.32 * u, false, 1, 1, 1, 0.95, 0, 0.15);
            addLight(x, y, 320, 1, 0.5, 0.25, (0.3 + 0.5 * u) * (0.65 + 0.35 * Math.sin(this.time * 30)));
          } else addLight(x, y, 210, 1, 0.45, 0.2, 0.16 + 0.05 * Math.sin(this.time * 2 + i * 2));
        });
        break;
      }
      case 'lens': {
        const b = M.beam;
        if (!b) break;
        const x0 = this.px(b.sx);
        const y0 = this.py(b.sy);
        const x1 = this.px(b.x);
        const y1 = this.py(b.y);
        const fade = sat(b.left / 0.4) * sat((MECH.lens.time - b.left) / 0.25);
        const ang = Math.atan2(y1 - y0, x1 - x0);
        const len = Math.hypot(x1 - x0, y1 - y0);
        const tw = 0.85 + 0.15 * Math.sin(held(this.time) * 31);
        B.rect(r.atlas.white, x0, y0, len, 9, 2e5, 1, 0.86, 0.55, 0.3 * fade * tw, 0.9, ang);
        B.rect(r.atlas.white, x0, y0, len, 3, 2e5 + 1, 1, 1, 0.92, 0.95 * fade, 0.6, ang);
        r.setSpot(x1, y1, MECH.lens.radius * ppu * 1.1, 0.42 * fade, 1, 0.9, 0.62);
        addLight(x1, y1, MECH.lens.radius * ppu * 1.5, 1, 0.9, 0.62, 0.45 * fade * flick(4.4, 1.5));
        break;
      }
      default:
        break;
    }
  }

  private drawSelection(): void {
    const r = this.r;
    const w = this.world;
    const s = this.sel;
    const ppu = this.ppu;
    let ringSet = false;
    r.setGlow(0, 0, 0, 0);
    r.setRing(1, 0, 0, 0, 0);
    if (s.tower && s.tower.alive) {
      const t = s.tower;
      const lv = w.towerLevel(t);
      r.setRing(0, this.px(t.x), this.py(t.y), lv.range * ppu, this.ringA);
      ringSet = true;
      if (t.kind === 'guard') {
        const fx = this.px(t.rallyX);
        const fy = this.py(t.rallyY);
        r.world.put(this.A.flag, 0, fx, fy, fy + 1, 1 + 0.04 * Math.sin(this.time * 5));
      }
    } else if (s.pad >= 0) {
      const p = w.pads[s.pad];
      const kind = s.ghost;
      if (kind) {
        const lv = TOWERS[kind].levels[0];
        r.setRing(0, this.px(p.x), this.py(p.y), lv.range * ppu, this.ringA);
        ringSet = true;
        const an = r.atlas.get('tower.' + kind + '_1');
        r.world.put(an, 0, this.px(p.x), this.py(p.y), this.py(p.y), 1, false, 1, 1, 1, 0.6);
      }
      r.setGlow(this.px(p.x), this.py(p.y), 1.25 * ppu, 0.5);
    }
    if (s.hoverPad >= 0 && s.pad < 0 && !s.tower && !s.spell) {
      const p = w.pads[s.hoverPad];
      if (p.tower) {
        r.setRing(0, this.px(p.x), this.py(p.y), w.towerLevel(p.tower).range * ppu, 0.55);
        ringSet = true;
      } else r.setGlow(this.px(p.x), this.py(p.y), 1.25 * ppu, 0.36 + 0.08 * Math.sin(this.time * 4));
    }
    if (s.spell) {
      const rad = s.spell === 'ember' ? EMBER.radius + EMBER.splash * 0.5 : s.spell === 'power' ? (w.mech.kind === 'sun' ? MECH.sun.radius : MECH.lens.radius) : 1.3;
      r.setRing(1, s.pointerX, s.pointerY, rad * ppu, s.spellOk ? 0.95 : 0.35);
    }
    if (!ringSet) r.setRing(0, 0, 0, 0, 0);
  }

  private drawTower(t: Tower): void {
    const r = this.r;
    const B = r.world;
    const ppu = this.ppu;
    const v = this.tview(t);
    const x = this.px(t.x);
    const y = this.py(t.y);
    this.lightAt(x, y + 30);
    const tint = this.tintFor(Math.max(this.llv, 0.25));
    // a tower under the noon blessing stands in full sun
    const blessed = this.world.mech.hasteOf(t) > 1;
    const tr = tint[0] * (blessed ? 1.14 : 1);
    const tg = tint[1] * (blessed ? 1.1 : 1);
    const tb = tint[2];
    const building = t.buildT > 0;
    const p = building ? 1 - t.buildT / t.buildDur : 1;
    const name = (lvl: number): Anim => r.atlas.get('tower.' + t.kind + '_' + (lvl + 1));
    const an = name(t.level);
    const m = this.marks(t);
    if (building) {
      // the old tower stands until the first new storey comes down
      if (v.fromLevel >= 0 && v.fromLevel !== t.level && p < 0.34) B.put(name(v.fromLevel), 0, x, y, y, 1, false, tr, tg, tb, 1);
      for (let i = 0; i < 4; i++) {
        const land = 0.2 + i * 0.16 + 0.14;
        const start = land - 0.14;
        if (p < start) continue;
        const u = sat((p - start) / 0.14);
        const drop = (1 - u * u) * 170;
        const sq = p > land && p < land + 0.07 ? 1 - 0.05 * Math.sin(((p - land) / 0.07) * Math.PI) : 1;
        B.put(an, 0, x, y - drop, y + 0.01 * i, 1, false, tr, tg, tb, sat(u * 3), 0, 0, 1 - (i + 1) / 4, 1 - i / 4, sq);
      }
      // scaffolding goes up first and comes away last
      const sc = this.A.scaffold;
      const up = p < 0.14 ? easeOutBack(p / 0.14) : 1;
      const off = p > 0.88 ? (p - 0.88) / 0.12 : 0;
      // the frame is cut to the tower it is raising: a little wider than its walls, with the hoist standing over it
      const hs = clamp(((an.f[2] / an.ppm) * 1.1) / (sc.f[2] / sc.ppm), 0.44, 0.56);
      B.put(sc, 0, x, y + off * 30, y + 0.5, hs, false, tr, tg, tb, 1 - off, 0, 0, 0, 1, up);
      // someone is hammering
      const beat = (this.time * 5.5) % 1;
      const reachX = (sc.f[2] / sc.ppm) * hs * ppu * 0.3;
      B.putRot(this.A.mallet, 0, x + reachX, y - Math.min(m.height, 2.1) * ppu * 0.5 * sat(p * 1.4), y + 0.6, 0.5, -0.9 + (beat < 0.5 ? beat * 2.4 : (1 - beat) * 2.4), tr, tg, tb, 1 - off);
      S_shadowOval(r, x, y, 150 * sat(p * 3));
      return;
    }
    const pop = 1 + 0.06 * v.pop * Math.sin(v.pop * Math.PI);
    S_shadowOval(r, x, y, 150);
    // a long shadow of the building itself
    r.shadows.putShadow(an, 0, x, y, pop, false, this.lx * 0.55, this.ly * 0.55, 0.85);
    B.put(an, 0, x, y, y, pop, false, tr, tg, tb, 1);
    const f = an.f;
    const frontFrac = m.front ? clamp((f[5] + m.front[1] * an.ppm) / f[3], 0, 1) : 1;
    if (t.kind === 'archer' && m.archers) {
      const aan = r.atlas.get('archer.shoot');
      const sc = (m.archerH ?? 1) / r.atlas.heightOf('archer');
      const lv = this.world.towerLevel(t);
      const idle = v.since > lv.cd + 1.2;
      for (let i = 0; i < m.archers.length; i++) {
        const a = m.archers[i];
        let fr = 7;
        let flip = t.aimX < t.x;
        let sy = 1;
        if (idle) {
          // standing watch: arrow on the string, breathing, each looking down their own stretch of road,
          // and now and then checking the quiver
          const it = v.since - lv.cd - 1.2;
          const ph = it + i * 2.7 + (t.id % 5) * 1.3;
          const fid = ph % (7.5 + i * 1.6);
          if (it > 1 && fid < 0.6) fr = fid < 0.2 ? 5 : fid < 0.4 ? 6 : 7;
          sy = 1 + 0.014 * Math.sin(held(ph) * 2.3);
          if (it > 2.2 && m.archers.length > 1 && i === 1) flip = !flip;
          if (it > 2.2 && (ph % (9.5 + i * 2.1)) < 1.4) flip = !flip;
        } else {
          // release and follow-through just after a shot, then draw again in time for the next
          const mine = i === v.shooter;
          const since = mine ? v.since : v.since + lv.cd;
          const cycle = lv.cd * 2;
          const ph = (since % cycle) / cycle;
          fr = ph < 0.3 ? 4 + Math.min(3, Math.floor((ph / 0.3) * 4)) : ph < 0.55 ? 0 : 1 + Math.min(2, Math.floor(((ph - 0.55) / 0.45) * 3));
        }
        B.put(aan, fr, x + a[0] * ppu, y + a[1] * ppu, y + 0.1 + i * 0.01, sc, flip, tr, tg, tb, 1, 0, 0, 0, 1, sy);
      }
      if (m.front) B.put(an, 0, x, y, y + 0.2, pop, false, tr, tg, tb, 1, 0, 0, frontFrac, 1);
      if (m.roof) B.put(an, 0, x, y, y + 0.2, pop, false, tr, tg, tb, 1, 0, 0, 0, clamp((f[5] + m.roof[1] * an.ppm) / f[3], 0, 1));
      if (m.flame) {
        const fa = this.A.flame;
        B.put(fa, Math.floor(this.time / fa.dur + t.id * 3), x + m.flame[0] * ppu, y + m.flame[1] * ppu + 6, y + 0.3, 0.42 + t.level * 0.06, false, 1, 1, 1, 1, 0, 0.15);
      }
    } else if (t.kind === 'bombard' && m.gun) {
      const can = r.atlas.get('fx.cannon_' + (t.level + 1));
      const table = CANNON_ANGLES[t.level];
      let deg = (v.angle * 180) / Math.PI;
      deg = ((deg % 360) + 360) % 360;
      let best = 0;
      let bd = 999;
      for (let i = 0; i < table.length; i++) {
        const d = Math.abs(((deg - table[i] + 540) % 360) - 180);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      const rc = v.recoil * v.recoil * 0.16 * ppu;
      const gx = x + m.gun[0] * ppu - Math.cos(v.angle) * rc;
      const gy = y + m.gun[1] * ppu - Math.sin(v.angle) * rc * 0.6;
      B.put(can, best, gx, gy, y + 0.1, 1, false, tr, tg, tb, 1, v.recoil > 0.8 ? 0.35 : 0, 0, 0, 1, 1 - 0.06 * v.recoil);
      if (m.front) B.put(an, 0, x, y, y + 0.2, pop, false, tr, tg, tb, 1, 0, 0, frontFrac, 1);
    } else if (t.kind === 'storm' && m.crystal) {
      // the crystal brightens as the charge builds, and snaps to white on the strike
      const lv = this.world.towerLevel(t);
      const charge = sat(1 - t.cdT / lv.cd);
      const a = 0.1 + 0.16 * charge + 0.5 * v.glow;
      const s = (0.9 + t.level * 0.25) * ppu * (0.8 + 0.3 * charge + 0.5 * v.glow);
      B.rect(r.atlas.dot, x + m.crystal[0] * ppu - s / 2, y + m.crystal[1] * ppu - s / 2, s, s, y + 0.3, 0.6, 0.85, 1, a, 1);
    }
  }

  private healthBar(x: number, top: number, w: number, frac: number, boss: boolean): void {
    const B = this.r.world;
    const wh = this.r.atlas.white;
    const h = boss ? 12 : 7;
    const y = top - h - 8;
    B.rect(wh, x - w / 2 - 2, y - 2, w + 4, h + 4, 1e6, 0.13, 0.07, 0.12, 0.9);
    const cr = frac > 0.5 ? lerp(0.95, 0.42, (frac - 0.5) * 2) : 0.93;
    const cg = frac > 0.5 ? 0.82 : lerp(0.25, 0.8, frac * 2);
    B.rect(wh, x - w / 2, y, w * frac, h, 1e6 + 1, cr, cg, 0.22, 1);
    B.rect(wh, x - w / 2, y, w * frac, h * 0.4, 1e6 + 2, 1, 1, 0.8, 0.28);
  }

  private drawEnemy(e: Enemy): void {
    const r = this.r;
    const B = r.world;
    const v = this.ev.get(e.id);
    if (!v) return;
    const ppu = this.ppu;
    const x = this.px(e.x);
    const y = this.py(e.y);
    const sprite = v.sprite;
    const scale = v.scale;
    // they step out of the dark at the far end of the road, and stay solid all the way to the gate
    const alpha = sat((e.d + 0.6) / 1.5) * (e.split ? sat(e.age * 4) : 1);
    if (alpha <= 0.01) return;
    this.lightAt(x, y);
    const tint = this.tintFor(Math.max(this.llv, 0.16), 0.45);
    let tr = tint[0];
    let tg = tint[1];
    let tb = tint[2];
    if (e.slowT > 0 || e.mslow > 0) {
      tr *= 0.72;
      tg *= 0.9;
      tb *= 1.2;
    }
    if (e.mad) {
      // in a temper: flushed, and it shows
      tr *= 1.2;
      tg *= 0.8;
      tb *= 0.78;
    }
    let an: Anim;
    let fr: number;
    let flip = v.flip;
    const atk = sprite + '.attack';
    const fighting = (!!e.blocker && e.engaged) || e.atWall;
    const acting = v.act >= 0 && r.atlas.has(atk);
    if (acting || (fighting && r.atlas.has(atk))) {
      an = r.atlas.get(atk);
      fr = acting ? Math.floor(v.act / (an.dur * 0.85)) : 0;
      if (fr >= an.n) {
        fr = 0;
        v.act = -1;
      }
    } else {
      const base = sprite + (e.flying ? '.fly' : '.walk');
      const turned = base + (v.dir === 1 ? '_front' : '_back');
      // a view that has not been drawn yet falls back to the side view
      const dir = v.dir !== 0 && r.atlas.has(turned) ? v.dir : 0;
      an = r.atlas.get(dir === 0 ? base + '_side' : turned);
      fr = e.def.hop && sprite === e.def.sprite ? Math.floor(hopPhase(e) * an.n) % an.n : Math.floor(v.t / an.dur) % an.n;
      if (dir !== 0) flip = false;
      if (e.def.boss && (fr === 0 || fr === 4) && fr !== v.lastStep) {
        // every footfall of the big one is felt
        this.shake = Math.max(this.shake, 0.3);
        this.hooks.sfx('boss_step', x);
        this.spawnFx('puff', x + (fr === 0 ? 50 : -50), y, 0.5, y - 1);
      }
      v.lastStep = fr;
    }
    const alt = e.flying ? (FLY_ALT + 0.12 * Math.sin(v.t * 3)) * ppu : 0;
    const key = y + (e.flying ? 70 : 0) + e.id * 1e-4;
    if (e.flying) r.shadows.rect(r.atlas.dot, x - 44, y - 15, 88, 30, 0, 1, 1, 1, 0.6 * alpha);
    else {
      r.shadows.putShadow(an, fr, x, y, scale, flip, this.lx, this.ly, alpha * 0.95);
      const rw = e.def.radius * ppu * 1.5;
      r.shadows.rect(r.atlas.dot, x - rw, y - rw * 0.32, rw * 2, rw * 0.64, 0, 1, 1, 1, 0.8 * alpha);
    }
    // the big ones are hit by everything at once, so their flash is kept to a warm blink
    B.put(an, fr, x, y - alt, key, scale, flip, tr, tg, tb, alpha, v.flash * (e.def.boss ? 0.4 : 0.6), 0, 0, 1, 1, 1 + this.lift);
    if (e.hp < e.maxHp && alpha > 0.5) {
      const bw = e.def.boss ? 170 : clamp(e.def.radius * ppu * 1.5, 40, 96);
      this.healthBar(x, y - alt - e.def.height * ppu, bw, sat(e.hp / e.maxHp), !!e.def.boss);
    }
  }

  private drawSoldier(s: Soldier): void {
    const r = this.r;
    const B = r.world;
    const v = this.sv.get(s.id);
    if (!v) return;
    const ppu = this.ppu;
    const x = this.px(s.x);
    const y = this.py(s.y);
    const def = SOLDIERS[s.kind];
    const scale = this.heightScale(s.kind, def.height);
    this.lightAt(x, y);
    const tint = this.tintFor(Math.max(this.llv, 0.3), 0.3);
    let an: Anim;
    let fr: number;
    let flip = s.faceX < 0;
    let sy = 1;
    let lean = 0;
    const moving = Math.abs(s.vx) + Math.abs(s.vy) > 0.2;
    if (v.act >= 0) {
      an = r.atlas.get(s.kind + '.attack');
      fr = Math.floor(v.act / (an.dur * 0.8));
      if (fr >= an.n) {
        fr = 0;
        v.act = -1;
      }
    } else if (moving) {
      an = r.atlas.get(s.kind + (v.dir === 0 ? '.walk_side' : v.dir === 1 ? '.walk_front' : '.walk_back'));
      fr = Math.floor(v.t / (an.dur * 0.7)) % an.n;
      if (v.dir !== 0) flip = false;
    } else {
      an = r.atlas.get(s.kind + '.attack');
      fr = 0;
      const drawn = s.kind + '.idle';
      if (v.idle > 0.6 && r.atlas.has(drawn)) {
        // off duty for a moment: the drawn idle, played slowly, each fighter on a beat of their own
        an = r.atlas.get(drawn);
        const ph = v.idle + v.ph * 9;
        fr = Math.floor(ph / (an.dur * 1.8)) % an.n;
        if (v.idle > 4 && (ph % (9.5 + (s.id % 3) * 1.7)) < 1.4) flip = !flip;
      } else if (v.idle > 0.6) {
        // off duty for a moment: a slow shift of weight, a breath, a look back up the road
        const ph = v.idle + v.ph * 9;
        fr = idleFrame(IDLE[s.kind], ph);
        const ht = held(ph);
        sy = 1 + 0.016 * Math.sin(ht * 2.2 + v.ph * 6);
        lean = Math.sin(ht * 0.9 + v.ph * 6) * 2.4;
        if (v.idle > 3 && (ph % (8.5 + (s.id % 3) * 1.7)) < 1.3) flip = !flip;
      }
    }
    const life = s.life === Infinity ? 1 : sat(s.life / 1.2);
    const alpha = sat(s.age * 4) * life;
    r.shadows.putShadow(an, fr, x, y, scale, flip, this.lx, this.ly, alpha * 0.95);
    r.shadows.rect(r.atlas.dot, x - 50, y - 17, 100, 34, 0, 1, 1, 1, 0.8 * alpha);
    B.put(an, fr, x, y, y + s.id * 1e-4, scale, flip, tint[0], tint[1], tint[2], alpha, v.flash * 0.55, 0, 0, 1, sy, this.lift * 0.5, lean);
    if (s.hp < s.maxHp) this.healthBar(x, y - def.height * ppu, 54, sat(s.hp / s.maxHp), false);
  }

  /** Where the tap landed, in ground metres. */
  ground(mapX: number, mapY: number): { x: number; y: number } {
    return { x: mapX / this.ppu, y: mapY / (this.ppu * this.kk) };
  }

  /** The pad (or -1) under a point in map pixels. Towers are tall, so their bodies count too. */
  padAt(mapX: number, mapY: number): number {
    let best = -1;
    let bd = Infinity;
    const w = this.world;
    for (let i = 0; i < w.pads.length; i++) {
      const p = w.pads[i];
      const x = this.px(p.x);
      const y = this.py(p.y);
      const dx = (mapX - x) / (1.35 * this.ppu);
      const dy = (mapY - y) / (0.8 * this.ppu);
      let d = dx * dx + dy * dy;
      if (p.tower) {
        const h = this.marks(p.tower).height * this.ppu;
        if (Math.abs(mapX - x) < 0.95 * this.ppu && mapY < y + 40 && mapY > y - h) d = Math.min(d, 0.5);
      }
      if (d < 1 && d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  }

  readonly lanePx = LANE_PX;
}

function S_shadowOval(r: Renderer, x: number, y: number, w: number): void {
  r.shadows.rect(r.atlas.dot, x - w, y - w * 0.42, w * 2, w * 0.84, 0, 1, 1, 1, 0.75);
}
