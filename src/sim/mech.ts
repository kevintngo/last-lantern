import { MECH, POWERS } from '../data/defs';
import type { PowerDef, PowerKind } from '../data/types';
import type { PathSample } from './path';
import type { Enemy, Tower, World } from './world';

/** A roadside fire the player can light: foes in its light are slowed and easier to hurt. */
export interface Brazier {
  x: number;
  y: number;
  /** Seconds of burning left, then seconds of rest before it can be lit again. */
  lit: number;
  rest: number;
}

/** The hay bale rolling back up the road from the gate. */
export interface Bale {
  path: number;
  d: number;
  end: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  /** How far it has rolled, for turning the drawing. */
  roll: number;
  hit: Set<number>;
}

/** The lamp on the signpost: foes on foot take the arm of the road it lights. */
export interface Fork {
  x: number;
  y: number;
  /** How far along the shared stretch the roads part. */
  d: number;
  to: 0 | 1;
  /** A point a little way down each arm, so the lamp can be hung on the right side. */
  arms: { x: number; y: number }[];
  turned: number;
}

export interface IceWall {
  x: number;
  y: number;
  tx: number;
  ty: number;
  /** Where the wall crosses each road (or null where it does not). */
  ds: (number | null)[];
  hp: number;
  maxHp: number;
  life: number;
  age: number;
  hitSeq: number;
}

export interface Raft {
  x: number;
  y: number;
  stops: { x: number; y: number }[];
  at: number;
  goal: number;
  dir: 1 | -1;
  moving: boolean;
  /** Index of the build pad that rides on it. */
  pad: number;
}

export interface Blessing {
  x: number;
  y: number;
  left: number;
}

export interface Vent {
  x: number;
  y: number;
  warn: number;
  burn: number;
  /** Counts eruptions, so the picture can start a new jet. */
  seq: number;
  tick: number;
}

export interface Beam {
  /** The telescope it shines from. */
  sx: number;
  sy: number;
  x: number;
  y: number;
  gx: number;
  gy: number;
  left: number;
  tick: number;
}

export type MechEvent =
  | 'light' | 'out' | 'bale' | 'baleHit' | 'baleEnd' | 'fork' | 'wall' | 'wallHit' | 'wallBreak'
  | 'ferry' | 'dock' | 'sun' | 'sunEnd' | 'ventWarn' | 'vent' | 'bellows' | 'lens' | 'lensEnd';

const tmp: PathSample = { x: 0, y: 0, tx: 1, ty: 0 };
const TICK = 0.25;

/**
 * Each level's own mechanism: the thing on the field that only that level has, worked with the third button.
 * It lives beside the rest of the simulation and reaches into it through a few plain hooks.
 */
export class Mech {
  readonly kind: PowerKind;
  readonly def: PowerDef;
  /** Seconds until the button can be pressed again (the watchfires keep their own clocks). */
  cooldown = 0;
  readonly braziers: Brazier[] = [];
  bale: Bale | null = null;
  fork: Fork | null = null;
  wall: IceWall | null = null;
  /** Where the ice wall forms when called. */
  wallSpot: { x: number; y: number; tx: number; ty: number; ds: (number | null)[] } | null = null;
  raft: Raft | null = null;
  sun: Blessing | null = null;
  readonly vents: Vent[] = [];
  private ventT: number = MECH.vents.every * 0.6;
  private ventI = 0;
  beam: Beam | null = null;
  private lensAt: { x: number; y: number } | null = null;
  /** Mechanism damage keeps pace with how tough this level's foes are. */
  private readonly hard: number;

  /** The mechanism keeps pace with the foes: as tough as the wave now on the road. */
  private get scale(): number {
    return this.hard * this.w.swell(this.w.waveIndex);
  }

