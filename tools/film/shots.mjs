// The staged scenes the trailer and the screenshots are filmed from. Each scene sets up one moment on one level
// (towers built, foes on the road, the camera placed) and returns { frames, each? }: how long it runs and what the
// player does on which frame.

export const L = { emberfall: 0, marigold: 1, mosswater: 2, frostspire: 3, saltwind: 4, dunehold: 5, kilnrock: 6, starfall: 7 };

// ------------------------------------------------------------------------------------------------ staging helpers
/** Towers on the pads nearest a spot: kinds[i] at levels[i] (0..2), built and finished before the scene starts. */
export async function fort(f, x, y, kinds, levels, maxDist = 9, clear = null) {
  const find = (m, c) => f.eval(({ x, y, n, m, c }) => window.__dir.padsNear(x, y, n, m, c), { x, y, n: kinds.length, m, c });
  let pads = await find(maxDist, clear);
  // too few pads clear of the subject: look further out, then accept towers closer in front
  if (pads.length < Math.min(3, kinds.length) && clear) pads = await find(maxDist + 4, clear);
  if (pads.length < Math.min(3, kinds.length) && clear) pads = await find(maxDist + 4, { ...clear, span: clear.span * 0.55 });
  const list = pads.map((p, i) => [p, kinds[i]]);
  await f.towers(list, Object.fromEntries(list.map(([p], i) => [p, levels[i] ?? 1])));
  return pads;
}

/** What the HUD shows: a believable purse, lives and wave for a player partway through the level. */
export async function hudState(f, { gold = 260, lives = 20, wave = 4, kills = null } = {}) {
  await f.eval(({ gold, lives, wave, kills }) => {
    const w = window.__dir.w();
    w.gold = gold;
    w.lives = lives;
    if (wave !== null) w.waveIndex = wave;
    w.kills = kills ?? Math.max(w.kills, Math.round(Math.max(0, w.waveIndex) * 17 + 9));
  }, { gold, lives, wave, kills });
}

export const along = (f, p, frac) => f.eval(({ p, frac }) => window.__dir.along(p, frac), { p, frac });
export const at = (f, p, d) => f.eval(({ p, d }) => { const w = window.__dir.w(); const len = w.paths[Math.min(p, w.paths.length - 1)].length; return window.__dir.along(p, Math.max(0, Math.min(len, d)) / len); }, { p, d });
export const spot = (f, p, o = {}) => f.eval(({ p, o }) => window.__dir.spot(p, o), { p, o });
export const crowd = (f, kinds, p, d0, d1, hpMul = 1) => f.eval(({ kinds, p, d0, d1, hpMul }) => window.__dir.crowd(kinds, p, d0, d1, hpMul), { kinds, p, d0, d1, hpMul });
export const cam = (f, x, y, rel, lift = 0) => f.eval(({ x, y, rel, lift }) => window.__dir.cam(x, y, rel, true, lift), { x, y, rel, lift });
export const hud = (f, on) => f.eval((on) => window.__dir.hud(on), on);
export const track = (f, id, rel, lift, lead = 0) => f.eval(({ id, rel, lift, lead }) => { window.__dir.track(id, rel, lift, lead); window.__dir.before(); const g = window.ll.game; Object.assign(g.r.cam, g.want); }, { id, rel, lift, lead });
export const untrack = (f) => f.eval(() => { window.__dir.follow = null; });
export const rally = (f, x, y) => f.eval(({ x, y }) => window.__dir.rallyAt(x, y), { x, y });
export const power = (f) => f.eval(() => { const m = window.__dir.w().mech; m.cooldown = 0; window.ll.game.usePower(); });
export const knot = (f, x, y, within = 5) => f.eval(({ x, y, within }) => window.__dir.knot(2.2, [x, y], within), { x, y, within });

/** Arm Ember Rain the way a player does (Q), glide the marker onto the target for `glide` frames, then tap. */
export async function emberAt(f, x, y, glide = 0, from = null) {
  await f.eval(() => { const w = window.__dir.w(); w.cooldown.ember = 0; window.ll.game.armSpell('ember'); });
  if (glide > 0 && from) {
    for (let i = 1; i <= glide; i++) {
      const t = i / glide;
      const e = t * t * (3 - 2 * t);
      await f.eval(({ x, y }) => window.__dir.hoverAt(x, y), { x: from[0] + (x - from[0]) * e, y: from[1] + (y - from[1]) * e });
      await f.run(1);
    }
  }
  await f.eval(({ x, y }) => { window.__dir.hoverAt(x, y); window.__dir.tapAt(x, y); }, { x, y });
}

