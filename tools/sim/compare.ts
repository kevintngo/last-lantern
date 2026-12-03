/**
 * Compact balance table: every level and layout, the good bot on Normal and Veteran (with and without the level's own
 * tower) over a few seeds, and the archers-only bot. Each cell is the lives left, or "L7" for a loss on wave 7.
 *   npx tsx tools/sim/compare.ts [level]
 */
import { LEVELS } from '../../src/data/levels';
import type { Difficulty, Variant } from '../../src/data/types';
import { run } from './bot';

const only = (globalThis as unknown as { process: { argv: string[] } }).process.argv[2];
const SEEDS = [11, 12, 13, 14, 15];
const cell = (r: ReturnType<typeof run>): string => (r.state === 'won' ? String(r.lives) : 'L' + r.wave);
const rows: Record<string, string>[] = [];
for (let li = 0; li < LEVELS.length; li++) {
  if (only && LEVELS[li].id !== only) continue;
  for (const variant of ['wide', 'tall'] as Variant[]) {
    const row: Record<string, string> = { level: LEVELS[li].id, v: variant };
    const cfg: [string, Difficulty, boolean][] = [['normal', 'normal', true], ['vet', 'veteran', true], ['vet-core', 'veteran', false]];
    for (const [name, diff, own] of cfg) {
      const rs = SEEDS.map((s) => run(li, variant, diff, 'good', s, own));
      row[name] = rs.map(cell).join(' ');
      if (name === 'vet') row['gold'] = String(Math.round(rs.reduce((a, r) => a + r.gold, 0) / rs.length));
    }
    row['plain'] = cell(run(li, variant, 'normal', 'plain', 11));
    rows.push(row);
  }
}
console.table(rows);
