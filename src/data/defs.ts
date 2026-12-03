import type { EnemyDef, EnemyKind, LevelId, PowerDef, PowerKind, SoldierKind, SpellDef, SpellKind, TowerDef, TowerKind } from './types';

export const START_LIVES = 20;
export const SELL_REFUND = 0.6;
export const TOWER_ORDER: TowerKind[] = ['archer', 'guard', 'storm', 'bombard'];

export const TOWERS: Record<TowerKind, TowerDef> = {
  archer: {
    kind: 'archer',
    name: 'Archer Roost',
    blurb: 'Kindle Archers loose flaming arrows, fast and far. They can reach anything that flies.',
    damage: 'physical',
    hitsAir: true,
    levels: [
      { cost: 70, range: 5.4, cd: 0.8, dmg: [4, 7], note: 'Two archers, quick single shots' },
      { cost: 110, range: 5.9, cd: 0.62, dmg: [8, 13], note: 'Roofed roost: faster, harder shots' },
      { cost: 170, range: 6.5, cd: 0.46, dmg: [14, 22], note: 'Stone keep: the longest reach on the field' },
    ],
  },
  guard: {
    kind: 'guard',
    name: 'Guard Post',
    blurb: 'Wickguards march out and hold the road, stopping foes in their tracks. Set their post anywhere in reach.',
    damage: 'physical',
    hitsAir: false,
    levels: [
      { cost: 70, range: 4.6, cd: 1.0, dmg: [2, 4], soldiers: 3, soldierHp: 50, soldierArmor: 0, respawn: 10, note: 'Three footmen block the road' },
      { cost: 110, range: 4.9, cd: 1.0, dmg: [4, 8], soldiers: 3, soldierHp: 95, soldierArmor: 0.25, respawn: 9, note: 'Stone hall: sturdier, armoured guards' },
      { cost: 170, range: 5.2, cd: 0.9, dmg: [8, 14], soldiers: 3, soldierHp: 160, soldierArmor: 0.45, respawn: 8, note: 'Gatehouse: veteran guards who hit hard' },
    ],
  },
  storm: {
    kind: 'storm',
    name: 'Storm Spire',
    blurb: 'A cold crystal throws chain lightning that leaps from foe to foe, cuts through armour and slows them.',
    damage: 'magic',
    hitsAir: true,
    levels: [
      { cost: 100, range: 4.8, cd: 1.6, dmg: [12, 20], chains: 2, chainRange: 2.4, slow: 0.25, slowTime: 1.2, note: 'Lightning jumps to 2 more foes' },
      { cost: 160, range: 5.2, cd: 1.5, dmg: [26, 40], chains: 3, chainRange: 2.6, slow: 0.3, slowTime: 1.4, note: 'Copper coils: jumps to 3, hits harder' },
      { cost: 240, range: 5.6, cd: 1.4, dmg: [48, 72], chains: 4, chainRange: 2.8, slow: 0.35, slowTime: 1.6, note: 'Great crystal: jumps to 4, strong slow' },
    ],
  },
  bombard: {
    kind: 'bombard',
    name: 'Bombard',
    blurb: 'A bronze cannon lobs slow shells that burst among crowds. It cannot hit anything in the air.',
    damage: 'physical',
    hitsAir: false,
    levels: [
      { cost: 125, range: 5.6, cd: 3.0, dmg: [14, 24], splash: 1.7, note: 'Slow shells with a wide blast' },
      { cost: 200, range: 6.0, cd: 2.8, dmg: [30, 50], splash: 1.95, note: 'Iron-banded: bigger gun, bigger blast' },
      { cost: 300, range: 6.5, cd: 2.6, dmg: [60, 96], splash: 2.25, note: 'Great bombard: shakes the whole road' },
    ],
  },

  // ---------------------------------------------------------------- each level's own tower, one per game
  beehive: {
    kind: 'beehive',
    name: 'Beehive',
    home: 'marigold',
    blurb: 'A cloud of angry bees chases one foe and stings everything packed around it, then moves on to the next. Armour shrugs most stings off.',
    damage: 'physical',
    hitsAir: true,
    levels: [
      { cost: 130, range: 4.8, cd: 2.6, dmg: [3, 4], splash: 1.1, dur: 3, note: 'One swarm at a time, stinging a whole pack' },
      { cost: 170, range: 5.2, cd: 2.4, dmg: [5, 7], splash: 1.25, dur: 3.4, note: 'Thatched rack: bigger swarms, sharper stings' },
      { cost: 250, range: 5.6, cd: 2.2, dmg: [9, 12], splash: 1.4, dur: 3.8, note: 'Honey-house: swarms that hang on for longer' },
    ],
  },
  heron: {
    kind: 'heron',
    name: 'Heron Roost',
    home: 'mosswater',
    blurb: 'A great heron flies out and spears one foe, healers first. A hopper caught in mid-leap takes the full force. Slow, but every strike counts.',
    damage: 'physical',
    hitsAir: true,
    levels: [
      { cost: 140, range: 6, cd: 2.6, dmg: [55, 70], note: 'One heron, one deadly strike at a time' },
      { cost: 180, range: 6.6, cd: 2.3, dmg: [100, 130], note: 'Stilt house: harder strikes, further out' },
      { cost: 260, range: 7.2, cd: 2, dmg: [170, 220], note: 'Pagoda: the heron strikes like lightning' },
    ],
  },
  hearth: {
    kind: 'hearth',
    name: 'Hearth',
    home: 'frostspire',
    kindWord: 'Softens armour',
    blurb: 'Heat rolls off the fire, softening the armour of everything that walks past and singeing it too. Built near your Ice Wall, it thaws that as well.',
    damage: 'magic',
    hitsAir: false,
    levels: [
      { cost: 120, range: 4, cd: 0.5, dmg: [4, 6], melt: 0.45, note: 'Softens armour on the road around it' },
      { cost: 170, range: 4.4, cd: 0.5, dmg: [8, 11], melt: 0.6, note: 'Brick oven: hotter, wider, melts deeper' },
      { cost: 240, range: 4.8, cd: 0.5, dmg: [14, 18], melt: 0.75, note: 'Forge: melts plate right off' },
    ],
  },
  harpoon: {
    kind: 'harpoon',
    name: 'Harpoon Gun',
    home: 'saltwind',
    blurb: 'Fires a heavy harpoon straight through a whole line of foes, cracking shells as it goes, and drags flyers down to your guards. Slow to reload.',
    damage: 'physical',
    hitsAir: true,
    levels: [
      { cost: 140, range: 6.4, cd: 3.6, dmg: [45, 60], pierce: 0.5, ground: 3, note: 'Pierces a whole line; pulls flyers down' },
      { cost: 190, range: 7, cd: 3.3, dmg: [80, 105], pierce: 0.5, ground: 3.5, note: 'Bastion: heavier harpoons, longer reach' },
      { cost: 270, range: 7.6, cd: 3, dmg: [140, 180], pierce: 0.5, ground: 4, note: 'Harpoon cannon: through anything' },
    ],
  },
  mirror: {
    kind: 'mirror',
    name: 'Sun Mirror',
    home: 'dunehold',
    blurb: 'Bends a thin ray of sunlight onto one foe. It burns through any armour and grows hotter the longer it holds on. Swarms keep it busy.',
    damage: 'true',
    hitsAir: true,
    levels: [
      { cost: 140, range: 5.2, cd: 0.1, dmg: [15, 15], ramp: 3, note: 'A ray that grows hotter on one foe' },
      { cost: 190, range: 5.7, cd: 0.1, dmg: [28, 28], ramp: 3.2, note: 'Obelisk: a fiercer ray' },
      { cost: 270, range: 6.2, cd: 0.1, dmg: [48, 48], ramp: 3.5, note: 'Sun temple: hot enough to crack stone' },
    ],
  },
  quench: {
    kind: 'quench',
    name: 'Quench Tower',
    home: 'kilnrock',
    blurb: 'Sprays cold water that slows foes and cracks their armour; slag cools brittle and cracks twice as deep. It cannot reach anything in the air.',
    damage: 'physical',
    hitsAir: false,
    levels: [
      { cost: 120, range: 5, cd: 1.4, dmg: [10, 14], splash: 1.25, slow: 0.3, slowTime: 2, melt: 0.4, dur: 4, note: 'Soaks a crowd: slows it and cracks armour' },
      { cost: 170, range: 5.4, cd: 1.3, dmg: [18, 26], splash: 1.4, slow: 0.35, slowTime: 2.2, melt: 0.5, dur: 4.5, note: 'Iron-hooped tank: a wider spray' },
      { cost: 240, range: 5.8, cd: 1.2, dmg: [30, 42], splash: 1.55, slow: 0.4, slowTime: 2.4, melt: 0.6, dur: 5, note: 'Water tower: a drenching that lasts' },
    ],
  },
  orrery: {
    kind: 'orrery',
    name: 'Orrery',
    home: 'starfall',
    kindWord: 'Marks foes',
    blurb: 'Reads the stars and marks the foes nearest the lantern. Marked foes take more damage from everything and cannot mend. It does no damage itself.',
    damage: 'true',
    hitsAir: true,
    levels: [
      { cost: 130, range: 5.6, cd: 1, dmg: [0, 0], targets: 3, mark: 0.4, dur: 6, note: 'Marks 3 foes: they take 40% more' },
      { cost: 170, range: 6.2, cd: 0.85, dmg: [0, 0], targets: 4, mark: 0.5, dur: 7, note: 'Pavilion: marks 4, and deeper' },
      { cost: 230, range: 6.8, cd: 0.7, dmg: [0, 0], targets: 5, mark: 0.6, dur: 8, note: 'Stargazer tower: marks 5 at once' },
    ],
  },
};

