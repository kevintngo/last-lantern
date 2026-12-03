// Frame-exact filming of the game in a headless browser. Shared by trailer.mjs and stills.mjs.
//
// The page runs on a stand-in clock: requestAnimationFrame, setTimeout, performance.now and every CSS and
// script animation only move when we say, one sixtieth of a second at a time. So each captured picture is
// exactly one game frame later than the one before, however long the browser takes to draw and save it.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Chrome for Testing, whose GPU path draws WebGL 2 headless. Set CHROME to the executable of another build.
const CFT = process.env.CHROME || os.homedir() + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
export const FRAME = 1000 / 60;

// ------------------------------------------------------------------------------------------------ the page's clock
const CLOCK = `(() => {
  let now = 0;
  const dateBase = Date.now();
  const timers = new Map();
  let seq = 1;
  const rafs = new Map();
  const starts = new WeakMap();
  performance.now = () => now;
  Date.now = () => dateBase + now;
  window.setTimeout = (fn, ms = 0, ...a) => { const id = seq++; timers.set(id, { due: now + Math.max(0, +ms || 0), fn, a, every: 0 }); return id; };
  window.setInterval = (fn, ms = 0, ...a) => { const id = seq++; const every = Math.max(1, +ms || 0); timers.set(id, { due: now + every, fn, a, every }); return id; };
  window.clearTimeout = window.clearInterval = (id) => { timers.delete(id); };
  window.requestAnimationFrame = (cb) => { const id = seq++; rafs.set(id, cb); return id; };
  window.cancelAnimationFrame = (id) => { rafs.delete(id); };
  const call = (f, a) => { try { f(...a); } catch (e) { console.error(String(e && e.stack || e)); } };
  window.__film = {
    get now() { return now; },
    before: null,
    advance(ms) {
      const end = now + ms;
      for (let guard = 0; guard < 10000; guard++) {
        let best = null, bestId = 0;
        for (const [id, t] of timers) if (t.due <= end && (!best || t.due < best.due)) { best = t; bestId = id; }
        if (!best) break;
        now = Math.max(now, best.due);
        if (best.every) best.due += best.every; else timers.delete(bestId);
        if (typeof best.fn === 'function') call(best.fn, best.a);
      }
      now = end;
      if (this.before) call(this.before, []);
      const cbs = [...rafs.values()];
      rafs.clear();
      for (const cb of cbs) call(cb, [now]);
      this.sync();
    },
    /** Every CSS transition, CSS animation and element.animate() runs on the stand-in clock too. */
    sync() {
      for (const a of document.getAnimations()) {
        let st = starts.get(a);
        if (st === undefined) { st = now; starts.set(a, st); try { a.pause(); } catch {} }
        const t = now - st;
        let end = Infinity;
        try { end = a.effect.getComputedTiming().endTime; } catch {}
        if (end !== Infinity && t >= end) { try { a.finish(); } catch {} }
        else { try { a.currentTime = t; } catch {} }
      }
    },
    run(frames) { for (let i = 0; i < frames; i++) this.advance(${FRAME}); },
  };
})();`;

