/**
 * Does a level's own tower pull its weight? Veteran, good bot, five seeds per layout: core towers only against the
 * same build order with the level's own tower put up sixth.
 *   npx tsx tools/sim/own.ts [level]
 */
import { LEVELS } from '../../src/data/levels';
import type { Variant } from '../../src/data/types';
import { run } from './bot';

const only = (globalThis as unknown as { process: { argv: string[] } }).process.argv[2];
const SEEDS = Array.from({ length: Number((globalThis as unknown as { process: { env: Record<string, string> } }).process.env.SEEDS ?? 5) }, (_, i) => 11 + i);
const score = (r: ReturnType<typeof run>): number => (r.state === 'won' ? r.lives : -10);
for (let li = 1; li < LEVELS.length; li++) {
  if (only && LEVELS[li].id !== only) continue;
  const line: string[] = [LEVELS[li].id.padEnd(11)];
  for (const variant of ['wide', 'tall'] as Variant[]) {
    const core = SEEDS.map((s) => score(run(li, variant, 'veteran', 'good', s, false)));
    const own = SEEDS.map((s) => score(run(li, variant, 'veteran', 'good', s, true)));
    const m = (a: number[]): string => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1).padStart(5);
    line.push(`${variant}: core ${m(core)}  own ${m(own)}  [${own.map((v) => (v < 0 ? 'L' : v)).join(' ')}]`);
  }
  console.log(line.join('   '));
}
