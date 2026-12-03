// Framing test: one boss on the road under fire, seen at a few zoom levels. node tools/film/look.mjs <url> <outdir> <level> <boss>
import { open } from './rig.mjs';
import fs from 'node:fs';

const [url, out, lvArg, boss] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const film = await open({ url });
await film.level(+lvArg);
const pads = await film.eval(() => window.__dir.padsByCover());
const kinds = ['guard', 'archer', 'storm', 'bombard', 'archer', 'guard', 'storm', 'archer'];
const list = pads.slice(0, 8).map((p, i) => [p, kinds[i]]);
await film.towers(list, Object.fromEntries(list.map(([p]) => [p, 2])));
const id = await film.eval((k) => {
  const w = window.__dir.w();
  w.waveIndex = 6;
  const path = w.paths[0];
  return window.__dir.spawn(k, 0, path.length * 0.3, 0, 3);
}, boss);
await film.run(60 * 4);
const fit = await film.eval(() => window.ll.game.fitZoom);
for (const z of [0.8, 1.0, 1.3]) {
  await film.eval(({ id, rel }) => { window.__dir.hud(false); window.__dir.track(id, rel, 2.0); }, { id, rel: z / fit });
  await film.run(3);
  await film.still(`${out}/${boss}_z${z}.png`);
}
console.log('fit', fit, await film.eval(() => window.__dir.state()), film.logs.slice(0, 5));
await film.close();