  constructor(private readonly w: World, hpScale: number) {
    this.kind = w.level.power;
    this.def = POWERS[this.kind];
    this.hard = w.level.hp * hpScale;
    const ex = w.layout.extras ?? {};
    const gx = (p: number): number => p / w.ppu;
    const gy = (p: number): number => p / (w.ppu * w.k);
    if (this.kind === 'watchfires') for (const b of ex.braziers ?? []) this.braziers.push({ x: gx(b[0]), y: gy(b[1]), lit: 0, rest: 0 });
    if (this.kind === 'fork' && ex.fork && w.paths.length > 1) {
      const a = w.layout.paths[0];
      const b = w.layout.paths[1];
      let n = 0;
      while (n < Math.min(a.length, b.length) && Math.hypot(a[n][0] - b[n][0], a[n][1] - b[n][1]) < 3) n++;
      const d = w.paths[0].cum[Math.max(0, n - 1)];
      const arms = [0, 1].map((i) => {
        w.paths[i].at(d + 2.2, tmp);
        return { x: tmp.x, y: tmp.y };
      });
      this.fork = { x: gx(ex.fork[0]), y: gy(ex.fork[1]), d, to: 0, arms, turned: -9 };
    }
    if (this.kind === 'icewall' && ex.wall) {
      const x = gx(ex.wall[0]);
      const y = gy(ex.wall[1]);
      const ds: (number | null)[] = [];
      let best = Infinity;
      let spot = { x, y, tx: 1, ty: 0 };
      w.paths.forEach((p) => {
        const n = p.nearest(x, y);
        ds.push(n.dist < 1.2 ? n.d : null);
        if (n.dist < best) {
          best = n.dist;
          p.at(n.d, tmp);
          spot = { x: tmp.x, y: tmp.y, tx: tmp.tx, ty: tmp.ty };
        }
      });
      this.wallSpot = { ...spot, ds };
    }
    if (this.kind === 'ferry' && ex.raft) {
      const stops = ex.raft.stops.map((sx) => ({ x: gx(sx), y: gy(ex.raft!.y) }));
      const at = Math.floor(stops.length / 2);
      w.pads.push({ x: stops[at].x, y: stops[at].y, tower: null, raft: true });
      this.raft = { x: stops[at].x, y: stops[at].y, stops, at, goal: at, dir: 1, moving: false, pad: w.pads.length - 1 };
    }
    if (this.kind === 'vents') for (const v of ex.vents ?? []) this.vents.push({ x: gx(v[0]), y: gy(v[1]), warn: 0, burn: 0, seq: 0, tick: 0 });
    if (this.kind === 'lens' && ex.lens) this.lensAt = { x: gx(ex.lens[0]), y: gy(ex.lens[1]) };
  }

  // ------------------------------------------------------------------------------------------ what the button shows
  private readyBrazier(): number {
    // the one with the most company, so the button does the sensible thing
    let best = -1;
    let score = -1;
    this.braziers.forEach((b, i) => {
      if (b.lit > 0 || b.rest > 0) return;
      let n = 0;
      for (const e of this.w.enemies) if (e.alive && Math.hypot(e.x - b.x, e.y - b.y) < MECH.watchfires.radius * 1.6) n++;
      if (n > score) {
        score = n;
        best = i;
      }
    });
    return best;
  }

  /** Seconds until the button will do something. */
  get wait(): number {
    if (this.kind === 'watchfires') {
      let m = Infinity;
      for (const b of this.braziers) m = Math.min(m, b.lit > 0 ? b.lit + MECH.watchfires.rest : b.rest);
      return m === Infinity ? 0 : m;
    }
    if (this.kind === 'ferry' && this.raft?.moving) return Math.max(this.cooldown, 0.1);
    return this.cooldown;
  }

  /** The length of the full wait, for the dial on the button. */
  get total(): number {
    return this.kind === 'watchfires' ? MECH.watchfires.lit + MECH.watchfires.rest : this.def.cooldown;
  }

  get ready(): boolean {
    return this.w.state === 'play' && this.wait <= 0;
  }

  /** True while the mechanism is at work, so the button can show it. */
  get active(): boolean {
    switch (this.kind) {
      case 'watchfires': return this.braziers.some((b) => b.lit > 0);
      case 'bale': return !!this.bale;
      case 'icewall': return !!this.wall;
      case 'ferry': return !!this.raft?.moving;
      case 'sun': return !!this.sun;
      case 'vents': return this.vents.every((v) => v.burn > 0);
      case 'lens': return !!this.beam;
      default: return false;
    }
  }

