// Screenshots for posting on X: in-game moments rendered at 2560x1440 (the game's own frame-buffer limit, so every
// pixel is drawn, none scaled up), three candidate moments per picture to choose from.
//
//   node tools/film/stills.mjs <url> <outdir> [still,still,...]
//
// Writes <outdir>/<still>/<frame>.png. tools/film/pick.py turns the chosen ones into numbered JPEGs.
import { open } from './rig.mjs';
import { SHOTS, L, hudState, hud, untrack } from './shots.mjs';
import fs from 'node:fs';
import path from 'node:path';

const [url, out, only] = process.argv.slice(2);
const want = only ? new Set(only.split(',')) : null;

/** A whole level from above in the middle of a wave, the way a player sees it at the start of a fight. */
async function overview(f, level, wave, gold) {
  await f.level(level);
  const pads = await f.eval(() => window.__dir.padsByCover());
  const kinds = ['archer', 'storm', 'bombard', 'guard', 'archer', 'storm', 'bombard', 'guard', 'archer'];
  const list = pads.slice(0, 9).map((p, i) => [p, kinds[i]]);
  await f.towers(list, Object.fromEntries(list.map(([p], i) => [p, i < 4 ? 2 : 1])));
  await f.eval((w) => window.__dir.wave(w), wave);
  await f.run(60 * 8);
  await hudState(f, { gold, lives: 18, wave: null });
  await f.eval(() => window.__dir.fit());
  await hud(f, true);
  return { frames: 100 };
}

/** One of the menus, once its fade and entrance have played. */
async function menu(f, which) {
  await f.eval((w) => { window.__dir.hud(true); void window.ll.toMenu(w); }, which);
  for (let i = 0; i < 400; i++) {
    await f.run(1);
    if (await f.eval((w) => !window.ll.busy && window.ll.screens.current === w, which)) break;
    await f.page.waitForTimeout(15);
  }
  await f.page.mouse.move(5, 5);
  await f.run(60);
  return { frames: 40 };
}

const SCENES = {
  ...SHOTS,
  emberfall_wide: (f) => overview(f, L.emberfall, 6, 285),
  saltwind_wide: (f) => overview(f, L.saltwind, 7, 330),
  select: (f) => menu(f, 'select'),
  title: (f) => menu(f, 'title'),
};

// [still, scene, frames to keep]
const STILLS = [
  ['ember_rain', 'ember_open', [0, 2, 4]],
  ['starfall_build', 'starfall_wide', [55, 75, 150]],
  ['barleymow', 'barleymow', [20, 60, 110]],
  ['greatgloom', 'greatgloom', [44, 60, 120]],
  ['bale', 'bale', [40, 56, 72]],
  ['muckmaw', 'muckmaw', [10, 45, 80]],
  ['hexer', 'moss_close', [15, 45, 80]],
  ['icewall', 'icewall', [40, 80, 130]],
  ['yeti', 'yeti', [10, 45, 80]],
  ['ferry', 'ferry', [10, 45, 80]],
  ['dowse', 'dowse', [10, 45, 80]],
  ['dune_rain', 'dune_ember', [4, 24, 44]],
  ['colossus', 'colossus', [10, 45, 80]],
  ['vents', 'vents', [36, 50, 66]],
  ['furnaceking', 'furnaceking', [20, 60, 100]],
  ['snuffers', 'ember_close', [20, 50, 80]],
  ['emberfall_wide', 'emberfall_wide', [10, 50, 90]],
  ['saltwind_wide', 'saltwind_wide', [10, 50, 90]],
  ['select', 'select', [0, 20, 39]],
  ['title', 'title', [0, 20, 39]],
];

fs.mkdirSync(out, { recursive: true });
const film = await open({ url, scale: 4 / 3 });
const t0 = Date.now();
for (const [name, scene, keep] of STILLS) {
  if (want && !want.has(name)) continue;
  const s = Date.now();
  const shot = await SCENES[scene](film);
  const dir = path.join(out, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const last = Math.max(...keep);
  for (let i = 0; i <= last && i < shot.frames; i++) {
    if (shot.each) await shot.each(i);
    await film.run(1);
    if (keep.includes(i)) await film.still(path.join(dir, `${String(i).padStart(4, '0')}.png`));
  }
  await untrack(film);
  console.log(name, ((Date.now() - s) / 1000).toFixed(1) + 's');
}
console.log('done in', ((Date.now() - t0) / 1000).toFixed(1) + 's', film.logs.slice(0, 8));
await film.close();