/** The tower a level has of its own, if any. */
export function uniqueTower(level: LevelId): TowerKind | null {
  for (const d of Object.values(TOWERS)) if (d.home === level) return d.kind;
  return null;
}

const foe = (d: Omit<EnemyDef, 'sprite' | 'lives' | 'mres' | 'armor'> & Partial<Pick<EnemyDef, 'sprite' | 'lives' | 'mres' | 'armor'>>): EnemyDef => ({
  sprite: d.kind, lives: 1, mres: 0, armor: 0, ...d,
});

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  // ---------------------------------------------------------------- 1. Emberfall Pass: the Gloom's rank and file
  snuffer: foe({
    kind: 'snuffer', name: 'Snuffer', height: 1.3,
    blurb: 'The rank and file of the Gloom. Wears the tool of his trade as a hat.',
    hp: 34, speed: 1.25, bounty: 5, radius: 0.36,
    melee: { dmg: [3, 5], cd: 1.0 }, traits: ['Plain and plentiful'],
  }),
  wickrat: foe({
    kind: 'wickrat', name: 'Wickrat', height: 0.85, voice: 'squeak',
    blurb: 'Gnaws lamp wicks for fun. Arrives in a hurry and never alone.',
    hp: 15, speed: 2.5, bounty: 3, radius: 0.32,
    melee: { dmg: [1, 3], cd: 0.8 }, traits: ['Very fast', 'Comes in swarms'],
  }),
  ironlid: foe({
    kind: 'ironlid', name: 'Ironlid', height: 2.3,
    blurb: 'Raided a kitchen and came out armoured. Arrows ring off the pot lids.',
    hp: 190, speed: 0.8, armor: 0.65, bounty: 16, lives: 2, radius: 0.62,
    melee: { dmg: [10, 16], cd: 1.4 }, traits: ['Heavy armour', 'Weak to lightning', 'Hits hard'],
  }),
  gloombat: foe({
    kind: 'gloombat', name: 'Gloombat', height: 1.0, voice: 'bat',
    blurb: 'Carries one bucket of water, straight at the flame. Flies over your guards.',
    hp: 26, speed: 1.95, bounty: 6, radius: 0.36, flying: true,
    melee: { dmg: [0, 0], cd: 9 }, traits: ['Flies', 'Cannot be blocked', 'Bombards cannot hit it'],
  }),
  boss: foe({
    kind: 'boss', name: 'The Grand Snuffer', height: 4.3,
    blurb: 'He put out the other lanterns himself. The ground shakes when he walks.',
    hp: 2100, speed: 0.55, armor: 0.35, mres: 0.25, bounty: 150, lives: 10, radius: 1.1, boss: true,
    melee: { dmg: [28, 40], cd: 1.6 }, traits: ['Enormous', 'Costs 10 lives if he gets through'],
  }),

  // ---------------------------------------------------------------- 2. Marigold Vale: the Blight
  strawjack: foe({
    kind: 'strawjack', name: 'Strawjack', fallback: 'snuffer', height: 1.45,
    blurb: 'A scarecrow that got tired of standing still. Stuffed with straw and bad ideas.',
    hp: 38, speed: 1.2, bounty: 5, radius: 0.36,
    melee: { dmg: [3, 5], cd: 1.0 }, traits: ['Plain and plentiful'],
  }),
  thistlekin: foe({
    kind: 'thistlekin', name: 'Thistlekin', fallback: 'wickrat', height: 0.8, voice: 'squeak',
    blurb: 'A burr with legs. Sticks to everything, especially your guards.',
    hp: 14, speed: 2.7, bounty: 3, radius: 0.3,
    melee: { dmg: [2, 4], cd: 0.7 }, traits: ['Very fast', 'Comes in swarms'],
  }),
  gourdbrute: foe({
    kind: 'gourdbrute', name: 'Gourdbrute', fallback: 'ironlid', height: 2.25,
    blurb: 'Grew inside a prize pumpkin and kept it on. Gets cross when it cracks.',
    hp: 210, speed: 0.75, armor: 0.65, bounty: 17, lives: 2, radius: 0.62,
    enrage: { at: 0.45, speed: 1.6 },
    melee: { dmg: [10, 16], cd: 1.4 }, traits: ['Pumpkin armour', 'Charges when badly hurt', 'Weak to lightning'],
  }),
  rookwing: foe({
    kind: 'rookwing', name: 'Rookwing', fallback: 'gloombat', height: 1.0, voice: 'bat',
    blurb: 'Stole a watering can and knows just where to pour it.',
    hp: 30, speed: 1.9, bounty: 6, radius: 0.36, flying: true,
    melee: { dmg: [0, 0], cd: 9 }, traits: ['Flies', 'Cannot be blocked', 'Bombards cannot hit it'],
  }),
  barleymow: foe({
    kind: 'barleymow', name: 'Baron Barleymow', fallback: 'boss', height: 4.3,
    blurb: 'The whole haystack got up and walked. Scarecrows drop out of him as he goes.',
    hp: 2300, speed: 0.55, armor: 0.2, mres: 0.2, bounty: 160, lives: 10, radius: 1.1, boss: true,
    summon: { kind: 'strawjack', count: 2, cd: 9 },
    melee: { dmg: [28, 40], cd: 1.6 }, traits: ['Enormous', 'Sheds Strawjacks as he walks', 'Costs 10 lives if he gets through'],
  }),

  // ---------------------------------------------------------------- 3. Mosswater Mire: the mire folk
  dampling: foe({
    kind: 'dampling', name: 'Dampling', height: 1.05, voice: 'splash',
    blurb: 'A sulking puddle that douses fires. Burst it and two smaller sulks come out.',
    hp: 85, speed: 0.85, armor: 0.3, bounty: 8, radius: 0.46,
    melee: { dmg: [4, 7], cd: 1.2 }, splitInto: { kind: 'droplet', count: 2 }, traits: ['Slow and tough', 'Splits in two', 'Shrugs off arrows'],
  }),
  droplet: foe({
    kind: 'droplet', name: 'Droplet', sprite: 'dampling', height: 0.62, voice: 'splash',
    blurb: 'Half a Dampling, twice as cross.',
    hp: 24, speed: 1.55, bounty: 2, radius: 0.28,
    melee: { dmg: [2, 3], cd: 1.0 }, traits: ['Small and quick'],
  }),
  hexer: foe({
    kind: 'hexer', name: 'Hexer', height: 2.15,
    blurb: 'Mutters over a snuffed candle and her friends feel much better.',
    hp: 110, speed: 1.0, mres: 0.6, bounty: 14, lives: 2, radius: 0.46,
    melee: { dmg: [4, 6], cd: 1.5 }, heal: { amount: 16, radius: 3.2, cd: 4 }, traits: ['Heals nearby foes', 'Resists lightning'],
  }),
  bogtoad: foe({
    kind: 'bogtoad', name: 'Bogtoad', fallback: 'wickrat', height: 0.9, voice: 'splash',
    blurb: 'Sits very still, then is suddenly somewhere else.',
    hp: 30, speed: 2.1, bounty: 4, radius: 0.34, hop: true,
    melee: { dmg: [2, 4], cd: 0.9 }, traits: ['Moves in great leaps', 'Comes in knots'],
  }),
  glimmermoth: foe({
    kind: 'glimmermoth', name: 'Glimmermoth', fallback: 'gloombat', height: 1.05, voice: 'bat',
    blurb: 'Cannot leave a flame alone. Brings a wet leaf to smother it.',
    hp: 34, speed: 1.8, mres: 0.5, bounty: 7, radius: 0.36, flying: true,
    melee: { dmg: [0, 0], cd: 9 }, traits: ['Flies', 'Resists lightning', 'Bombards cannot hit it'],
  }),
  muckmaw: foe({
    kind: 'muckmaw', name: 'Old Muckmaw', fallback: 'boss', height: 4.0, voice: 'splash',
    blurb: 'King of the mire and most of the mire himself. What is left of him gets up and keeps coming.',
    hp: 2500, speed: 0.5, armor: 0.25, mres: 0.3, bounty: 170, lives: 10, radius: 1.15, boss: true,
    regen: 0.012, splitInto: { kind: 'dampling', count: 3 },
    melee: { dmg: [30, 42], cd: 1.7 }, traits: ['Enormous', 'Heals when left alone', 'Bursts into Damplings'],
  }),

  // ---------------------------------------------------------------- 4. Frostspire Summit: the rime host
  frostling: foe({
    kind: 'frostling', name: 'Frostling', fallback: 'snuffer', height: 1.3,
    blurb: 'An imp carved out of a cold snap. Likes its lanterns dark and its toes numb.',
    hp: 40, speed: 1.25, bounty: 5, radius: 0.36, slowRes: 0.5,
    melee: { dmg: [3, 6], cd: 1.0 }, traits: ['Plain and plentiful', 'Hard to slow'],
  }),
  rimestoat: foe({
    kind: 'rimestoat', name: 'Rimestoat', fallback: 'wickrat', height: 0.8, voice: 'squeak',
    blurb: 'White on white on white. You see the tail tip, then it is past you.',
    hp: 18, speed: 2.7, bounty: 3, radius: 0.32, slowRes: 0.5,
    melee: { dmg: [2, 4], cd: 0.8 }, traits: ['Very fast', 'Hard to slow'],
  }),
  icehelm: foe({
    kind: 'icehelm', name: 'Icehelm', fallback: 'ironlid', height: 2.3,
    blurb: 'Wears the pond he fell into. The fish came too.',
    hp: 230, speed: 0.8, armor: 0.7, bounty: 18, lives: 2, radius: 0.62, slowRes: 1,
    melee: { dmg: [11, 17], cd: 1.4 }, traits: ['Ice armour', 'Cannot be slowed', 'Weak to lightning'],
  }),
  hailwing: foe({
    kind: 'hailwing', name: 'Hailwing', fallback: 'gloombat', height: 1.05, voice: 'bat',
    blurb: 'An owl with one snowball and a very clear plan for it.',
    hp: 36, speed: 1.9, bounty: 7, radius: 0.36, flying: true, slowRes: 0.5,
    melee: { dmg: [0, 0], cd: 9 }, traits: ['Flies', 'Cannot be blocked', 'Hard to slow'],
  }),
  yeti: foe({
    kind: 'yeti', name: 'The Hoarfrost Yeti', fallback: 'boss', height: 4.3,
    blurb: 'The mountain sent him down to see about the light. He brought a tree.',
    hp: 2700, speed: 0.55, armor: 0.3, mres: 0.3, bounty: 180, lives: 10, radius: 1.1, boss: true, slowRes: 1, regen: 0.01,
    melee: { dmg: [30, 44], cd: 1.6 }, traits: ['Enormous', 'Cannot be slowed', 'Heals when left alone'],
  }),

  // ---------------------------------------------------------------- 5. Saltwind Quay: the bilge crew
  bilgegob: foe({
    kind: 'bilgegob', name: 'Bilgegob', fallback: 'snuffer', height: 1.3,
    blurb: 'Ship\'s goblin, second class. Issued one bucket and no further instructions.',
    hp: 44, speed: 1.3, bounty: 5, radius: 0.36,
    melee: { dmg: [4, 6], cd: 1.0 }, traits: ['Plain and plentiful'],
  }),
  scuttler: foe({
    kind: 'scuttler', name: 'Scuttler', fallback: 'wickrat', height: 0.8, voice: 'squeak',
    blurb: 'Sideways, in a hurry, with the big claw first.',
    hp: 24, speed: 2.4, armor: 0.35, bounty: 4, radius: 0.34,
    melee: { dmg: [3, 5], cd: 0.8 }, traits: ['Fast', 'Hard shell: arrows glance off'],
  }),
  shellback: foe({
    kind: 'shellback', name: 'Shellback', fallback: 'ironlid', height: 2.25,
    blurb: 'A hundred years old and has not hurried once. Nothing you throw makes him start.',
    hp: 270, speed: 0.7, armor: 0.8, bounty: 19, lives: 2, radius: 0.64,
    melee: { dmg: [12, 18], cd: 1.5 }, traits: ['The heaviest armour there is', 'Very slow', 'Weak to lightning'],
  }),
  gullsnatch: foe({
    kind: 'gullsnatch', name: 'Gullsnatch', fallback: 'gloombat', height: 1.05, voice: 'bat',
    blurb: 'Steals chips, hats and the occasional flame.',
    hp: 38, speed: 2.25, bounty: 7, radius: 0.36, flying: true,
    melee: { dmg: [0, 0], cd: 9 }, traits: ['Flies fast', 'Cannot be blocked', 'Bombards cannot hit it'],
  }),
  dowse: foe({
    kind: 'dowse', name: 'Captain Dowse', fallback: 'boss', height: 4.3,
    blurb: 'Sailed in to put the light out for good. His crew jump ship wherever he walks.',
    hp: 3000, speed: 0.55, armor: 0.4, mres: 0.2, bounty: 190, lives: 10, radius: 1.1, boss: true,
    summon: { kind: 'bilgegob', count: 3, cd: 10 },
    melee: { dmg: [32, 46], cd: 1.6 }, traits: ['Enormous', 'Calls his crew ashore', 'Costs 10 lives if he gets through'],
  }),

  // ---------------------------------------------------------------- 6. Dunehold: the dust raiders
  dustcap: foe({
    kind: 'dustcap', name: 'Dustcap', fallback: 'snuffer', height: 1.3,
    blurb: 'Found a pot, called it a helmet, joined a raid.',
    hp: 48, speed: 1.3, bounty: 5, radius: 0.36,
    melee: { dmg: [4, 7], cd: 1.0 }, traits: ['Plain and plentiful'],
  }),
  scarabling: foe({
    kind: 'scarabling', name: 'Scarabling', fallback: 'wickrat', height: 0.78, voice: 'squeak',
    blurb: 'Rolls the sun across the sky, it says. Would prefer the sky dark.',
    hp: 20, speed: 2.6, armor: 0.3, bounty: 3, radius: 0.32,
    melee: { dmg: [2, 4], cd: 0.8 }, traits: ['Very fast', 'Huge swarms', 'Arrows glance off'],
  }),
  urnback: foe({
    kind: 'urnback', name: 'Urnback', fallback: 'ironlid', height: 2.25,
    blurb: 'The urn is the fierce part. Do not ask what is inside.',
    hp: 290, speed: 0.75, armor: 0.75, bounty: 19, lives: 2, radius: 0.64,
    enrage: { at: 0.35, speed: 1.7 },
    melee: { dmg: [12, 18], cd: 1.4 }, traits: ['Fired-clay armour', 'Bolts when nearly beaten', 'Weak to lightning'],
  }),
  kitehawk: foe({
    kind: 'kitehawk', name: 'Kitehawk', fallback: 'gloombat', height: 1.1, voice: 'bat',
    blurb: 'Circles anything that looks tired, such as a small flame.',
    hp: 48, speed: 1.8, armor: 0.2, bounty: 7, radius: 0.38, flying: true,
    melee: { dmg: [0, 0], cd: 9 }, traits: ['Flies', 'Tough for a flyer', 'Bombards cannot hit it'],
  }),
  colossus: foe({
    kind: 'colossus', name: 'The Dune Colossus', fallback: 'boss', height: 4.4,
    blurb: 'Stood guard here for a thousand years. Has changed sides.',
    hp: 3500, speed: 0.46, armor: 0.6, mres: 0.1, bounty: 200, lives: 10, radius: 1.15, boss: true,
    melee: { dmg: [36, 50], cd: 1.8 }, traits: ['Enormous', 'Solid stone: arrows barely mark it', 'Lightning finds the cracks'],
  }),

  // ---------------------------------------------------------------- 7. Kilnrock Foundry: the soot gang
  sootling: foe({
    kind: 'sootling', name: 'Sootling', fallback: 'snuffer', height: 1.3,
    blurb: 'Swept out of the old chimneys and none too pleased about it.',
    hp: 54, speed: 1.3, mres: 0.2, bounty: 5, radius: 0.36,
    melee: { dmg: [4, 7], cd: 1.0 }, traits: ['Plain and plentiful'],
  }),
  slagskink: foe({
    kind: 'slagskink', hot: true, name: 'Slagskink', fallback: 'wickrat', height: 0.75, voice: 'squeak',
    blurb: 'Lives in the warm cracks. Comes out all at once.',
    hp: 24, speed: 2.8, bounty: 3, radius: 0.32,
    melee: { dmg: [3, 5], cd: 0.7 }, traits: ['The fastest thing on the road', 'Comes in swarms'],
  }),
  slagback: foe({
    kind: 'slagback', hot: true, name: 'Slagback', fallback: 'ironlid', height: 2.3,
    blurb: 'Foundry foreman. Wears the furnace door so nobody forgets it.',
    hp: 320, speed: 0.75, armor: 0.75, mres: 0.25, bounty: 20, lives: 2, radius: 0.64,
    enrage: { at: 0.4, speed: 1.5 },
    melee: { dmg: [13, 20], cd: 1.4 }, traits: ['Iron armour', 'Sees red when hurt', 'Hits very hard'],
  }),
  smokewing: foe({
    kind: 'smokewing', name: 'Smokewing', fallback: 'gloombat', height: 1.05, voice: 'bat',
    blurb: 'A bad mood with wings and a pair of bellows.',
    hp: 50, speed: 1.9, armor: 0.5, bounty: 8, radius: 0.36, flying: true,
    melee: { dmg: [0, 0], cd: 9 }, traits: ['Flies', 'Arrows pass half through it', 'Lightning does not'],
  }),
  furnaceking: foe({
    kind: 'furnaceking', hot: true, name: 'The Furnace King', fallback: 'boss', height: 4.3,
    blurb: 'The last furnace in Kilnrock, still stoked and walking. He wants the only other fire put out.',
    hp: 4000, speed: 0.5, armor: 0.5, mres: 0.3, bounty: 210, lives: 10, radius: 1.15, boss: true,
    summon: { kind: 'sootling', count: 3, cd: 9 }, enrage: { at: 0.3, speed: 1.4 },
    melee: { dmg: [38, 52], cd: 1.7 }, traits: ['Enormous', 'Coughs up Sootlings', 'Runs hot when nearly out'],
  }),

  // ---------------------------------------------------------------- 8. Starfall Observatory: the Gloom itself
  shadeling: foe({
    kind: 'shadeling', name: 'Shadeling', fallback: 'snuffer', height: 1.3,
    blurb: 'A scrap of the dark with a snuffer on a stick. There are always more.',
    hp: 60, speed: 1.35, mres: 0.3, bounty: 5, radius: 0.36,
    melee: { dmg: [5, 8], cd: 1.0 }, traits: ['Plain and plentiful', 'Lightning dims on it'],
  }),
  duskhound: foe({
    kind: 'duskhound', name: 'Duskhound', fallback: 'wickrat', height: 1.0, voice: 'squeak',
    blurb: 'Runs ahead of the night to see what is still lit.',
    hp: 30, speed: 2.9, bounty: 4, radius: 0.36,
    melee: { dmg: [3, 6], cd: 0.7 }, traits: ['Very fast', 'Hunts in packs'],
  }),
  nightplate: foe({
    kind: 'nightplate', name: 'Nightplate', fallback: 'ironlid', height: 2.4,
    blurb: 'A suit of armour full of nothing at all. The nothing is very determined.',
    hp: 360, speed: 0.8, armor: 0.7, mres: 0.5, bounty: 22, lives: 2, radius: 0.64,
    melee: { dmg: [14, 22], cd: 1.4 }, traits: ['Heavy armour', 'Resists lightning too', 'Needs everything you have'],
  }),
  umbrawing: foe({
    kind: 'umbrawing', name: 'Umbrawing', fallback: 'gloombat', height: 1.15, voice: 'bat',
    blurb: 'An owl cut out of the sky. Carries the cone that ends the story.',
    hp: 58, speed: 2.0, mres: 0.4, bounty: 8, radius: 0.38, flying: true,
    melee: { dmg: [0, 0], cd: 9 }, traits: ['Flies', 'Resists lightning', 'Bombards cannot hit it'],
  }),
  greatgloom: foe({
    kind: 'greatgloom', name: 'The Great Gloom', fallback: 'boss', height: 4.6,
    blurb: 'Every lantern that ever went out, standing up at once. If he reaches the flame, that is the end.',
    hp: 5200, speed: 0.5, armor: 0.4, mres: 0.4, bounty: 300, lives: 20, radius: 1.2, boss: true,
    summon: { kind: 'shadeling', count: 4, cd: 8 }, regen: 0.006,
    melee: { dmg: [44, 60], cd: 1.7 }, traits: ['The dark itself', 'Shadelings pour out of his cloak', 'Ends the game if he gets through'],
  }),
};