  // ------------------------------------------------------------------------------------------ pressing the button
  /**
   * Work the mechanism. `x, y` (ground metres) for the ones that are aimed; `index` when the player tapped one
   * particular brazier or buoy.
   */
  use(x = 0, y = 0, index = -1): boolean {
    const w = this.w;
    if (w.state !== 'play') return false;
    switch (this.kind) {
      case 'watchfires': {
        const i = index >= 0 ? index : this.readyBrazier();
        const b = this.braziers[i];
        if (!b || b.lit > 0 || b.rest > 0) return false;
        b.lit = MECH.watchfires.lit;
        this.emit('light', b.x, b.y, i);
        return true;
      }
      case 'bale': {
        if (this.cooldown > 0 || this.bale) return false;
        // down the road with the most on it, counting those nearest the gate for more
        let path = -1;
        let best = 0;
        w.paths.forEach((p, i) => {
          let s = 0;
          for (const e of w.enemies) if (e.alive && !e.flying && e.path === i) s += 1 + e.d / p.length;
          if (s > best) {
            best = s;
            path = i;
          }
        });
        if (path < 0) return false;
        const p = w.paths[path];
        const d = p.length - w.layout.gate - 0.4;
        p.at(d, tmp);
        this.bale = { path, d, end: Math.max(1.5, d - MECH.bale.reach), x: tmp.x, y: tmp.y, tx: tmp.tx, ty: tmp.ty, roll: 0, hit: new Set() };
        this.cooldown = this.def.cooldown;
        this.emit('bale', tmp.x, tmp.y, path);
        return true;
      }
      case 'fork': {
        const f = this.fork;
        if (!f || this.cooldown > 0) return false;
        f.to = f.to === 0 ? 1 : 0;
        f.turned = w.time;
        this.cooldown = this.def.cooldown;
        this.emit('fork', f.x, f.y, f.to);
        return true;
      }
      case 'icewall': {
        const s = this.wallSpot;
        if (!s || this.cooldown > 0 || this.wall) return false;
        const hp = Math.round(MECH.icewall.hp * this.scale);
        this.wall = { x: s.x, y: s.y, tx: s.tx, ty: s.ty, ds: s.ds, hp, maxHp: hp, life: MECH.icewall.life, age: 0, hitSeq: 0 };
        this.cooldown = this.def.cooldown;
        this.emit('wall', s.x, s.y, 0);
        return true;
      }
      case 'ferry': {
        const r = this.raft;
        if (!r || r.moving || this.cooldown > 0) return false;
        let goal = index;
        if (goal < 0) {
          // the button sends it on to the next mooring, there and back along the basin
          if (r.at + r.dir < 0 || r.at + r.dir >= r.stops.length) r.dir = r.dir === 1 ? -1 : 1;
          goal = r.at + r.dir;
        }
        if (goal === r.at || !r.stops[goal]) return false;
        r.goal = goal;
        r.moving = true;
        this.cooldown = this.def.cooldown;
        this.emit('ferry', r.x, r.y, goal);
        return true;
      }
      case 'sun': {
        if (this.cooldown > 0) return false;
        this.sun = { x, y, left: MECH.sun.time };
        this.cooldown = this.def.cooldown;
        this.emit('sun', x, y, 0);
        return true;
      }
      case 'vents': {
        if (this.cooldown > 0 || !this.vents.length) return false;
        for (const v of this.vents) if (v.burn <= 0) v.warn = Math.max(0.01, Math.min(v.warn > 0 ? v.warn : 9, 0.55));
        this.ventT = MECH.vents.every;
        this.cooldown = this.def.cooldown;
        this.emit('bellows', this.vents[0].x, this.vents[0].y, 0);
        return true;
      }
      case 'lens': {
        const s = this.lensAt;
        if (!s || this.cooldown > 0) return false;
        this.beam = { sx: s.x, sy: s.y, x, y, gx: x, gy: y, left: MECH.lens.time, tick: 0 };
        this.cooldown = this.def.cooldown;
        this.emit('lens', x, y, 0);
        return true;
      }
      default:
        return false;
    }
  }

