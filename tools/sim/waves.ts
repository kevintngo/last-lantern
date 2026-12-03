/**
 * Where a level hurts: lives lost on each wave (summed over seeds) and how far its leading foes got, for the good bot.
 *   npx tsx tools/sim/waves.ts <level> [normal|veteran] [own|core]
 */
import { LEVELS } from '../../src/data/levels';
import type { Difficulty, Variant } from '../../src/data/types';
import { last, run } from './bot';

const argv = (globalThis as unknown as { process: { argv: string[] } }).process.argv;
const id = argv[2];
const diff = (argv[3] ?? 'veteran') as Difficulty;
const own = argv[4] === 'own';
const li = LEVELS.findIndex((l) => l.id === id);
for (const variant of ['wide', 'tall'] as Variant[]) {
  const leaks = LEVELS[li].waves.map(() => 0);
  const press = LEVELS[li].waves.map(() => 0);
  const res: string[] = [];
  for (const seed of [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]) {
    const r = run(li, variant, diff, 'good', seed, own);
    res.push(r.state === 'won' ? String(r.lives) : 'L' + r.wave);
    last.leaks.forEach((v, i) => (leaks[i] += v));
    last.press.forEach((v, i) => (press[i] += v / 10));
  }
  console.log(`${id} ${variant} ${diff} ${own ? 'own' : 'core'}: ${res.join(' ')}`);
  console.log('  leaks ' + leaks.map((v) => String(v).padStart(3)).join(''));
  console.log('  press ' + press.map((v) => String(Math.round(v * 100)).padStart(3)).join(''));
}
