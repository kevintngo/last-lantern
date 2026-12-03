// The 30-second trailer, filmed from the real game. Each shot (shots.mjs) is a short scene staged on one level and
// saved as numbered frames plus a list of the sounds the game made; tools/film/cut.py puts them together on the music.
//
//   node tools/film/trailer.mjs <url> <outdir> [shot,shot,...] [--peek]
//
// --peek saves only four frames of each shot as PNGs, for checking framing quickly.
import { open } from './rig.mjs';
import { SHOTS, untrack } from './shots.mjs';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const peek = args.includes('--peek');
const [url, out, only] = args.filter((a) => !a.startsWith('--'));
const want = only ? new Set(only.split(',')) : null;

// ------------------------------------------------------------------------------------------------ filming
fs.mkdirSync(out, { recursive: true });
const names = Object.keys(SHOTS).filter((n) => !want || want.has(n));
const film = await open({ url });
const t0 = Date.now();
for (const name of names) {
  const s = Date.now();
  const shot = await SHOTS[name](film);
  const dir = path.join(out, name);
  fs.rmSync(dir, { recursive: true, force: true });
  if (peek) {
    fs.mkdirSync(dir, { recursive: true });
    const marks = [0, Math.floor(shot.frames / 3), Math.floor((shot.frames * 2) / 3), shot.frames - 1];
    for (let i = 0; i < shot.frames; i++) {
      if (shot.each) await shot.each(i);
      await film.run(1);
      if (marks.includes(i)) await film.still(path.join(dir, `peek_${String(i).padStart(4, '0')}.png`));
    }
  } else {
    await film.shoot(dir, shot.frames, shot.each, 96);
  }
  await untrack(film);
  console.log(name, shot.frames, 'frames', ((Date.now() - s) / 1000).toFixed(1) + 's', JSON.stringify(await film.eval(() => window.__dir.state())));
}
console.log('done in', ((Date.now() - t0) / 1000).toFixed(1) + 's', film.logs.slice(0, 8));
await film.close();