// ------------------------------------------------------------------------------------------------ the director
// Helpers that run inside the page, on top of the game's own debug handle (window.ll).
const DIRECTOR = `(() => {
  const D = window.__dir = {
    sfx: [],
    follow: null,
    hold: null,
    g() { return window.ll.game; },
    w() { return window.ll.game.world; },
    /** Record every sound the game asks for instead of playing it; the trailer's audio is mixed from this list. */
    quiet() {
      const a = window.ll.audio;
      if (!a.__film) {
        a.sfx = (name, pan = 0, gain = 1) => { D.sfx.push({ t: window.__film.now, name, pan, gain, sx: null }); };
        a.music = () => {};
        a.ambience = () => {};
        a.__film = true;
      }
      window.ll.hud.onFoe = () => {};
      // sounds from the field keep where they happened, so the mix can tell what was on screen at the time
      const g = window.ll.game;
      if (g && !g.cb.__film) {
        g.cb.sfx = (name, mapX, gain = 1) => {
          const sx = mapX === undefined ? null : g.r.toScreen(mapX, 0).x / g.r.vw;
          D.sfx.push({ t: window.__film.now, name, pan: sx === null ? 0 : sx * 2 - 1, gain, sx });
        };
        g.cb.__film = true;
      }
    },
    /** A point frac of the way along road p (0 is the gate the foes come out of). */
    along(p, frac) {
      const w = D.w();
      const path = w.paths[Math.min(p, w.paths.length - 1)];
      const d = path.length * frac;
      const q = path.at(d, { x: 0, y: 0, tx: 0, ty: 0 });
      return { x: q.x, y: q.y, tx: q.tx, ty: q.ty, d, len: path.length };
    },
    /** A band of foes walking road p between d0 and d1 metres, spread across the road. Returns their ids. */
    crowd(kinds, p, d0, d1, hpMul = 1) {
      const lanes = [0, -0.7, 0.65, -0.3, 0.85, -0.9, 0.3, -0.5, 0.55];
      return kinds.map((k, i) => D.spawn(k, p, d0 + (kinds.length > 1 ? (d1 - d0) * i / (kinds.length - 1) : 0), lanes[i % lanes.length], hpMul));
    },
    /** Pads nearest a ground point, nearest first. clear = {x, y, span} keeps towers from standing in front of
     *  (below, on screen) that point, where they would hide whoever the camera is watching. */
    padsNear(x, y, n = 6, maxDist = 99, clear = null) {
      const w = D.w();
      const hides = (p) => clear && p.y > clear.y - 0.3 && p.y - clear.y < 7 && Math.abs(p.x - clear.x) < clear.span;
      return w.pads.map((p, i) => ({ i, d: Math.hypot(p.x - x, p.y - y), raft: !!p.raft, used: !!p.tower, hides: hides(p) }))
        .filter((p) => !p.raft && !p.used && !p.hides && p.d <= maxDist).sort((a, b) => a.d - b.d).slice(0, n).map((p) => p.i);
    },
    /**
     * The best stretch of road p for a scene, as metres along it: plenty of pads close by, away from the map's
     * edges, and (facing 'toward') a stretch the foes walk across or down the screen rather than away up it.
     */
    spot(p, opts = {}) {
      const { from = 0.15, to = 0.85, reach = 6.5, facing = 'any', edge = [0.12, 0.88, 0.28, 0.8], back = 2 } = opts;
      const w = D.w();
      const path = w.paths[Math.min(p, w.paths.length - 1)];
      const W = w.layout.size[0] / w.ppu;
      const H = w.layout.size[1] / (w.ppu * w.k);
      const q = { x: 0, y: 0, tx: 0, ty: 0 };
      let best = null;
      for (let d = path.length * from; d <= path.length * to; d += 0.5) {
        path.at(d, q);
        const x = q.x, y = q.y;
        let score = 0;
        for (const pad of w.pads) {
          if (pad.raft) continue;
          const dist = Math.hypot(pad.x - x, pad.y - y);
          if (dist < reach) score += 1 - dist / reach;
        }
        const vx = x / W, vy = y / H;
        if (vx < edge[0] || vx > edge[1] || vy < edge[2] || vy > edge[3]) score -= 4;
        if (facing === 'toward') {
          // the way it walks over the stretch it covers while filmed
          for (const dd of [d - back, d]) {
            path.at(Math.max(0, dd), q);
            const sy = q.ty * w.k, sx = Math.abs(q.tx);
            if (sy < 0 && sx < -sy * 0.7) score -= 5;
          }
        }
        if (!best || score > best.score) { path.at(d, q); best = { d, x: q.x, y: q.y, score, len: path.length }; }
      }
      return best;
    },
    /** Send every guard tower's soldiers to stand on the road nearest (x, y), as a player would with the flag. */
    rallyAt(x, y) {
      const w = D.w();
      let n = 0;
      for (const t of w.towers) if (t.kind === 'guard' && w.setRally(t, x, y)) n++;
      return n;
    },
    hud(on) { document.getElementById('ui').style.visibility = on ? '' : 'hidden'; },
    /** Pads ranked by how much road they see within reach metres (the same rule the balance bot uses). */
    padsByCover(reach = 5.4, near = null) {
      const w = D.w();
      const score = w.pads.map((p, i) => {
        let c = 0;
        for (const path of w.paths) for (let d = 0; d < path.length; d += 0.5) {
          const q = path.at(d, { x: 0, y: 0, tx: 0, ty: 0 });
          if (Math.hypot(q.x - p.x, q.y - p.y) <= reach) c++;
        }
        const dn = near ? Math.hypot(p.x - near[0], p.y - near[1]) : 0;
        return { i, c: c - dn * 4, raft: !!p.raft };
      });
      return score.filter((s) => !s.raft).sort((a, b) => b.c - a.c).map((s) => s.i);
    },
    /** Put towers on pads the way a player would: tap the pad, pick the tower. */
    build(list) {
      const g = D.g(), w = g.world;
      w.gold = 100000;
      for (const [pad, kind] of list) { if (!w.pads[pad] || w.pads[pad].tower) continue; g.selectPad(pad); g.build(kind); }
      g.deselect();
    },
    /** Raise towers toward the wanted levels (0, 1 or 2); call again after they finish building. Returns how many still wait. */
    raise(want) {
      const g = D.g(), w = g.world;
      w.gold = 100000;
      let waiting = 0;
      for (const t of w.towers) {
        const lv = want[t.pad] ?? 0;
        if (t.level < lv) {
          waiting++;
          if (t.buildT <= 0) { g.sel.pad = -1; g.sel.tower = t; g.upgrade(); }
        } else if (t.buildT > 0) waiting++;
      }
      g.deselect();
      return waiting;
    },
    /** Jump to wave i (0-based): it starts now, as if the player had called it. */
    wave(i) {
      const g = D.g(), w = g.world;
      w.waveIndex = i - 1;
      w.nextIn = 0;
      g.callWave();
    },
    /** Put one foe on the road, d metres along path p. */
    spawn(kind, p, d, lane = 0, hpMul = 1) {
      const w = D.w();
      const e = w.spawnEnemy(kind, Math.min(p, w.paths.length - 1), d, lane, hpMul * w.swell(Math.max(0, w.waveIndex)));
      return e.id;
    },
    enemy(id) { return D.w().enemies.find((e) => e.id === id && e.alive) || null; },
    firstOf(kind) { return D.w().enemies.find((e) => e.alive && e.kind === kind) || null; },
    /** Camera on a ground point (metres), rel times the fitted zoom (the game lets a player zoom to 2.6). */
    cam(gx, gy, rel = 1, snap = true, lift = 0) {
      const g = D.g(), r = g.r, w = g.world;
      g.want.zoom = g.fitZoom * rel;
      g.want.x = gx * w.ppu;
      g.want.y = gy * w.ppu * w.k - lift * w.ppu;
      g.clampCam();
      if (snap) Object.assign(r.cam, g.want);
    },
    fit() { const g = D.g(); g.resize(true); },
    /** Keep the camera on a foe as it walks; lead pushes the frame a little ahead of it. */
    track(id, rel, lift = 0.9, lead = 0) { D.follow = { id, rel, lift, lead }; },
    before() {
      const f = D.follow;
      if (!f || !window.ll.game) return;
      const e = D.enemy(f.id);
      if (!e) return;
      D.cam(e.x + e.tx * f.lead, e.y + e.ty * f.lead, f.rel, false, f.lift);
    },
    screenOf(gx, gy, up = 0) { return D.g().screenOf(gx, gy, up); },
    /** The pointer over a ground point, as a mouse would leave it (shows the spell marker when one is armed). */
    hoverAt(gx, gy) { const s = D.screenOf(gx, gy); D.g().hover(s.x, s.y); return s; },
    tapAt(gx, gy) { const s = D.screenOf(gx, gy); D.g().tap(s.x, s.y); return s; },
    /** The densest knot of foes (within r metres of one another), optionally only near (x, y). */
    knot(r = 2.2, near = null, within = 99) {
      const w = D.w();
      let best = null;
      for (const e of w.enemies) {
        if (!e.alive || (near && Math.hypot(e.x - near[0], e.y - near[1]) > within)) continue;
        let n = 0;
        for (const o of w.enemies) if (o.alive && Math.hypot(o.x - e.x, o.y - e.y) < r) n++;
        if (!best || n > best.n) best = { x: e.x, y: e.y, n };
      }
      return best;
    },
    state() {
      if (!window.ll.game) return { screen: window.ll.screens.current };
      const w = D.w();
      return { wave: w.waveIndex, foes: w.enemies.length, lives: w.lives, gold: w.gold, towers: w.towers.length, kinds: [...new Set(w.enemies.map((e) => e.kind))] };
    },
  };
  window.__film.before = () => D.before();
})();`;

