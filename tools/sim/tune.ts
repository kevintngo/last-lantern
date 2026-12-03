/**
 * Finds, for each level and each of a few wave-on-wave ramps, the toughness (LevelDef.hp) at which the scripted
 * commander just holds on normal:
 *   npx tsx tools/sim/tune.ts [level]
 * The answer is a starting point for the numbers in src/data/levels.ts, not a replacement for playing it.
 */
import { LEVELS } from '../../src/data/levels';
import type { Variant } from '../../src/data/types';
import { last, run } from './bot';

const only = (globalThis as unknown as { process: { argv: string[] } }).process.argv[2];
const WANT = 13;
for (let li = 0; li < LEVELS.length; li++) {
  const level = LEVELS[li] as { hp: number; ramp?: number; id: string; waves: unknown[] };
  if (only && level.id !== only) continue;
  const was = [level.hp, level.ramp];
  for (const ramp of [0, 0.5, 1, 1.5, 2.2]) {
    level.ramp = ramp;
    const lives = (hp: number): number[] => {
      level.hp = hp;
      const out: number[] = [];
      for (const variant of ['wide', 'tall'] as Variant[]) for (const seed of [11, 29]) out.push(run(li, variant, 'normal', 'good', seed).lives);
      return out;
    };
    let lo = 0.2;
    let hi = 2.2;
    for (let i = 0; i < 7; i++) {
      const mid = (lo + hi) / 2;
      if (Math.min(...lives(mid)) >= WANT) lo = mid;
      else hi = mid;
    }
    // where it bites: lives lost per third of the level when it is a little tougher than the commander can bear
    level.hp = lo * 1.12;
    const thirds = [0, 0, 0];
    let gold = 0;
    for (const variant of ['wide', 'tall'] as Variant[]) {
      const r = run(li, variant, 'normal', 'good', 11);
      gold = Math.max(gold, r.gold);
      last.leaks.forEach((v, i) => (thirds[Math.min(2, Math.floor((i * 3) / level.waves.length))] += v));
    }
    level.hp = lo;
    const at = lives(lo);
    const vet = (['wide', 'tall'] as Variant[]).map((v) => run(li, v, 'veteran', 'good', 11)).map((r) => (r.state === 'won' ? 'won ' + r.lives : 'lost w' + r.wave));
    console.log(level.id.padEnd(11), 'ramp', ramp.toFixed(1), 'holds at hp', lo.toFixed(2), 'lives', at.join('/').padEnd(12), 'bites in thirds', thirds.join('/').padEnd(9), 'gold left', String(gold).padEnd(5), 'veteran:', vet.join(', '));
  }
  level.hp = was[0] as number;
  level.ramp = was[1];
}
