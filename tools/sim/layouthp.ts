/**
 * Scan a level's per-layout foe health on Veteran (core towers only, five seeds) to even its layouts out.
 *   npx tsx tools/sim/layouthp.ts <level> [from] [to] [step]
 */
import { LEVELS } from '../../src/data/levels';
import type { Variant } from '../../src/data/types';
import { run } from './bot';

const argv = (globalThis as unknown as { process: { argv: string[] } }).process.argv;
const li = LEVELS.findIndex((l) => l.id === argv[2]);
const from = Number(argv[3] ?? 0.7);
const to = Number(argv[4] ?? 1.15);
const step = Number(argv[5] ?? 0.05);
const level = LEVELS[li];
const keep = { ...(level.layoutHp ?? {}) };
for (const variant of ['wide', 'tall'] as Variant[]) {
  const out: string[] = [];
  for (let m = from; m <= to + 1e-9; m += step) {
    level.layoutHp = { ...keep, [variant]: m };
    const rs = [11, 12, 13, 14, 15].map((s) => run(li, variant, 'veteran', 'good', s, false));
    const lives = rs.map((r) => (r.state === 'won' ? r.lives : -10));
    const mean = lives.reduce((a, b) => a + b, 0) / lives.length;
    out.push(`${m.toFixed(2)}: ${lives.map((v) => (v < 0 ? ' L' : String(v).padStart(2))).join(' ')}  mean ${mean.toFixed(1)}`);
  }
  level.layoutHp = keep;
  console.log(`${level.id} ${variant} (now ${keep[variant] ?? 1})\n  ` + out.join('\n  '));
}