export async function open({ url, width = 1920, height = 1080, scale = 1 }) {
  const browser = await chromium.launch({
    headless: true,
    executablePath: CFT,
    args: ['--hide-scrollbars', '--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
  });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
  await page.addInitScript(CLOCK);
  await page.goto(url, { waitUntil: 'load' });
  // the game boots on the stand-in clock: let it load in real time while the clock ticks
  for (let i = 0; i < 400; i++) {
    const ok = await page.evaluate(() => !!(window.ll && window.ll.screens && document.fonts.status === 'loaded'));
    if (ok) break;
    await page.evaluate(() => window.__film.run(2));
    await page.waitForTimeout(25);
  }
  await page.evaluate(DIRECTOR);
  await page.evaluate(() => window.__dir.quiet());
  const cdp = await page.context().newCDPSession(page);
  const film = {
    page,
    logs,
    browser,
    /** Run frames without saving them. */
    async run(frames) {
      for (let left = frames; left > 0; left -= 120) await page.evaluate((n) => window.__film.run(n), Math.min(120, left));
    },
    /** Start a level, wait for it to load, and let its fade-in finish. */
    async level(i) {
      await page.evaluate((n) => { window.__lvlDone = false; window.ll.startLevel(n).then(() => { window.__lvlDone = true; }); }, i);
      for (let k = 0; k < 2000; k++) {
        const done = await page.evaluate(() => { window.__film.run(1); return window.__lvlDone; });
        if (done) break;
        if (k % 4 === 3) await page.waitForTimeout(10);
      }
      await page.evaluate(() => window.__dir.quiet());
      await this.run(30);
    },
    /** Build, then raise every tower to its wanted level, running the clock between. */
    async towers(list, want) {
      await page.evaluate((l) => window.__dir.build(l), list);
      for (let k = 0; k < 40; k++) {
        const waiting = await page.evaluate((wnt) => window.__dir.raise(wnt), want);
        if (!waiting) break;
        await this.run(30);
      }
    },
    /** Save `frames` frames as numbered JPEGs into dir; each frame `each(frameIndex)` may steer the page first. */
    async shoot(dir, frames, each = null, quality = 94) {
      fs.mkdirSync(dir, { recursive: true });
      const t0 = await page.evaluate(() => window.__film.now);
      const mark = await page.evaluate(() => window.__dir.sfx.length);
      for (let f = 0; f < frames; f++) {
        if (each) await each(f);
        await page.evaluate((ms) => window.__film.advance(ms), FRAME);
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality, optimizeForSpeed: true });
        fs.writeFileSync(path.join(dir, String(f).padStart(4, '0') + '.jpg'), Buffer.from(data, 'base64'));
      }
      // what was heard while filming, in seconds from the first saved frame
      const heard = await page.evaluate(({ m, t }) => window.__dir.sfx.slice(m).map((s) => ({ ...s, t: (s.t - t) / 1000 })), { m: mark, t: t0 });
      fs.writeFileSync(path.join(dir, 'sfx.json'), JSON.stringify(heard));
      return heard;
    },
    /** One full-density PNG (the raw protocol call would drop to CSS pixels when the page is scaled up). */
    async still(file) {
      fs.writeFileSync(file, await page.screenshot({ type: 'png' }));
    },
    eval: (fn, arg) => page.evaluate(fn, arg),
    async close() { await browser.close(); },
  };
  return film;
}