  /** Point the lens somewhere else while it burns. */
  steer(x: number, y: number): void {
    if (this.beam) {
      this.beam.gx = x;
      this.beam.gy = y;
    }
  }

  private emit(what: MechEvent, x: number, y: number, i: number): void {
    this.w.events.push({ type: 'mech', what, x, y, i });
  }

  // ------------------------------------------------------------------------------------------ hooks for the rest of the sim
  /** How much faster a tower works just now. */
  hasteOf(t: Tower): number {
    const s = this.sun;
    return s && Math.hypot(t.x - s.x, t.y - s.y) <= MECH.sun.radius ? MECH.sun.haste : 1;
  }

  /** How far along its road a walker may go before the ice stops it (Infinity: nothing in its way). */
  wallStop(e: Enemy): number {
    const wl = this.wall;
    if (!wl || e.flying) return Infinity;
    const wd = wl.ds[e.path];
    if (wd === null || wd === undefined || e.d > wd + 0.3) return Infinity;
    return wd - MECH.icewall.stop - (e.id % 4) * 0.28;
  }

  /** A foe swings at the wall. */
  hitWall(amount: number): void {
    const wl = this.wall;
    if (!wl) return;
    wl.hp -= amount;
    wl.hitSeq++;
    this.emit('wallHit', wl.x, wl.y, 0);
    if (wl.hp <= 0) this.breakWall();
  }

  private breakWall(): void {
    const wl = this.wall;
    if (!wl) return;
    this.wall = null;
    // the shards chill whatever was crowding it
    for (const e of this.w.enemies) {
      if (!e.alive || Math.hypot(e.x - wl.x, e.y - wl.y) > 2.4) continue;
      e.slowAmt = Math.max(e.slowT > 0 ? e.slowAmt : 0, 0.4);
      e.slowT = 2.5;
    }
    this.emit('wallBreak', wl.x, wl.y, 0);
  }

  /** Which arm of the fork a walker arriving at it should take. */
  route(e: Enemy): void {
    const f = this.fork;
    if (!f || e.forked || e.d < f.d - 0.3) return;
    if (!e.flying && e.d <= f.d + 0.3 && e.path <= 1) e.path = f.to;
    e.forked = true;
  }