/** Three ways to open; the one that makes the best first frame is used. */
async function emberOpen(f, v) {
  await f.level(L.emberfall);
  const s = v === 'b' ? await along(f, 0, 0.64) : await spot(f, 0, { facing: v === 'c' ? 'toward' : 'any', from: 0.3, to: 0.7 });
  const clear = v === 'a' ? null : { x: s.x, y: s.y, span: 3.2 };
  await fort(f, s.x, s.y, ['archer', 'bombard', 'storm', 'guard', 'archer', 'storm', 'bombard'], [2, 2, 1, 2, 1, 2, 0], 11, clear);
  await hudState(f, { gold: 315, lives: 20, wave: 5 });
  if (v === 'c') await crowd(f, ['boss'], 0, s.d - 3.2, s.d - 3.2, 1.2);
  await crowd(f, ['snuffer', 'snuffer', 'wickrat', 'snuffer', 'ironlid', 'snuffer', 'wickrat', 'snuffer', 'snuffer', 'snuffer', 'ironlid', 'snuffer', 'wickrat', 'snuffer', 'snuffer', 'snuffer'], 0, s.d - 10, s.d + 0.5, 1.8);
  await crowd(f, ['gloombat', 'gloombat', 'gloombat'], 0, s.d - 6, s.d - 1, 1.4);
  const g = await at(f, 0, s.d + 2.5);
  await rally(f, g.x, g.y);
  await f.run(60);
  await hud(f, true);
  if (v === 'a') await cam(f, s.x + 0.6, s.y, 1.6, 0.6);
  if (v === 'b') await cam(f, s.x + 2.2, s.y, 1.45, 0.4);
  if (v === 'c') await cam(f, s.x, s.y, 1.75, 1.3);
  const k = await knot(f, s.x, s.y, 5);
  await emberAt(f, k.x, k.y, 14, [k.x + 5, k.y + 3]);
  await f.run(27);
  return { frames: 190 };
}

/**
 * A boss on a good stretch of road under fire. `meet` (metres from where the boss will be when filming starts)
 * sends the guards out to fight it there; leave it null for a boss that keeps walking. Returns its id.
 */
export async function bossScene(f, { level, boss, path = 0, towers, levels, escort = [], meet = null, pre = 120, from = 0.2, to = 0.75 }) {
  await f.level(level);
  const s = await spot(f, path, { facing: 'toward', back: 3.5, from, to });
  const start = s.d - 2.5;
  const film = await at(f, path, start + 1.1);
  await fort(f, film.x, film.y, towers, levels, 10, { x: film.x, y: film.y, span: 2.8 });
  await hudState(f, { wave: 8 });
  const [id] = await crowd(f, [boss], path, start, start, 1);
  if (escort.length) await crowd(f, escort, path, start - 3.5, start - 0.9);
  if (meet !== null) {
    const g = await at(f, path, start + 1.1 + meet);
    await rally(f, g.x, g.y);
  }
  await f.run(pre);
  return id;
}

