// Colour grading by hand, loaded only with ?debug in the address. Shift+G opens a panel of sliders for the land being
// played. They change its look live, "Hold for before" shows the look the game had before the grade, and "Copy" puts
// the values on the clipboard in the shape levels.ts takes them, ready to paste over the land's own lines.
import type { LevelTheme } from '../data/types';
import type { Renderer } from '../render/renderer';

interface Host {
  r: Renderer;
  game: { level: { id: string; theme: LevelTheme } } | null;
}
const host = () => (window as unknown as { ll?: Host }).ll;

type Vec3 = [number, number, number];
interface Knob { label: string; min: number; max: number; step: number; get(t: LevelTheme): number; set(t: LevelTheme, v: number): void }

const rgb = (label: string, pick: (t: LevelTheme) => Vec3, min: number, max: number, step: number): Knob[] =>
  ['r', 'g', 'b'].map((c, i) => ({ label: `${label} ${c}`, min, max, step, get: (t) => pick(t)[i], set: (t, v) => { pick(t)[i] = v; } }));
const one = (label: string, min: number, max: number, step: number, get: (t: LevelTheme) => number, set: (t: LevelTheme, v: number) => void): Knob =>
  ({ label, min, max, step, get, set });

const SECTIONS: { title: string; note: string; knobs: Knob[] }[] = [
  {
    title: 'Painting', note: 'the map alone, under the cast',
    knobs: [
      ...rgb('balance', (t) => t.bg.wb, 0.7, 1.3, 0.01),
      ...rgb('shadows', (t) => t.bg.lo, 0.7, 1.5, 0.01),
      ...rgb('highlights', (t) => t.bg.hi, 0.7, 1.6, 0.01),
      one('saturation', 0.4, 1.5, 0.01, (t) => t.bg.sat, (t, v) => { t.bg.sat = v; }),
    ],
  },
  {
    title: 'Cast', note: 'foes against the painting',
    knobs: [
      one('own colour', 0, 1, 0.01, (t) => t.cel.own, (t, v) => { t.cel.own = v; }),
      one('ink line', 0, 1, 0.01, (t) => t.cel.ink, (t, v) => { t.cel.ink = v; }),
    ],
  },
  {
    title: 'Frame', note: 'the whole picture, last',
    knobs: [
      ...rgb('lift', (t) => t.grade.lift, -0.05, 0.05, 0.001),
      ...rgb('gain', (t) => t.grade.gain, 0.7, 1.3, 0.01),
      one('saturation', 0.4, 1.5, 0.01, (t) => t.grade.sat, (t, v) => { t.grade.sat = v; }),
    ],
  },
];

/** What the game looked like before the grade: an untouched painting, figures that kept less of their own paint, no ink line and a softer film. */
const BEFORE = { bg: { wb: [1, 1, 1] as Vec3, lo: [1, 1, 1] as Vec3, hi: [1, 1, 1] as Vec3, sat: 1 }, own: 0.45, ink: 0, soft: 0.42 };

type Snap = Pick<LevelTheme, 'grade' | 'bg' | 'cel'>;
const snap = (t: LevelTheme): Snap => JSON.parse(JSON.stringify({ grade: t.grade, bg: t.bg, cel: t.cel })) as Snap;
const put = (t: LevelTheme, s: Snap) => {
  const c = snap(s as LevelTheme);
  t.grade = c.grade;
  t.bg = c.bg;
  t.cel = c.cel;
};
/** Each land's values as levels.ts gave them, kept the first time the panel sees the land. */
const shipped = new Map<string, Snap>();

const num = (v: number) => String(+v.toFixed(3));
const arr = (a: number[]) => `[${a.map(num).join(', ')}]`;
const lines = (t: LevelTheme) =>
  `grade: { lift: ${arr(t.grade.lift)}, gain: ${arr(t.grade.gain)}, sat: ${num(t.grade.sat)} },\n` +
  `bg: { wb: ${arr(t.bg.wb)}, lo: ${arr(t.bg.lo)}, hi: ${arr(t.bg.hi)}, sat: ${num(t.bg.sat)} }, cel: { own: ${num(t.cel.own)}, ink: ${num(t.cel.ink)} },`;

const CSS = `
#ll-grade { position: fixed; top: 10px; right: 10px; width: 290px; max-height: calc(100vh - 20px); overflow: auto; z-index: 100000;
  background: rgba(22, 16, 12, 0.94); color: #f1e4cc; font: 11px/1.35 ui-monospace, Menlo, monospace; border-radius: 8px;
  padding: 10px 12px; box-shadow: 0 6px 24px rgba(0, 0, 0, 0.5); user-select: none; }
#ll-grade h3 { margin: 0 0 6px; font: 600 12px/1.2 ui-monospace, Menlo, monospace; color: #ffc64a; }
#ll-grade h4 { margin: 10px 0 3px; font: 600 11px/1.2 ui-monospace, Menlo, monospace; color: #f7d58a; }
#ll-grade h4 span { color: #9c8b72; font-weight: 400; }
#ll-grade .row { display: grid; grid-template-columns: 86px 1fr 40px; align-items: center; gap: 6px; height: 18px; }
#ll-grade .row b { font-weight: 400; color: #cdbb9c; white-space: nowrap; }
#ll-grade .row i { font-style: normal; text-align: right; color: #fff3dc; }
#ll-grade .row.moved b { color: #ffc64a; }
#ll-grade input[type=range] { width: 100%; margin: 0; accent-color: #ffc64a; height: 14px; }
#ll-grade .btns { display: flex; gap: 6px; margin-top: 10px; }
#ll-grade button { flex: 1; font: 11px ui-monospace, Menlo, monospace; color: #2b1a0e; background: #f1d9a8; border: 0;
  border-radius: 4px; padding: 5px 0; cursor: pointer; }
#ll-grade button:active, #ll-grade button.on { background: #ffc64a; }
#ll-grade .msg { margin-top: 6px; min-height: 14px; color: #9c8b72; }
`;

