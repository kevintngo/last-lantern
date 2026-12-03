/**
 * Headless balance runs. Not part of the game: a scripted commander plays every level so wave numbers can be tuned.
 *   npm run sim [-- level]
 */
import { LEVELS } from '../../src/data/levels';
import type { Variant } from '../../src/data/types';
import { run } from './bot';

const only = (globalThis as unknown as { process: { argv: string[] } }).process.argv[2];
const rows: ReturnType<typeof run>[] = [];
for (let li = 0; li < LEVELS.length; li++) {
  if (only && LEVELS[li].id !== only) continue;
  for (const variant of ['wide', 'tall'] as Variant[]) {
    rows.push(run(li, variant, 'normal', 'good', 11));
    rows.push(run(li, variant, 'veteran', 'good', 11));
    rows.push(run(li, variant, 'normal', 'plain', 11));
    if (variant === 'wide') rows.push(run(li, variant, 'story', 'idle', 11));
  }
}
console.table(rows);
