import { BOSS_TEMPO, POSE_TIME, SWING, type Pose } from '../sim/world';

/**
 * Hand-drawn timing: how long each drawing of an animation is held, relative to the others. A wind-up is held, the
 * swing itself goes by in a flash, the blow is held. A zero skips a drawing (the stance an animation starts from).
 */
export const HOLDS = {
  attack: [1.2, 1.5, 1.3, 0.6, 1.6, 1, 0.9, 0.9],
  death: [1.6, 1, 1, 1, 1, 1, 1.1, 1.3],
  hit: [0, 1.3, 1.1, 0.9, 0.9, 0.8, 0.7, 0.6],
  roar: [0.6, 1, 1.1, 1.6, 1.8, 1.6, 1.1, 1.2],
  hurt: [0.4, 1.5, 1.3, 1.1, 1.1, 1, 1, 0.9],
  summon: [0.5, 1, 1, 1.3, 1.3, 1.1, 1, 0.8],
  rage: [0.4, 1, 1, 1.2, 1.2, 1.2, 1.1, 0.9],
  heal: [0.5, 1, 1, 1.3, 1.3, 1.1, 1, 0.8],
  gloat: [0.6, 1, 1.1, 1.4, 1.4, 1.4, 1.2, 1.5],
  cheer: [0.6, 1, 1.2, 1.1, 1, 1, 1, 1.1],
} as const;
export type Holds = readonly number[];

/** Which drawing a pose plays. */
export const POSE_DRAWING: Record<Pose, keyof typeof HOLDS> = { roar: 'roar', hurt: 'hurt', summon: 'summon', rage: 'rage', cast: 'heal', stagger: 'hit' };

const sum = (h: Holds, n: number): number => {
  let s = 0;
  for (let i = 0; i < n; i++) s += h[i] ?? 1;
  return s;
};

/** The drawing on screen `t` seconds into an animation of `n` drawings that lasts `total` seconds. */
export function drawingAt(h: Holds, n: number, total: number, t: number): number {
  let u = (t / total) * sum(h, n);
  for (let i = 0; i < n; i++) {
    const k = h[i] ?? 1;
    if (u < k) return i;
    u -= k;
  }
  return n - 1;
}

/** Seconds one drawing of an attack is held per unit: the blow lands on the fifth drawing, exactly SWING in. */
const ATTACK_UNIT = SWING / (HOLDS.attack[0] + HOLDS.attack[1] + HOLDS.attack[2] + HOLDS.attack[3]);
export const attackTime = (boss: boolean): number => sum(HOLDS.attack, 8) * ATTACK_UNIT * (boss ? BOSS_TEMPO : 1);
export const DEATH_TIME = sum(HOLDS.death, 8) * 0.09;
export const GLOAT_TIME = 1.25;
export const CHEER_TIME = 0.95;
export const FLINCH_TIME = 0.45;
/** Seconds per drawing of the stance a fighter holds between blows. */
export const READY_BEAT = 0.11;
export const poseTime = (p: Pose): number => POSE_TIME[p];