  // ------------------------------------------------------------------------------------------ the step
  step(dt: number): void {
    const w = this.w;
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);
    for (const e of w.enemies) {
      e.mslow = 0;
      e.vuln = 1;
    }
    switch (this.kind) {
      case 'watchfires': {
        const M = MECH.watchfires;
        this.braziers.forEach((b, i) => {
          if (b.lit > 0) {
            b.lit -= dt;
            if (b.lit <= 0) {
              b.lit = 0;
              b.rest = M.rest;
              this.emit('out', b.x, b.y, i);
              return;
            }
            for (const e of w.enemies) {
              if (!e.alive || Math.hypot(e.x - b.x, e.y - b.y) > M.radius) continue;
              e.mslow = Math.max(e.mslow, M.slow);
              e.vuln = Math.max(e.vuln, M.vuln);
            }
          } else if (b.rest > 0) b.rest = Math.max(0, b.rest - dt);
        });
        break;
      }
      case 'bale': {
        const b = this.bale;
        if (!b) break;
        const M = MECH.bale;
        const move = M.speed * dt;
        b.d -= move;
        b.roll += move;
        w.paths[b.path].at(b.d, tmp);
        b.x = tmp.x;
        b.y = tmp.y;
        b.tx = tmp.tx;
        b.ty = tmp.ty;
        for (const e of w.enemies) {
          if (!e.alive || e.flying || b.hit.has(e.id)) continue;
          if (Math.hypot(e.x - b.x, e.y - b.y) > M.radius + e.def.radius * 0.5) continue;
          b.hit.add(e.id);
          if (!e.def.boss) {
            w.shove(e, M.knock);
          }
          this.emit('baleHit', e.x, e.y, 0);
          w.damage(e, M.dmg * this.scale * (e.def.boss ? 0.5 : 1), 'true');
        }
        if (b.d <= b.end) {
          this.bale = null;
          this.emit('baleEnd', b.x, b.y, 0);
        }
        break;
      }
      case 'icewall': {
        const wl = this.wall;
        if (!wl) break;
        wl.age += dt;
        // a hearth built too near it thaws it from the side
        const warm = w.towers.some((t) => t.kind === 'hearth' && t.buildT <= 0 && Math.hypot(t.x - wl.x, t.y - wl.y) <= w.towerLevel(t).range + 1);
        wl.life -= dt * (warm ? 2.5 : 1);
        if (wl.life <= 0) this.breakWall();
        break;
      }
      case 'ferry': {
        const r = this.raft;
        if (!r) break;
        if (r.moving) {
          const g = r.stops[r.goal];
          const dx = g.x - r.x;
          const dy = g.y - r.y;
          const dist = Math.hypot(dx, dy);
          const stepLen = MECH.ferry.speed * dt;
          if (dist <= stepLen) {
            r.x = g.x;
            r.y = g.y;
            r.at = r.goal;
            r.moving = false;
            this.emit('dock', r.x, r.y, r.at);
          } else {
            r.x += (dx / dist) * stepLen;
            r.y += (dy / dist) * stepLen;
          }
          const pad = w.pads[r.pad];
          pad.x = r.x;
          pad.y = r.y;
          if (pad.tower) w.carry(pad.tower, r.x, r.y, !r.moving);
        }
        break;
      }
      case 'sun': {
        const s = this.sun;
        if (!s) break;
        s.left -= dt;
        if (s.left <= 0) {
          this.sun = null;
          this.emit('sunEnd', s.x, s.y, 0);
        }
        break;
      }
      case 'vents': {
        const M = MECH.vents;
        if (!this.vents.length) break;
        this.ventT -= dt;
        if (this.ventT <= 0) {
          this.ventT = M.every;
          const v = this.vents[this.ventI % this.vents.length];
          this.ventI++;
          if (v.warn <= 0 && v.burn <= 0) {
            v.warn = M.warn;
            this.emit('ventWarn', v.x, v.y, this.vents.indexOf(v));
          }
        }
        this.vents.forEach((v, i) => {
          if (v.warn > 0) {
            v.warn -= dt;
            if (v.warn <= 0) {
              v.warn = 0;
              v.burn = M.burn;
              v.tick = 0;
              v.seq++;
              this.emit('vent', v.x, v.y, i);
            }
          } else if (v.burn > 0) {
            v.burn -= dt;
            v.tick -= dt;
            if (v.tick <= 0) {
              v.tick += TICK;
              for (const e of w.enemies) {
                if (!e.alive || Math.hypot(e.x - v.x, e.y - v.y) > M.radius + e.def.radius * 0.5) continue;
                w.damage(e, M.dps * this.scale * TICK, 'true');
              }
            }
          }
        });
        break;
      }
      case 'lens': {
        const b = this.beam;
        if (!b) break;
        const M = MECH.lens;
        const dx = b.gx - b.x;
        const dy = b.gy - b.y;
        const dist = Math.hypot(dx, dy);
        const stepLen = M.steer * dt;
        if (dist <= stepLen) {
          b.x = b.gx;
          b.y = b.gy;
        } else {
          b.x += (dx / dist) * stepLen;
          b.y += (dy / dist) * stepLen;
        }
        b.tick -= dt;
        const hurt = b.tick <= 0;
        if (hurt) b.tick += TICK;
        for (const e of w.enemies) {
          if (!e.alive || Math.hypot(e.x - b.x, e.y - b.y) > M.radius + e.def.radius * 0.5) continue;
          e.mslow = Math.max(e.mslow, M.slow);
          if (hurt) w.damage(e, M.dps * this.scale * TICK, 'true');
        }
        b.left -= dt;
        if (b.left <= 0) {
          this.beam = null;
          this.emit('lensEnd', b.x, b.y, 0);
        }
        break;
      }
      default:
        break;
    }
  }
}