// ------------------------------------------------------------------------------------------------ the shots
// Each returns { frames, each? } once the scene is set; `each(i)` runs before frame i is drawn.
export const SHOTS = {
  /** Opening: Emberfall at dusk, a horde on the road, the player's Ember Rain already falling. */
  ember_open: (f) => emberOpen(f, 'c'),

  /** Close on a band of snuffers and an Ironlid marching into arrows and shells. */
  async ember_close(f) {
    await f.level(L.emberfall);
    const s = await spot(f, 0, { facing: 'toward', from: 0.25, to: 0.75 });
    const c = await at(f, 0, s.d - 1.5);
    await fort(f, c.x, c.y, ['archer', 'bombard', 'archer', 'storm', 'archer'], [2, 1, 2, 1, 1], 10, { x: c.x, y: c.y, span: 3.2 });
    await hudState(f, { wave: 6 });
    const ids = await crowd(f, ['snuffer', 'snuffer', 'ironlid', 'snuffer', 'wickrat', 'snuffer', 'snuffer', 'wickrat'], 0, s.d - 5, s.d - 1.6, 2.2);
    await f.run(36);
    await hud(f, false);
    await track(f, ids[2], 2.6, 1.05, 0.6);
    return { frames: 110 };
  },

  /** Baron Barleymow stomps into the guards. */
  async barleymow(f) {
    const id = await bossScene(f, { level: L.marigold, boss: 'barleymow', towers: ['guard', 'guard', 'archer', 'storm', 'bombard', 'archer'], levels: [2, 2, 2, 1, 2, 1], escort: ['strawjack', 'thistlekin', 'strawjack'], meet: 0.6 });
    await hud(f, false);
    await track(f, id, 2.3, 2.0, 0.4);
    return { frames: 150 };
  },

  /** The Harvest Bale rolls back up the road through the strawjacks. */
  async bale(f) {
    await f.level(L.marigold);
    const p = 0;
    const len = (await along(f, p, 1)).len;
    const gate = await f.eval(() => window.__dir.w().layout.gate);
    const start = len - gate - 0.4;
    const mid = await at(f, p, start - 8.5);
    await fort(f, mid.x, mid.y, ['archer', 'storm', 'bombard', 'archer'], [2, 1, 2, 1], 10);
    await hudState(f, { gold: 180, lives: 18, wave: 7 });
    await crowd(f, ['strawjack', 'thistlekin', 'strawjack', 'strawjack', 'gourdbrute', 'thistlekin', 'strawjack', 'strawjack', 'thistlekin', 'strawjack', 'gourdbrute', 'strawjack', 'thistlekin'], p, start - 15, start - 5, 1.6);
    await f.run(30);
    await hud(f, true);
    await cam(f, mid.x, mid.y, 1.8, 0.5);
    return { frames: 200, async each(i) { if (i === 8) await power(f); } };
  },

  /** Old Muckmaw wading on through the storm towers' lightning. */
  async muckmaw(f) {
    const id = await bossScene(f, { level: L.mosswater, boss: 'muckmaw', towers: ['storm', 'storm', 'storm', 'archer', 'bombard'], levels: [2, 2, 1, 1, 1], escort: ['dampling', 'droplet', 'dampling'] });
    await hud(f, false);
    await track(f, id, 2.3, 1.9, 0.4);
    return { frames: 110 };
  },

  /** A Hexer and its damplings wading into the fire. */
  async moss_close(f) {
    await f.level(L.mosswater);
    const s = await spot(f, 0, { facing: 'toward', from: 0.3, to: 0.75 });
    const c = await at(f, 0, s.d - 1);
    await fort(f, c.x, c.y, ['storm', 'bombard', 'archer', 'storm'], [2, 2, 2, 1], 10, { x: c.x, y: c.y, span: 3 });
    await hudState(f, { wave: 6 });
    const ids = await crowd(f, ['dampling', 'droplet', 'hexer', 'dampling', 'bogtoad', 'dampling', 'droplet'], 0, s.d - 5, s.d - 0.5, 1.5);
    await f.run(50);
    await hud(f, false);
    await track(f, ids[2], 2.2, 1.1, 0.4);
    return { frames: 110 };
  },

  /** The Ice Wall rises and the frostlings pile against it under fire. */
  async icewall(f) {
    await f.level(L.frostspire);
    const s = await f.eval(() => { const m = window.__dir.w().mech; return m.wallSpot ? { x: m.wallSpot.x, y: m.wallSpot.y, ds: m.wallSpot.ds } : null; });
    const p = Math.max(0, s.ds.findIndex((d) => d !== null));
    const d = s.ds[p];
    await fort(f, s.x, s.y, ['bombard', 'archer', 'storm', 'archer', 'bombard'], [2, 2, 1, 1, 1], 10);
    await hudState(f, { gold: 140, lives: 19, wave: 8 });
    await crowd(f, ['frostling', 'frostling', 'rimestoat', 'frostling', 'icehelm', 'frostling', 'rimestoat', 'frostling', 'frostling', 'frostling', 'icehelm', 'frostling'], p, d - 10, d - 2.4, 1.7);
    await f.run(16);
    const c = await at(f, p, d - 3);
    await hud(f, true);
    await cam(f, (s.x + c.x) / 2, (s.y + c.y) / 2, 1.85, 0.9);
    return { frames: 190, async each(i) { if (i === 4) await power(f); } };
  },

  /** The Hoarfrost Yeti in among the guards. */
  async yeti(f) {
    const id = await bossScene(f, { level: L.frostspire, boss: 'yeti', towers: ['guard', 'bombard', 'archer', 'guard', 'storm', 'archer'], levels: [2, 2, 2, 1, 1, 1], escort: ['frostling', 'rimestoat'], meet: 0.6 });
    await hud(f, false);
    await track(f, id, 2.3, 2.0, 0.4);
    return { frames: 110 };
  },

  /** The harbour ferry carries its tower across the basin, firing as it goes. */
  async ferry(f) {
    await f.level(L.saltwind);
    const r = await f.eval(() => { const m = window.__dir.w().mech; return m.raft ? { x: m.raft.x, y: m.raft.y, pad: m.raft.pad } : null; });
    await f.towers([[r.pad, 'bombard']], { [r.pad]: 2 });
    await fort(f, r.x, r.y, ['archer', 'storm', 'archer'], [2, 1, 1], 12);
    await hudState(f, { gold: 225, lives: 20, wave: 6 });
    const near = await f.eval(({ x, y }) => window.__dir.w().nearestRoad(x, y), { x: r.x, y: r.y });
    await crowd(f, ['bilgegob', 'scuttler', 'bilgegob', 'shellback', 'bilgegob', 'scuttler', 'bilgegob', 'bilgegob', 'shellback', 'scuttler'], near.path, near.d - 7, near.d + 2.5, 1.6);
    await f.run(40);
    await power(f);
    await f.run(12);
    await hud(f, true);
    await cam(f, r.x + 0.8, r.y, 1.9, 0.8);
    return { frames: 110 };
  },

  /** Captain Dowse marching up the quay under fire. */
  async dowse(f) {
    const id = await bossScene(f, { level: L.saltwind, boss: 'dowse', towers: ['archer', 'bombard', 'archer', 'storm', 'guard'], levels: [2, 2, 1, 1, 1], escort: ['bilgegob', 'scuttler', 'bilgegob'] });
    await hud(f, false);
    await track(f, id, 2.3, 2.0, 0.4);
    return { frames: 110 };
  },

  /** Dunehold: Ember Rain over the Colossus and its scarablings. */
  async dune_ember(f) {
    await f.level(L.dunehold);
    const s = await spot(f, 0, { from: 0.3, to: 0.75 });
    await fort(f, s.x, s.y, ['archer', 'bombard', 'storm', 'guard', 'archer', 'bombard'], [2, 2, 2, 2, 1, 1], 10);
    await hudState(f, { gold: 410, lives: 17, wave: 9 });
    await crowd(f, ['colossus'], 0, s.d - 1.5, s.d - 1.5);
    await crowd(f, ['scarabling', 'dustcap', 'scarabling', 'scarabling', 'dustcap', 'urnback', 'scarabling', 'dustcap', 'scarabling', 'dustcap'], 0, s.d - 7, s.d + 2, 1.6);
    await crowd(f, ['kitehawk', 'kitehawk'], 0, s.d - 4, s.d, 1.4);
    await f.run(50);
    await hud(f, true);
    await cam(f, s.x, s.y, 1.55, 1.0);
    const k = await knot(f, s.x, s.y, 5);
    await emberAt(f, k.x, k.y, 10, [k.x - 4, k.y + 2]);
    await f.run(12);
    return { frames: 150 };
  },

  /** The Dune Colossus coming on. */
  async colossus(f) {
    const id = await bossScene(f, { level: L.dunehold, boss: 'colossus', towers: ['bombard', 'archer', 'storm', 'archer', 'bombard'], levels: [2, 2, 2, 1, 1], escort: ['scarabling', 'dustcap'] });
    await hud(f, false);
    await track(f, id, 2.3, 2.0, 0.4);
    return { frames: 110 };
  },

  /** Kilnrock: the Great Bellows wake the vents under the sootlings. */
  async vents(f) {
    await f.level(L.kilnrock);
    const v = await f.eval(() => {
      const w = window.__dir.w();
      return w.mech.vents.map((v) => ({ x: v.x, y: v.y, road: w.nearestRoad(v.x, v.y) }));
    });
    const pick = v.slice().sort((a, b) => a.road.dist - b.road.dist)[0];
    const r = pick.road;
    await fort(f, pick.x, pick.y, ['bombard', 'archer', 'storm'], [1, 2, 1], 10, { x: pick.x, y: pick.y, span: 3.5 });
    await hudState(f, { gold: 190, lives: 18, wave: 7 });
    await crowd(f, ['sootling', 'slagskink', 'sootling', 'sootling', 'slagback', 'sootling', 'slagskink', 'sootling', 'sootling'], r.path, r.d - 4.5, r.d + 1.5, 1.4);
    await f.run(24);
    await hud(f, true);
    await cam(f, pick.x, pick.y, 1.85, 0.9);
    return { frames: 120, async each(i) { if (i === 2) await power(f); } };
  },

  /** The Furnace King meets the guards. */
  async furnaceking(f) {
    const id = await bossScene(f, { level: L.kilnrock, boss: 'furnaceking', towers: ['guard', 'storm', 'archer', 'bombard', 'guard', 'storm'], levels: [2, 2, 2, 1, 1, 1], escort: ['sootling', 'slagskink'], meet: 0.8 });
    await hud(f, false);
    await track(f, id, 2.3, 2.0, 0.4);
    return { frames: 130 };
  },

  /** Starfall from above: three roads, and the player putting up one more tower. */
  async starfall_wide(f) {
    await f.level(L.starfall);
    const pads = await f.eval(() => window.__dir.padsByCover());
    // keep the pad nearest the middle of the map free for the build the player makes on camera
    const free = await f.eval((pads) => {
      const w = window.__dir.w();
      const cx = w.layout.size[0] / w.ppu / 2, cy = w.layout.size[1] / (w.ppu * w.k) / 2;
      return pads.slice(0, 12).sort((a, b) => Math.hypot(w.pads[a].x - cx, w.pads[a].y - cy) - Math.hypot(w.pads[b].x - cx, w.pads[b].y - cy))[0];
    }, pads);
    const kinds = ['storm', 'archer', 'bombard', 'guard', 'archer', 'storm', 'bombard', 'guard', 'archer'];
    const list = pads.filter((p) => p !== free).slice(0, 9).map((p, i) => [p, kinds[i]]);
    await f.towers(list, Object.fromEntries(list.map(([p], i) => [p, i < 4 ? 2 : 1])));
    await hudState(f, { gold: 385, lives: 16, wave: 11 });
    await f.eval(() => { window.__dir.wave(11); });
    await f.run(60 * 7);
    await hudState(f, { gold: 385, lives: 16, wave: null, kills: 212 });
    await f.eval(() => window.__dir.fit());
    await hud(f, true);
    return {
      frames: 230,
      async each(i) {
        if (i === 30) await f.eval((p) => window.ll.game.selectPad(p), free);
        if (i === 62) await f.eval(() => { const g = window.ll.game; g.preview = 'storm'; g.sel.ghost = 'storm'; window.ll.hud.onSelection(); });
        if (i === 88) await f.eval(() => { const g = window.ll.game; g.world.gold = 385; g.build('storm'); });
      },
    };
  },

  /** The Great Gloom under a rain of embers. */
  async greatgloom(f) {
    const id = await bossScene(f, { level: L.starfall, boss: 'greatgloom', towers: ['storm', 'bombard', 'archer', 'storm', 'archer', 'guard'], levels: [2, 2, 2, 1, 1, 1], escort: ['shadeling', 'duskhound', 'shadeling'] });
    await hud(f, false);
    await track(f, id, 2.2, 2.1, 0.5);
    return {
      frames: 170,
      async each(i) {
        if (i === 6) {
          const n = await f.eval((id) => window.__dir.enemy(id), id);
          if (n) await emberAt(f, n.x + n.tx * 0.6, n.y + n.ty * 0.6);
        }
      },
    };
  },

  /** The title screen, as the music ends. */
  async title(f) {
    await f.eval(() => { window.__dir.hud(true); void window.ll.toMenu('title'); });
    for (let i = 0; i < 400; i++) {
      await f.run(1);
      if (await f.eval(() => !window.ll.busy && window.ll.screens.current === 'title')) break;
      await f.page.waitForTimeout(15);
    }
    await f.run(40);
    return { frames: 220 };
  },
};
