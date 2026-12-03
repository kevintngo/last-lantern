/**
 * Headless balance runs. Not part of the game: a scripted commander plays every level so wave numbers can be tuned.
 */
import { MECH, TOWERS, uniqueTower } from '../../src/data/defs';
import { LEVELS, layoutFor } from '../../src/data/levels';
import type { Difficulty, TowerKind, Variant } from '../../src/data/types';
import { World } from '../../src/sim/world';

type Style = 'good' | 'plain' | 'idle';

function coverage(w: World, pad: number, range: number): number {
  const p = w.pads[pad];
  let c = 0;
  for (const path of w.paths) {
    for (let d = 0; d < path.length; d += 0.5) {
      const s = path.at(d, { x: 0, y: 0, tx: 0, ty: 0 });
      if (Math.hypot(s.x - p.x, s.y - p.y) <= range) c += 0.5 * (0.6 + 0.4 * (d / path.length));
    }
  }
  return c;
}

/** A sensible player's use of the level's own power. */
function usePower(w: World): void {
  const m = w.mech;
  const near = (x: number, y: number, r: number, air = true): number => {
    let n = 0;
    for (const e of w.enemies) if (e.alive && (air || !e.flying) && Math.hypot(e.x - x, e.y - y) <= r) n += e.def.boss ? 5 : 1;
    return n;
  };
  const densest = (r: number): { x: number; y: number; n: number } | null => {
    let best: { x: number; y: number; n: number } | null = null;
    for (const e of w.enemies) {
      const n = near(e.x, e.y, r);
      if (!best || n > best.n) best = { x: e.x, y: e.y, n };
    }
    return best;
  };
  switch (m.kind) {
    case 'watchfires':
      m.braziers.forEach((b, i) => {
        if (b.lit <= 0 && b.rest <= 0 && near(b.x, b.y, MECH.watchfires.radius) >= 3) m.use(0, 0, i);
      });
      break;
    case 'bale': {
      let n = 0;
      for (const e of w.enemies) if (!e.flying && w.paths[e.path].length - e.d < 18) n += e.def.boss ? 4 : 1;
      if (n >= 4) m.use();
      break;
    }
    case 'fork': {
      // keep the two arms evenly loaded
      const f = m.fork;
      if (!f || m.cooldown > 0) break;
      let a = 0;
      let b = 0;
      for (const e of w.enemies) if (!e.flying && e.forked) e.path === 0 ? a++ : b++;
      if ((f.to === 0 && a > b + 3) || (f.to === 1 && b > a + 3)) m.use();
      break;
    }
    case 'icewall': {
      const s = m.wallSpot;
      if (s && !m.wall && near(s.x, s.y, 5, false) >= 3) m.use();
      break;
    }
    case 'sun': {
      let best: { x: number; y: number; n: number } | null = null;
      for (const t of w.towers) {
        let n = 0;
        for (const o of w.towers) if (Math.hypot(o.x - t.x, o.y - t.y) <= MECH.sun.radius) n++;
        if (near(t.x, t.y, 5) >= 4 && (!best || n > best.n)) best = { x: t.x, y: t.y, n };
      }
      if (best && best.n >= 2) m.use(best.x, best.y);
      break;
    }
    case 'vents':
      if (m.vents.some((v) => near(v.x, v.y, MECH.vents.radius + 0.8) >= 2)) m.use();
      break;
    case 'lens': {
      const d = densest(MECH.lens.radius);
      if (m.beam && d) m.steer(d.x, d.y);
      else if (d && d.n >= 4) m.use(d.x, d.y);
      break;
    }
    default:
      break;
  }
}

/** Per-wave detail of the most recent run: lives lost to each wave, and how far its foes got (0 to 1). */
export let last: { leaks: number[]; press: number[] } = { leaks: [], press: [] };