export const POWERS: Record<PowerKind, PowerDef> = {
  watchfires: {
    kind: 'watchfires', name: 'Watchfires', icon: 'p_watchfires', cooldown: 30, aim: false,
    blurb: 'Light a roadside brazier. Foes in its light are slowed and take a third more damage.',
    how: 'Tap a brazier to light it',
  },
  bale: {
    kind: 'bale', name: 'Harvest Bale', icon: 'p_bale', cooldown: 36, aim: false,
    blurb: 'Tip a great hay bale out of the granary. It rolls back up the road, flattening and scattering what it meets.',
    how: 'Rolls from the gate up the busiest road',
  },
  fork: {
    kind: 'fork', name: 'Fork Lamp', icon: 'p_fork', cooldown: 5, aim: false,
    blurb: 'Swing the lamp on the signpost. Foes take the arm of the boardwalk it lights.',
    how: 'Tap the signpost to send foes the other way',
  },
  icewall: {
    kind: 'icewall', name: 'Ice Wall', icon: 'p_icewall', cooldown: 40, aim: false,
    blurb: 'Freeze a wall across the short road. Everything on foot stops to hack at it until it breaks.',
    how: 'Blocks the short road for a while',
  },
  ferry: {
    kind: 'ferry', name: 'Harbour Ferry', icon: 'p_ferry', cooldown: 3, aim: false,
    blurb: 'A raft with a build pad on it. Send it along the basin and whatever stands on it goes too.',
    how: 'Tap a buoy to send the raft there',
  },
  sun: {
    kind: 'sun', name: 'Noon Blessing', icon: 'p_sun', cooldown: 34, aim: true,
    blurb: 'Call the desert sun down on a spot. Every tower in its light works twice as fast for a while.',
    how: 'Choose the towers to bless',
  },
  vents: {
    kind: 'vents', name: 'Great Bellows', icon: 'p_vents', cooldown: 36, aim: false,
    blurb: 'The furnace grates in the road blow by themselves in turn. Work the bellows and all three blow at once.',
    how: 'All three grates erupt together',
  },
  lens: {
    kind: 'lens', name: 'The Great Lens', icon: 'p_lens', cooldown: 38, aim: true,
    blurb: 'Turn the observatory lens on the road. Its beam burns and slows what it touches, and follows where you point.',
    how: 'Point where the beam should burn',
  },
};

