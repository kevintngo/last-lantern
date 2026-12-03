import { ENEMIES, uniqueTower } from '../data/defs';
import { rosterOf } from '../data/levels';
import type { EnemyDef, LevelDef } from '../data/types';
import type { Atlas } from '../render/atlas';
import { uiAsset } from '../ui/el';

/** The sprite set a foe is drawn with just now: its own once that is drawn and loaded, its stand-in until then. */
export function spriteOf(atlas: Atlas, def: EnemyDef): string {
  return atlas.has(def.sprite + (def.flying ? '.fly_side' : '.walk_side')) ? def.sprite : (def.fallback ?? 'snuffer');
}

/** The sheets a level needs loaded besides the common ones: its cast, and its own tower (with the heron that lives on it). */
export function castSheets(atlas: Atlas, level: LevelDef): string[] {
  const cast = rosterOf(level).map((k) => {
    const d = ENEMIES[k];
    return atlas.exists(d.sprite) ? d.sprite : (d.fallback ?? 'snuffer');
  });
  const own = uniqueTower(level.id);
  if (own) cast.push('u_' + level.id);
  if (own === 'heron') cast.push('heron');
  return [...new Set(cast)].filter((s) => atlas.exists(s));
}

/** The drawing that stands for a foe in the interface. */
export function portraitKey(atlas: Atlas, def: EnemyDef): string {
  return spriteOf(atlas, def) + (def.flying ? '.fly_side' : '.walk_side');
}

/** A foe's drawn close-up for the interface, or null if it has none. */
export function faceOf(atlas: Atlas, def: EnemyDef): string | null {
  const s = spriteOf(atlas, def);
  return atlas.hasFace(s) ? uiAsset('portraits/' + s) : null;
}

/** The close-ups a level's cast shows in the interface, to fetch before the level starts. */
export function castFaces(atlas: Atlas, level: LevelDef): string[] {
  return castSheets(atlas, level)
    .filter((s) => atlas.hasFace(s))
    .map((s) => uiAsset('portraits/' + s));
}