export function run(levelIndex: number, variant: Variant, diff: Difficulty, style: Style, seed: number, own = true) {
  const level = LEVELS[levelIndex];
  const w = new World(level, layoutFor(level.id, variant), diff, seed, variant);
  const order: TowerKind[] = style === 'good' ? ['archer', 'guard', 'storm', 'archer', 'bombard', 'archer', 'storm', 'guard', 'bombard', 'archer', 'storm', 'bombard'] : ['archer'];
  // the level's own tower goes up sixth, once the basics stand and the first upgrades are in
  // (the orrery only multiplies what is already there, so it comes later still)
  const u = own && style === 'good' ? uniqueTower(level.id) : null;
  if (u) order.splice(u === 'orrery' ? 7 : 5, 0, u);
  let built = 0;
  let think = 0;
  let maxT = 0;
  let seen = -1;
  const lost: number[] = [];
  const born = new Map<object, number>();
  const far = new Map<object, number>();
  const leaks: number[] = level.waves.map(() => 0);
  const dt = 1 / 60;
  const pads = w.pads.map((_, i) => i).sort((a, b) => coverage(w, b, 5.4) - coverage(w, a, 5.4));
  while (w.state === 'play' && w.time < 3600) {
    think -= dt;
    if (think <= 0 && style !== 'idle') {
      think = 0.5;
      // spend: upgrade when a tower can be raised for less than a new one would cost, otherwise build
      for (let guard = 0; guard < 6; guard++) {
        const kind = order[built % order.length];
        // a hearth is kept well away from the ice wall it would thaw
        const ws = kind === 'hearth' ? w.mech.wallSpot : null;
        const far = (i: number): boolean => !ws || Math.hypot(w.pads[i].x - ws.x, w.pads[i].y - ws.y) > TOWERS.hearth.levels[2].range + 1.5;
        const free = pads.find((i) => !w.pads[i].tower && far(i));
        if (free === undefined && ws && pads.some((i) => !w.pads[i].tower)) {
          // nowhere safe for it on this layout: leave it out
          built++;
          continue;
        }
        const buildCost = free !== undefined ? TOWERS[kind].levels[0].cost : Infinity;
        let up: { t: (typeof w.towers)[number]; cost: number } | null = null;
        if (style === 'good') {
          for (const t of w.towers) {
            const c = w.upgradeCost(t);
            if (c !== null && t.buildT <= 0 && (!up || c < up.cost)) up = { t, cost: c };
          }
        }
        const preferUp = up && (free === undefined || (w.towers.length >= 4 && up.cost <= buildCost * 1.7 && w.towers.length % 2 === 0));
        if (preferUp && up && w.gold >= up.cost) {
          w.upgrade(up.t);
        } else if (free !== undefined && w.gold >= buildCost && !preferUp) {
          w.build(free, kind);
          built++;
        } else if (up && free === undefined && w.gold >= up.cost) {
          w.upgrade(up.t);
        } else break;
      }
      if (w.waveIndex < 0) w.callWave();
      else if (style === 'good' && w.nextIn !== null && w.enemies.length === 0) w.callWave();
      if (style === 'good') {
        if (w.canCast('ember')) {
          let best = null as null | { x: number; y: number; n: number };
          for (const e of w.enemies) {
            let n = 0;
            for (const o of w.enemies) if (Math.hypot(o.x - e.x, o.y - e.y) < 2.2) n += o.def.boss ? 5 : 1;
            if (!best || n > best.n) best = { x: e.x, y: e.y, n };
          }
          if (best && best.n >= 5) w.cast('ember', best.x, best.y);
        }
        if (w.canCast('watch')) {
          let lead = null as null | (typeof w.enemies)[number];
          for (const e of w.enemies) if (!e.flying && (!lead || w.paths[e.path].length - e.d < w.paths[lead.path].length - lead.d)) lead = e;
          if (lead && w.paths[lead.path].length - lead.d < 18) {
            const p = w.paths[lead.path].at(lead.d + 2.5, { x: 0, y: 0, tx: 0, ty: 0 });
            w.cast('watch', p.x, p.y);
          }
        }
      }
    }
    if (style === 'good' && think === 0.5) usePower(w);
    w.step(dt);
    for (const e of w.enemies) {
      if (!born.has(e)) born.set(e, Math.max(0, w.waveIndex));
      far.set(e, Math.min(1, e.d / (w.paths[e.path].length - w.layout.gate)));
    }
    for (const ev of w.events) if (ev.type === 'leak') leaks[born.get(ev.enemy) ?? Math.max(0, w.waveIndex)] += ev.lives;
    if (w.waveIndex !== seen) {
      seen = w.waveIndex;
      lost.push(w.lives);
    }
    w.events.length = 0;
    maxT = Math.max(maxT, w.towers.length);
  }
  // how hard each wave pressed: the mean progress of the fifth of its foes that got furthest
  const press: number[] = level.waves.map((_, i) => {
    const got: number[] = [];
    for (const [e, wv] of born) if (wv === i) got.push(far.get(e) ?? 0);
    got.sort((a, b) => b - a);
    const n = Math.max(1, Math.ceil(got.length / 5));
    return got.length ? got.slice(0, n).reduce((a, b) => a + b, 0) / n : 0;
  });
  last = { leaks, press };
  return { level: level.id, variant, diff, style, state: w.state, wave: w.waveIndex + 1, of: w.totalWaves, lives: w.lives, gold: w.gold, kills: w.kills, towers: maxT, time: Math.round(w.time), trace: lost.join(' ') };
}

