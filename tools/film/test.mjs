// Rig check: a few seconds of Emberfall with towers, a wave and an Ember Rain. node tools/film/test.mjs <url> <outdir>
import { open } from './rig.mjs';

const [url, out] = process.argv.slice(2);
const t0 = Date.now();
const film = await open({ url });
console.log('open', Date.now() - t0, 'ms');
await film.level(0);
console.log('level', Date.now() - t0, 'ms', await film.eval(() => window.__dir.state()));
const pads = await film.eval(() => window.__dir.padsByCover());
const kinds = ['archer', 'guard', 'storm', 'bombard', 'archer', 'storm'];
const list = pads.slice(0, 6).map((p, i) => [p, kinds[i]]);
const want = Object.fromEntries(list.map(([p], i) => [p, i < 3 ? 2 : 1]));
await film.towers(list, want);
console.log('towers', Date.now() - t0, 'ms', await film.eval(() => window.__dir.state()));
await film.eval(() => { window.__dir.wave(5); window.ll.game.world.gold = 420; });
await film.run(60 * 9);
console.log('wave', Date.now() - t0, 'ms', await film.eval(() => window.__dir.state()));
// a player's Ember Rain on the thickest knot of foes
await film.eval(() => {
  const w = window.__dir.w();
  let best = null;
  for (const e of w.enemies) {
    let n = 0;
    for (const o of w.enemies) if (Math.hypot(o.x - e.x, o.y - e.y) < 2.2) n++;
    if (!best || n > best.n) best = { x: e.x, y: e.y, n };
  }
  w.cooldown.ember = 0;
  if (best) w.cast('ember', best.x, best.y);
});
const t1 = Date.now();
const heard = await film.shoot(out, 90);
console.log('shot 90 frames in', Date.now() - t1, 'ms; sounds', heard.length, heard.slice(0, 6));
console.log('logs', film.logs.slice(0, 10));
await film.close();
