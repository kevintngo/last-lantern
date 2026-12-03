/** Prints what each level throws at the player: how much health in all, and how much gold comes back. */
import { ENEMIES } from '../../src/data/defs';
import { LEVELS, rosterOf } from '../../src/data/levels';

for (const lv of LEVELS) {
  let hp = 0;
  let gold = 0;
  let n = 0;
  for (const w of lv.waves) {
    for (const g of w.groups) {
      const d = ENEMIES[g.kind];
      hp += (d.hp * (g.hpMul ?? 1) * g.count * lv.hp) / (1 - Math.max(d.armor, 0) * 0.5);
      gold += d.bounty * g.count;
      n += g.count;
    }
  }
  console.log(lv.id.padEnd(11), 'waves', lv.waves.length, 'foes', n, 'ehp', Math.round(hp), 'bounty', gold, 'start', lv.startGold, 'ehp/gold', (hp / (gold + lv.startGold)).toFixed(1));
  console.log('   ', rosterOf(lv).map((k) => { const d = ENEMIES[k]; return k + ':' + d.hp + 'hp/' + d.speed + '/a' + d.armor + '/m' + d.mres + '/$' + d.bounty; }).join('  '));
}