let panel: HTMLDivElement | null = null;
let land = '';
let before: { snap: Snap; soft: number } | null = null;

function apply(): void {
  const h = host();
  if (h?.game) h.r.applyGrade(h.game.level.theme);
}

function build(): void {
  const h = host();
  if (!panel) return;
  panel.textContent = '';
  const title = document.createElement('h3');
  panel.append(title);
  if (!h?.game) {
    land = '';
    title.textContent = 'Grade';
    const p = document.createElement('div');
    p.className = 'msg';
    p.textContent = 'Start a level to grade it.';
    panel.append(p);
    return;
  }
  const lvl = h.game.level;
  const t = lvl.theme;
  land = lvl.id;
  if (!shipped.has(land)) shipped.set(land, snap(t));
  const base = shipped.get(land)!;
  title.textContent = `Grade · ${land}`;
  const rows: (() => void)[] = [];
  const row = (k: Knob, get: () => number, set: (v: number) => void, orig: number) => {
    const r = document.createElement('label');
    r.className = 'row';
    const b = document.createElement('b');
    b.textContent = k.label;
    const s = document.createElement('input');
    s.type = 'range';
    s.min = String(k.min);
    s.max = String(k.max);
    s.step = String(k.step);
    const i = document.createElement('i');
    const show = () => {
      const v = get();
      s.value = String(v);
      i.textContent = num(v);
      r.classList.toggle('moved', Math.abs(v - orig) > 1e-6);
    };
    s.addEventListener('input', () => {
      if (before) return;
      set(+s.value);
      apply();
      show();
    });
    // a double click puts one slider back where levels.ts had it
    s.addEventListener('dblclick', () => {
      set(orig);
      apply();
      show();
    });
    r.append(b, s, i);
    panel!.append(r);
    rows.push(show);
    show();
  };
  for (const sec of SECTIONS) {
    const h4 = document.createElement('h4');
    h4.innerHTML = `${sec.title} <span>${sec.note}</span>`;
    panel.append(h4);
    for (const k of sec.knobs) row(k, () => k.get(t), (v) => k.set(t, v), k.get(base as LevelTheme));
  }
  const h4 = document.createElement('h4');
  h4.innerHTML = 'Film <span>every land</span>';
  panel.append(h4);
  row({ label: 'softness', min: 0, max: 0.6, step: 0.01, get: () => 0, set: () => {} }, () => h.r.soft, (v) => { h.r.soft = v; }, 0.2);

  const btns = document.createElement('div');
  btns.className = 'btns';
  const msg = document.createElement('div');
  msg.className = 'msg';
  const button = (text: string, fn: () => void) => {
    const el = document.createElement('button');
    el.textContent = text;
    el.addEventListener('click', fn);
    btns.append(el);
    return el;
  };
  // held down, the frame shows the look from before the grade; let go and the sliders' look comes back
  const hold = button('Before', () => {});
  hold.title = 'Hold to see the look from before the grade';
  const show = (on: boolean) => {
    if (on === !!before) return;
    if (on) {
      before = { snap: snap(t), soft: h.r.soft };
      t.bg = JSON.parse(JSON.stringify(BEFORE.bg)) as LevelTheme['bg'];
      t.cel = { own: BEFORE.own, ink: BEFORE.ink };
      h.r.soft = BEFORE.soft;
      hold.classList.add('on');
    } else if (before) {
      put(t, before.snap);
      h.r.soft = before.soft;
      before = null;
      hold.classList.remove('on');
    }
    apply();
  };
  hold.addEventListener('pointerdown', (e) => {
    hold.setPointerCapture(e.pointerId);
    show(true);
  });
  hold.addEventListener('pointerup', () => show(false));
  hold.addEventListener('pointercancel', () => show(false));
  button('Reset', () => {
    put(t, base);
    h.r.soft = 0.2;
    apply();
    rows.forEach((f) => f());
    msg.textContent = 'Back to the values in levels.ts.';
  });
  button('Copy', () => {
    const text = lines(t) + (Math.abs(h.r.soft - 0.2) > 1e-6 ? `\n// film softness (renderer.ts, every land): ${num(h.r.soft)}` : '');
    console.log(`${land}:\n${text}`);
    navigator.clipboard.writeText(text).then(
      () => { msg.textContent = `Copied ${land}'s lines for levels.ts.`; },
      () => { msg.textContent = 'Could not reach the clipboard; the lines are in the console.'; },
    );
  });
  panel.append(btns, msg);
}

function toggle(): void {
  if (panel) {
    panel.remove();
    panel = null;
    return;
  }
  if (!document.getElementById('ll-grade-css')) {
    const st = document.createElement('style');
    st.id = 'll-grade-css';
    st.textContent = CSS;
    document.head.append(st);
  }
  panel = document.createElement('div');
  panel.id = 'll-grade';
  // keys pressed over the panel (arrows on a slider, say) are the panel's, not the game's; Shift+G still closes it
  panel.addEventListener('keydown', (e) => {
    if (!(e.key === 'G' && e.shiftKey)) e.stopPropagation();
  });
  document.body.append(panel);
  build();
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'G' && e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
    toggle();
    e.preventDefault();
  }
});
// the panel follows the player from land to land
setInterval(() => {
  if (!panel) return;
  const id = host()?.game?.level.id ?? '';
  if (id !== land) build();
}, 400);
