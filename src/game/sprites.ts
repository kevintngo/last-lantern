import { ENEMIES } from '../data/defs';
import { rosterOf } from '../data/levels';
import type { EnemyDef, LevelDef } from '../data/types';
import type { Atlas } from '../render/atlas';

/** The sprite set a foe is drawn with just now: its own once that is drawn and loaded, its stand-in until then. */
export function spriteOf(atlas: Atlas, def: EnemyDef): string {
  return atlas.has(def.sprite + (def.flying ? '.fly_side' : '.walk_side')) ? def.sprite : (def.fallback ?? 'snuffer');
}

/** The sheets a level's cast needs loaded. */
export function castSheets(atlas: Atlas, level: LevelDef): string[] {
  return rosterOf(level).map((k) => {
    const d = ENEMIES[k];
    return atlas.exists(d.sprite) ? d.sprite : (d.fallback ?? 'snuffer');
  });
}

/** The drawing that stands for a foe in the interface. */
export function portraitKey(atlas: Atlas, def: EnemyDef): string {
  return spriteOf(atlas, def) + (def.flying ? '.fly_side' : '.walk_side');
}