/** The numbers behind each level's own mechanism. */
export const MECH = {
  watchfires: { radius: 3.0, lit: 16, rest: 22, slow: 0.25, vuln: 1.33 },
  bale: { speed: 7.5, reach: 20, dmg: 70, knock: 2.4, radius: 1.15 },
  icewall: { hp: 300, life: 18, stop: 0.55 },
  ferry: { speed: 2.8 },
  sun: { radius: 3.4, time: 10, haste: 2 },
  vents: { radius: 1.3, every: 7, warn: 1.6, burn: 2.2, dps: 55 },
  lens: { radius: 1.6, time: 7, dps: 34, slow: 0.3, steer: 6 },
} as const;

export interface SoldierDef {
  kind: SoldierKind;
  name: string;
  sprite: string;
  height: number;
  radius: number;
  speed: number;
}

export const SOLDIERS: Record<SoldierKind, SoldierDef> = {
  wickguard: { kind: 'wickguard', name: 'Wickguard', sprite: 'wickguard', height: 1.65, radius: 0.42, speed: 3.6 },
  lamplighter: { kind: 'lamplighter', name: 'Lamplighter', sprite: 'lamplighter', height: 1.85, radius: 0.4, speed: 3.8 },
};

export const SPELLS: Record<SpellKind, SpellDef> = {
  ember: { kind: 'ember', name: 'Ember Rain', blurb: 'Call down a shower of embers from the lantern on any spot.', cooldown: 55 },
  watch: { kind: 'watch', name: 'Call the Watch', blurb: 'Two Lamplighters rush to hold a stretch of road for a while.', cooldown: 14 },
};

export const EMBER = { count: 7, radius: 2.3, splash: 1.5, dmg: [34, 52] as [number, number], over: 1.3, fall: 0.55 };
export const WATCH = { count: 2, life: 22, hp: 60, dmg: [3, 6] as [number, number], cd: 1.0, reach: 2.2 };

export const DIFFICULTY_HP = { story: 0.75, normal: 1, veteran: 1.3 } as const;
