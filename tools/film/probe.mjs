// Quick check that a headless browser draws the game: node tools/film/probe.mjs <url> <out.png> [mode]
// mode: gpu (default) | swiftshader | chrome
import { chromium } from 'playwright-core';
import os from 'node:os';

const [url, out, mode = 'gpu'] = process.argv.slice(2);
// Chrome for Testing, whose GPU path draws WebGL 2 headless. Set CHROME to the executable of another build.
const CFT = process.env.CHROME || os.homedir() + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const args = ['--hide-scrollbars', '--mute-audio', '--autoplay-policy=no-user-gesture-required'];
if (mode === 'swiftshader') args.push('--use-angle=swiftshader', '--enable-unsafe-swiftshader');
else args.push('--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist');
const browser = await chromium.launch({
  headless: true,
  executablePath: mode === 'chrome' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : CFT,
  args,
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => logs.push(m.type() + ': ' + m.text()));
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => logs.push('failed: ' + r.url()));
await page.goto(url, { waitUntil: 'load' });
await page.waitForTimeout(4000);
const info = await page.evaluate(() => {
  const c = document.querySelector('canvas');
  const gl = c.getContext('webgl2');
  const dbg = gl && gl.getExtension('WEBGL_debug_renderer_info');
  return { renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : String(gl), w: c.width, h: c.height, errs: window.llErrors };
});
const t0 = Date.now();
await page.screenshot({ path: out });
console.log(JSON.stringify({ info, shotMs: Date.now() - t0, logs: logs.slice(0, 12) }, null, 1));
await browser.close();
