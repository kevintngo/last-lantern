import { ENEMIES } from './defs';
import type { EnemyKind, LayoutData, LevelDef, LevelId, Variant, WaveDef, WaveGroup } from './types';
import layouts from './layouts.json';

const g = (kind: EnemyKind, count: number, gap: number, at = 0, path = 0, hpMul?: number): WaveGroup => ({ kind, count, gap, at, path, hpMul });
const w = (next: number, ...groups: WaveGroup[]): WaveDef => ({ groups, next });

export const LEVELS: LevelDef[] = [
  // ------------------------------------------------------------------------------------------------ 1
  {
    id: 'emberfall', index: 0, name: 'Emberfall Pass', tagline: 'A cold road, a ruined keep, and the last light on the mountain.',
    startGold: 250, hp: 1, power: 'watchfires',
    theme: {
      ambient: [0.6, 0.62, 0.9], warm: [1.0, 0.74, 0.44], lightGain: 1.0, shadowDir: [-0.8, 0.4], shadowLen: 1.0,
      shadowColor: [0.05, 0.04, 0.17], shadowAlpha: 0.64, grade: { lift: [0.0, 0.0, 0.012], gain: [1.0, 1.0, 1.0], sat: 1.04 },
      bg: { wb: [1, 1, 1], lo: [1, 1, 1], hi: [1, 1, 1], sat: 1 }, cel: { own: 0.6, ink: 0.5 },
      backdrop: [0.08, 0.07, 0.18], weather: 'embers', music: 'emberfall', ambience: 'wind',
    },
    waves: [
      w(12, g('snuffer', 6, 1.7)),
      w(12, g('snuffer', 9, 1.3)),
      w(14, g('snuffer', 6, 1.3), g('wickrat', 8, 0.55, 7)),
      w(14, g('snuffer', 10, 1.0), g('wickrat', 8, 0.5, 9)),
      w(18, g('snuffer', 8, 1.1), g('boss', 1, 0, 6, 0, 0.3)),
      w(14, g('ironlid', 2, 4.0), g('snuffer', 8, 1.0, 4)),
      w(14, g('gloombat', 6, 1.2), g('snuffer', 10, 0.9, 3)),
      w(16, g('wickrat', 14, 0.45), g('ironlid', 3, 3.0, 5), g('gloombat', 6, 1.0, 12)),
      w(18, g('snuffer', 14, 0.8), g('ironlid', 4, 2.8, 3), g('gloombat', 8, 0.9, 14)),
      w(0, g('snuffer', 12, 0.8), g('wickrat', 12, 0.45, 6), g('ironlid', 3, 2.6, 10), g('boss', 1, 0, 14, 0, 0.55), g('gloombat', 6, 1.0, 20)),
    ],
  },
  // ------------------------------------------------------------------------------------------------ 2
  {
    id: 'marigold', index: 1, name: 'Marigold Vale', tagline: 'Harvest dusk. Two roads run down to the granary gate.',
    startGold: 300, hp: 0.76, ramp: 1.0, layoutHp: { wide: 0.93, tall: 0.95 }, power: 'bale',
    theme: {
      ambient: [1.0, 0.88, 0.78], warm: [1.0, 0.82, 0.55], lightGain: 0.4, shadowDir: [-0.8, 0.36], shadowLen: 1.15,
      shadowColor: [0.3, 0.1, 0.16], shadowAlpha: 0.5, grade: { lift: [0.01, 0.0, 0.0], gain: [1.0, 1.0, 1.0], sat: 1.03 },
      bg: { wb: [0.94, 1.03, 1.08], lo: [0.98, 1, 1.14], hi: [0.9, 0.97, 1.4], sat: 0.96 }, cel: { own: 0.65, ink: 0.5 },
      backdrop: [0.25, 0.1, 0.08], weather: 'leaves', music: 'marigold', ambience: 'fields',
    },
    waves: [
      w(12, g('strawjack', 6, 1.4, 0, 0), g('strawjack', 5, 1.5, 3, 1)),
      w(12, g('strawjack', 8, 1.1, 0, 1), g('thistlekin', 8, 0.5, 4, 0)),
      w(14, g('gourdbrute', 2, 4.0, 0, 0), g('strawjack', 9, 1.0, 2, 1)),
      w(14, g('thistlekin', 10, 0.45, 0, 0), g('thistlekin', 10, 0.45, 2, 1), g('strawjack', 6, 1.0, 8, 0)),
      w(18, g('strawjack', 8, 1.0, 0, 1), g('barleymow', 1, 0, 5, 0, 0.4), g('rookwing', 6, 1.0, 12, 1)),
      w(14, g('strawjack', 10, 0.9, 0, 0), g('gourdbrute', 2, 4.0, 3, 1), g('thistlekin', 8, 0.45, 8, 1)),
      w(14, g('rookwing', 8, 0.9, 0, 0), g('strawjack', 12, 0.8, 0, 0), g('gourdbrute', 2, 3.5, 6, 1)),
      w(16, g('gourdbrute', 3, 3.5, 0, 1), g('thistlekin', 14, 0.4, 4, 0), g('rookwing', 6, 0.9, 9, 1)),
      w(16, g('rookwing', 10, 0.8, 0, 0), g('strawjack', 10, 0.8, 2, 1), g('thistlekin', 12, 0.4, 9, 0)),
      w(18, g('strawjack', 10, 0.8, 0, 0), g('strawjack', 10, 0.8, 0, 1), g('barleymow', 1, 0, 8, 1, 0.6), g('gourdbrute', 2, 4, 10, 0)),
      w(18, g('gourdbrute', 4, 3.0, 0, 0), g('gourdbrute', 3, 3.0, 2, 1), g('thistlekin', 16, 0.4, 8, 1), g('rookwing', 8, 0.8, 12, 0)),
      w(0, g('strawjack', 14, 0.7, 0, 0), g('strawjack', 10, 0.8, 2, 1), g('gourdbrute', 4, 3.0, 6, 1), g('rookwing', 10, 0.8, 14, 0), g('thistlekin', 14, 0.4, 18, 1), g('barleymow', 1, 0, 22, 0, 0.75)),
    ],
  },
  // ------------------------------------------------------------------------------------------------ 3
  {
    id: 'mosswater', index: 2, name: 'Mosswater Mire', tagline: 'The boardwalk forks round the pond. The lamp on the signpost says which way.',
    startGold: 320, hp: 0.38, ramp: 1.5, layoutHp: { wide: 1.12, tall: 0.9 }, power: 'fork',
    theme: {
      ambient: [0.7, 0.84, 0.86], warm: [1.0, 0.8, 0.48], lightGain: 0.8, shadowDir: [-0.7, 0.42], shadowLen: 0.95,
      shadowColor: [0.03, 0.1, 0.14], shadowAlpha: 0.56, grade: { lift: [0.0, 0.006, 0.01], gain: [1.0, 1.0, 1.0], sat: 1.04 },
      bg: { wb: [0.98, 1, 1.02], lo: [1, 1, 1], hi: [0.88, 0.95, 1.15], sat: 1 }, cel: { own: 0.6, ink: 0.5 },
      backdrop: [0.05, 0.12, 0.14], weather: 'fireflies', music: 'mosswater', ambience: 'swamp',
    },
    waves: [
      w(12, g('droplet', 10, 1.0)),
      w(12, g('dampling', 3, 3.0), g('bogtoad', 8, 0.6, 3)),
      w(14, g('dampling', 4, 2.5), g('droplet', 12, 0.8, 2)),
      w(14, g('glimmermoth', 6, 1.0, 0, 0), g('bogtoad', 12, 0.5, 2), g('dampling', 3, 2.6, 6)),
      w(18, g('dampling', 4, 2.4), g('muckmaw', 1, 0, 5, 0, 0.35), g('bogtoad', 10, 0.5, 10)),
      w(14, g('hexer', 2, 5.0, 2), g('dampling', 6, 2.0), g('droplet', 10, 0.7, 6)),
      w(14, g('glimmermoth', 5, 0.9, 0, 0), g('glimmermoth', 5, 0.9, 1, 1), g('bogtoad', 14, 0.45, 3), g('hexer', 1, 0, 7)),
      w(16, g('bogtoad', 18, 0.4), g('dampling', 5, 2.2, 3), g('hexer', 2, 4.0, 6)),
      w(16, g('dampling', 9, 1.7), g('glimmermoth', 8, 0.8, 6, 1), g('droplet', 14, 0.6, 9)),
      w(18, g('droplet', 14, 0.6), g('hexer', 2, 4.0, 2), g('muckmaw', 1, 0, 8, 0, 0.55), g('bogtoad', 12, 0.45, 12)),
      w(18, g('glimmermoth', 8, 0.7, 0, 0), g('glimmermoth', 6, 0.7, 2, 1), g('dampling', 8, 1.8, 3), g('hexer', 3, 3.5, 5), g('bogtoad', 16, 0.4, 12)),
      w(0, g('droplet', 16, 0.55), g('dampling', 8, 1.8, 2), g('hexer', 3, 3.5, 6), g('bogtoad', 18, 0.4, 10), g('glimmermoth', 10, 0.7, 14, 1), g('muckmaw', 1, 0, 20, 0, 0.8)),
    ],
  },
  // ------------------------------------------------------------------------------------------------ 4
  {
    id: 'frostspire', index: 3, name: 'Frostspire Summit', tagline: 'The long road winds. The short road does not. Hold both.',
    startGold: 340, hp: 0.29, ramp: 1.5, layoutHp: { wide: 0.87, tall: 1.22 }, power: 'icewall',
    theme: {
      ambient: [0.84, 0.88, 1.0], warm: [1.0, 0.82, 0.58], lightGain: 0.5, shadowDir: [-0.8, 0.38], shadowLen: 1.05,
      shadowColor: [0.2, 0.26, 0.6], shadowAlpha: 0.5, grade: { lift: [0.0, 0.0, 0.01], gain: [1.0, 1.0, 1.0], sat: 1.03 },
      bg: { wb: [1, 1, 1], lo: [1, 1, 1], hi: [1, 1, 1], sat: 1 }, cel: { own: 0.6, ink: 0.7 },
      backdrop: [0.3, 0.32, 0.5], weather: 'snow', music: 'frostspire', ambience: 'blizzard',
    },
    waves: [
      w(12, g('frostling', 8, 1.2, 0, 0), g('rimestoat', 6, 0.6, 5, 1)),
      w(12, g('frostling', 8, 1.0, 0, 0), g('frostling', 5, 1.4, 2, 1)),
      w(14, g('icehelm', 2, 4.0, 0, 0), g('rimestoat', 10, 0.5, 3, 1), g('hailwing', 5, 1.0, 8, 0)),
      w(14, g('frostling', 12, 0.8, 0, 0), g('frostling', 8, 0.9, 2, 1), g('icehelm', 1, 0, 6, 1)),
      w(18, g('frostling', 10, 0.9, 0, 0), g('yeti', 1, 0, 5, 0, 0.42), g('rimestoat', 10, 0.45, 8, 1)),
      w(14, g('hailwing', 10, 0.8, 0, 0), g('icehelm', 2, 3.5, 1, 1), g('frostling', 8, 0.9, 6, 0)),
      w(14, g('icehelm', 4, 3.0, 0, 0), g('rimestoat', 12, 0.4, 2, 1), g('frostling', 8, 0.9, 6, 1)),
      w(16, g('rimestoat', 16, 0.4, 0, 1), g('frostling', 14, 0.7, 0, 0), g('hailwing', 8, 0.8, 10, 1)),
      w(16, g('icehelm', 3, 3.0, 0, 1), g('icehelm', 3, 3.0, 2, 0), g('hailwing', 8, 0.8, 6, 0), g('frostling', 10, 0.8, 8, 1)),
      w(18, g('frostling', 12, 0.7, 0, 1), g('yeti', 1, 0, 6, 0, 0.65), g('icehelm', 4, 3.0, 8, 0), g('hailwing', 10, 0.7, 12, 0)),
      w(16, g('rimestoat', 18, 0.35, 0, 0), g('rimestoat', 12, 0.4, 2, 1), g('icehelm', 3, 3.0, 6, 1), g('frostling', 10, 0.8, 8, 0)),
      w(16, g('icehelm', 5, 2.6, 0, 0), g('icehelm', 3, 2.8, 3, 1), g('hailwing', 12, 0.6, 8, 0), g('frostling', 12, 0.7, 12, 1)),
      w(18, g('frostling', 18, 0.55, 0, 0), g('icehelm', 6, 2.4, 2, 0), g('rimestoat', 16, 0.35, 6, 1), g('hailwing', 12, 0.6, 14, 1)),
      w(0, g('frostling', 16, 0.6, 0, 0), g('rimestoat', 16, 0.35, 2, 1), g('icehelm', 6, 2.4, 6, 0), g('hailwing', 14, 0.55, 14, 0), g('yeti', 1, 0, 20, 0, 0.9), g('icehelm', 3, 2.6, 24, 1)),
    ],
  },
  // ------------------------------------------------------------------------------------------------ 5
  {
    id: 'saltwind', index: 4, name: 'Saltwind Quay', tagline: 'A black sail at the sea wall and a longboat on the sand. The ferry is yours.',
    startGold: 360, hp: 0.37, ramp: 1.5, layoutHp: { wide: 1.08, tall: 0.9 }, power: 'ferry',
    theme: {
      ambient: [1.0, 0.86, 0.84], warm: [1.0, 0.8, 0.52], lightGain: 0.42, shadowDir: [-0.8, 0.36], shadowLen: 1.15,
      shadowColor: [0.24, 0.12, 0.32], shadowAlpha: 0.5, grade: { lift: [0.008, 0.0, 0.004], gain: [1.0, 1.0, 1.0], sat: 1.03 },
      bg: { wb: [0.98, 1.02, 1.02], lo: [1, 0.98, 1.1], hi: [0.9, 0.96, 1.25], sat: 0.97 }, cel: { own: 0.65, ink: 0.5 },
      backdrop: [0.2, 0.1, 0.16], weather: 'petals', music: 'saltwind', ambience: 'harbour',
    },
    waves: [
      w(12, g('bilgegob', 8, 1.2, 0, 0)),
      w(12, g('bilgegob', 6, 1.2, 0, 1), g('scuttler', 8, 0.6, 3, 0)),
      w(14, g('bilgegob', 10, 1.0, 0, 0), g('scuttler', 8, 0.5, 4, 1)),
      w(14, g('shellback', 2, 4.5, 0, 0), g('bilgegob', 8, 0.9, 2, 1), g('gullsnatch', 5, 1.0, 8, 0)),
      w(18, g('bilgegob', 10, 0.9, 0, 0), g('dowse', 1, 0, 5, 0, 0.4), g('scuttler', 10, 0.45, 9, 1)),
      w(14, g('gullsnatch', 10, 0.8, 0, 1), g('bilgegob', 12, 0.8, 0, 0), g('shellback', 2, 4, 4, 1)),
      w(14, g('scuttler', 14, 0.4, 0, 0), g('scuttler', 12, 0.4, 2, 1), g('shellback', 2, 4.0, 5, 0)),
      w(16, g('shellback', 3, 3.5, 0, 1), g('bilgegob', 14, 0.7, 0, 0), g('gullsnatch', 8, 0.8, 9, 0)),
      w(16, g('bilgegob', 12, 0.7, 0, 1), g('shellback', 4, 3.2, 2, 0), g('scuttler', 14, 0.4, 8, 1)),
      w(18, g('bilgegob', 12, 0.7, 0, 0), g('gullsnatch', 10, 0.7, 2, 1), g('dowse', 1, 0, 7, 1, 0.6), g('shellback', 3, 3.2, 10, 0)),
      w(16, g('scuttler', 18, 0.35, 0, 0), g('gullsnatch', 12, 0.6, 3, 0), g('shellback', 3, 3.0, 5, 1), g('bilgegob', 10, 0.8, 9, 1)),
      w(16, g('shellback', 5, 2.8, 0, 0), g('shellback', 3, 3.0, 3, 1), g('bilgegob', 16, 0.6, 6, 1), g('gullsnatch', 10, 0.6, 12, 0)),
      w(18, g('bilgegob', 18, 0.55, 0, 0), g('scuttler', 18, 0.35, 3, 1), g('shellback', 5, 2.6, 6, 0), g('gullsnatch', 14, 0.55, 14, 1)),
      w(0, g('bilgegob', 16, 0.6, 0, 0), g('scuttler', 16, 0.35, 2, 1), g('shellback', 6, 2.6, 6, 0), g('gullsnatch', 14, 0.55, 14, 0), g('dowse', 1, 0, 20, 0, 0.9), g('shellback', 3, 2.8, 24, 1)),
    ],
  },
  // ------------------------------------------------------------------------------------------------ 6
  {
    id: 'dunehold', index: 5, name: 'Dunehold', tagline: 'One long road that crosses itself. Stand at the crossing and you hold it twice.',
    startGold: 380, hp: 0.54, ramp: 2.2, layoutHp: { wide: 0.83, tall: 0.88 }, power: 'sun',
    theme: {
      ambient: [1.0, 0.94, 0.82], warm: [1.0, 0.86, 0.58], lightGain: 0.25, shadowDir: [-0.75, 0.4], shadowLen: 1.2,
      shadowColor: [0.36, 0.16, 0.22], shadowAlpha: 0.5, grade: { lift: [0.008, 0.002, 0.0], gain: [1.0, 1.0, 1.0], sat: 1.03 },
      bg: { wb: [0.96, 1.03, 1.08], lo: [1, 1, 1.12], hi: [0.9, 0.96, 1.4], sat: 0.96 }, cel: { own: 0.65, ink: 0.5 },
      backdrop: [0.3, 0.16, 0.08], weather: 'sand', music: 'dunehold', ambience: 'desert',
    },
    waves: [
      w(12, g('dustcap', 8, 1.2)),
      w(12, g('dustcap', 8, 1.0), g('scarabling', 10, 0.45, 5)),
      w(14, g('scarabling', 18, 0.35), g('dustcap', 8, 0.9, 6)),
      w(14, g('urnback', 2, 4.0), g('dustcap', 10, 0.9, 3), g('kitehawk', 5, 1.0, 9)),
      w(18, g('dustcap', 12, 0.8), g('colossus', 1, 0, 6, 0, 0.35), g('scarabling', 12, 0.4, 10)),
      w(14, g('kitehawk', 10, 0.8), g('dustcap', 12, 0.8, 2), g('urnback', 2, 3.5, 6)),
      w(14, g('scarabling', 24, 0.3), g('urnback', 3, 3.5, 4)),
      w(16, g('urnback', 4, 3.0), g('dustcap', 14, 0.7, 3), g('kitehawk', 8, 0.8, 10)),
      w(16, g('dustcap', 16, 0.6), g('scarabling', 20, 0.3, 4), g('kitehawk', 8, 0.7, 10)),
      w(18, g('dustcap', 14, 0.7), g('urnback', 3, 3.0, 3), g('colossus', 1, 0, 8, 0, 0.55), g('kitehawk', 10, 0.7, 12)),
      w(16, g('scarabling', 30, 0.26), g('urnback', 4, 2.8, 5), g('dustcap', 10, 0.8, 9)),
      w(16, g('urnback', 6, 2.6), g('kitehawk', 14, 0.55, 5), g('dustcap', 14, 0.7, 10)),
      w(18, g('dustcap', 20, 0.5), g('urnback', 5, 2.6, 3), g('scarabling', 24, 0.28, 8), g('kitehawk', 10, 0.6, 14)),
      w(18, g('kitehawk', 18, 0.5), g('urnback', 6, 2.4, 3), g('scarabling', 24, 0.28, 9), g('dustcap', 14, 0.6, 12)),
      w(0, g('dustcap', 18, 0.55), g('scarabling', 24, 0.28, 3), g('urnback', 6, 2.4, 6), g('kitehawk', 14, 0.55, 12), g('colossus', 1, 0, 18, 0, 0.85), g('urnback', 3, 2.6, 24)),
    ],
  },
  // ------------------------------------------------------------------------------------------------ 7
  {
    id: 'kilnrock', index: 6, name: 'Kilnrock Foundry', tagline: 'The old furnaces still breathe under the road. Stand clear of the grates.',
    startGold: 400, hp: 0.43, ramp: 1.0, layoutHp: { wide: 0.92, tall: 0.93 }, latePay: 0.6, power: 'vents',
    theme: {
      ambient: [0.78, 0.64, 0.68], warm: [1.0, 0.68, 0.38], lightGain: 0.9, shadowDir: [-0.7, 0.42], shadowLen: 0.95,
      shadowColor: [0.1, 0.03, 0.07], shadowAlpha: 0.6, grade: { lift: [0.01, 0.0, 0.0], gain: [1.0, 1.0, 1.0], sat: 1.04 },
      bg: { wb: [1, 1, 1], lo: [1, 1, 1], hi: [1, 1, 1], sat: 1 }, cel: { own: 0.7, ink: 0.4 },
      backdrop: [0.14, 0.05, 0.08], weather: 'embers', music: 'kilnrock', ambience: 'forge',
    },
    waves: [
      w(12, g('sootling', 8, 1.2, 0, 0), g('sootling', 4, 1.4, 4, 1)),
      w(12, g('sootling', 10, 1.0, 0, 0), g('slagskink', 8, 0.5, 4, 1)),
      w(14, g('slagskink', 12, 0.4, 0, 0), g('sootling', 8, 0.9, 3, 1), g('slagback', 1, 0, 6, 0)),
      w(14, g('slagback', 2, 4.0, 0, 0), g('sootling', 10, 0.9, 2, 1), g('smokewing', 5, 1.0, 8, 0)),
      w(18, g('sootling', 12, 0.8, 0, 0), g('furnaceking', 1, 0, 5, 0, 0.35), g('slagskink', 12, 0.4, 9, 1)),
      w(14, g('smokewing', 10, 0.8, 0, 1), g('sootling', 12, 0.8, 0, 0), g('slagback', 2, 3.5, 4, 1)),
      w(14, g('slagskink', 16, 0.35, 0, 0), g('slagskink', 12, 0.35, 2, 1), g('slagback', 3, 3.5, 5, 0)),
      w(16, g('slagback', 4, 3.0, 0, 0), g('sootling', 14, 0.7, 2, 1), g('smokewing', 8, 0.8, 9, 0)),
      w(16, g('sootling', 16, 0.6, 0, 0), g('slagback', 3, 3.0, 2, 1), g('slagskink', 16, 0.35, 8, 1), g('smokewing', 6, 0.8, 12, 1)),
      w(18, g('sootling', 14, 0.7, 0, 1), g('smokewing', 10, 0.7, 2, 0), g('furnaceking', 1, 0, 7, 0, 0.55), g('slagback', 3, 3.0, 10, 1)),
      w(16, g('slagskink', 22, 0.3, 0, 0), g('smokewing', 12, 0.6, 3, 1), g('slagback', 4, 2.8, 5, 0), g('sootling', 10, 0.8, 9, 1)),
      w(16, g('slagback', 5, 2.6, 0, 0), g('slagback', 4, 2.8, 3, 1), g('sootling', 16, 0.6, 6, 0), g('smokewing', 10, 0.6, 12, 0)),
      w(18, g('sootling', 20, 0.5, 0, 0), g('slagskink', 20, 0.3, 3, 1), g('slagback', 5, 2.6, 6, 1), g('smokewing', 14, 0.55, 14, 0)),
      w(18, g('smokewing', 18, 0.5, 0, 0), g('slagback', 6, 2.4, 3, 0), g('slagskink', 20, 0.3, 8, 1), g('sootling', 14, 0.6, 12, 1)),
      w(0, g('sootling', 18, 0.55, 0, 0), g('slagskink', 20, 0.3, 2, 1), g('slagback', 6, 2.4, 6, 0), g('smokewing', 14, 0.55, 14, 1), g('furnaceking', 1, 0, 20, 0, 0.85), g('slagback', 3, 2.6, 24, 1)),
    ],
  },
  // ------------------------------------------------------------------------------------------------ 8
  {
    id: 'starfall', index: 7, name: 'Starfall Observatory', tagline: 'Three stairs up from the dark. One lens, one flame, one last night.',
    startGold: 440, hp: 0.39, ramp: 1.0, layoutHp: { wide: 1.08, tall: 0.85 }, latePay: 0.8, power: 'lens',
    theme: {
      ambient: [0.64, 0.72, 0.94], warm: [1.0, 0.8, 0.55], lightGain: 0.95, shadowDir: [-0.7, 0.42], shadowLen: 1.0,
      shadowColor: [0.05, 0.06, 0.2], shadowAlpha: 0.6, grade: { lift: [0.0, 0.004, 0.012], gain: [1.0, 1.0, 1.0], sat: 1.05 },
      bg: { wb: [1, 1, 1], lo: [1, 1, 1], hi: [1, 1, 1], sat: 1 }, cel: { own: 0.6, ink: 0.5 },
      backdrop: [0.07, 0.08, 0.2], weather: 'stars', music: 'starfall', ambience: 'summit',
    },
    waves: [
      w(12, g('shadeling', 6, 1.2, 0, 0), g('shadeling', 6, 1.2, 2, 2)),
      w(12, g('shadeling', 8, 1.0, 0, 1), g('duskhound', 8, 0.5, 4, 0)),
      w(14, g('duskhound', 8, 0.45, 0, 2), g('shadeling', 8, 0.9, 2, 0), g('shadeling', 8, 0.9, 3, 1)),
      w(14, g('nightplate', 2, 4.0, 0, 1), g('shadeling', 8, 0.9, 2, 0), g('umbrawing', 5, 1.0, 8, 2)),
      w(18, g('shadeling', 8, 0.9, 0, 0), g('shadeling', 8, 0.9, 0, 2), g('greatgloom', 1, 0, 5, 1, 0.22), g('duskhound', 10, 0.45, 10, 0)),
      w(14, g('umbrawing', 6, 0.8, 0, 0), g('umbrawing', 6, 0.8, 1, 2), g('shadeling', 12, 0.8, 0, 1), g('nightplate', 2, 3.5, 5, 2)),
      w(14, g('duskhound', 10, 0.4, 0, 0), g('duskhound', 10, 0.4, 1, 1), g('duskhound', 10, 0.4, 2, 2), g('nightplate', 2, 4.0, 6, 1)),
      w(16, g('nightplate', 2, 3.5, 0, 0), g('nightplate', 2, 3.5, 1, 2), g('shadeling', 14, 0.7, 2, 1), g('umbrawing', 8, 0.8, 9, 1)),
      w(16, g('shadeling', 12, 0.7, 0, 0), g('shadeling', 12, 0.7, 0, 1), g('shadeling', 12, 0.7, 0, 2), g('duskhound', 14, 0.4, 8, 1)),
      w(18, g('shadeling', 12, 0.7, 0, 0), g('umbrawing', 10, 0.7, 2, 1), g('greatgloom', 1, 0, 7, 2, 0.36), g('nightplate', 3, 3.2, 10, 0)),
      w(16, g('duskhound', 16, 0.35, 0, 0), g('umbrawing', 12, 0.6, 3, 2), g('nightplate', 4, 3.0, 5, 1), g('shadeling', 10, 0.8, 9, 2)),
      w(16, g('nightplate', 3, 2.8, 0, 0), g('nightplate', 3, 2.8, 1, 1), g('nightplate', 3, 2.8, 2, 2), g('shadeling', 16, 0.6, 6, 1)),
      w(18, g('shadeling', 14, 0.55, 0, 0), g('shadeling', 14, 0.55, 1, 2), g('duskhound', 18, 0.35, 3, 1), g('umbrawing', 14, 0.55, 12, 0)),
      w(18, g('umbrawing', 10, 0.5, 0, 0), g('umbrawing', 10, 0.5, 1, 2), g('nightplate', 6, 2.4, 3, 1), g('duskhound', 18, 0.32, 9, 0)),
      w(20, g('shadeling', 16, 0.5, 0, 0), g('shadeling', 16, 0.5, 0, 1), g('shadeling', 16, 0.5, 0, 2), g('nightplate', 3, 2.6, 6, 0), g('nightplate', 3, 2.6, 7, 2), g('umbrawing', 12, 0.55, 14, 1)),
      w(0, g('shadeling', 14, 0.6, 0, 0), g('duskhound', 16, 0.35, 2, 2), g('nightplate', 4, 2.6, 6, 0), g('nightplate', 4, 2.6, 7, 2), g('umbrawing', 14, 0.55, 14, 0), g('greatgloom', 1, 0, 18, 1, 1.0), g('duskhound', 14, 0.35, 26, 1)),
    ],
  },
];

export const LEVEL_BY_ID: Record<LevelId, LevelDef> = Object.fromEntries(LEVELS.map((l) => [l.id, l])) as Record<LevelId, LevelDef>;

export function layoutFor(id: LevelId, variant: Variant): LayoutData {
  return (layouts as unknown as Record<LevelId, Record<Variant, LayoutData>>)[id][variant];
}

/** Every kind of foe a level can put on the road: what its waves send, and what those split into or call up. */
export function rosterOf(level: LevelDef): EnemyKind[] {
  const out = new Set<EnemyKind>();
  const add = (k: EnemyKind): void => {
    if (out.has(k)) return;
    out.add(k);
    const d = ENEMIES[k];
    if (d.splitInto) add(d.splitInto.kind);
    if (d.summon) add(d.summon.kind);
  };
  for (const wv of level.waves) for (const gr of wv.groups) add(gr.kind);
  return [...out];
}
