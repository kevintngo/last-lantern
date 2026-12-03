import type { Atlas } from '../render/atlas';

type Child = Node | string | number | null | undefined | false;
type Props = Record<string, unknown> & { class?: string; onClick?: (e: MouseEvent) => void };

/** Small DOM builder: `h('button.rbtn', { onClick }, icon('pause'))`. */
export function h<K extends keyof HTMLElementTagNameMap = 'div'>(spec: string, props?: Props | Child, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const [tag, ...classes] = spec.split('.');
  const el = document.createElement(tag || 'div') as HTMLElementTagNameMap[K];
  if (classes.length) el.className = classes.join(' ');
  let p: Props | undefined;
  if (props && typeof props === 'object' && !(props instanceof Node)) p = props as Props;
  else kids.unshift(props as Child);
  if (p) {
    for (const [k, v] of Object.entries(p)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className += (el.className ? ' ' : '') + String(v);
      else if (k === 'onClick') el.addEventListener('click', v as EventListener);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'text') el.textContent = String(v);
      else if (k === 'html') el.innerHTML = String(v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  for (const c of kids) {
    if (c === null || c === undefined || c === false) continue;
    el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
  return el;
}

// a full address, so it reads the same from an <img>, an inline style or a CSS custom property
const BASE = new URL(import.meta.env.BASE_URL + 'assets/ui/', document.baseURI).href;

export function icon(name: string, cls = ''): HTMLImageElement {
  const im = document.createElement('img');
  im.src = `${BASE}icons/${name}.webp`;
  im.alt = '';
  im.draggable = false;
  im.className = 'ico' + (cls ? ' ' + cls : '');
  return im;
}

export const uiAsset = (name: string): string => `${BASE}${name}.webp`;

const portraitCache = new Map<string, string>();

/** One frame of a drawing from the sprite sheets, as an image URL: used for the little portraits in the interface. */
export function portrait(atlas: Atlas, key: string, frame = 0, pad = 0): string {
  const id = key + ':' + frame;
  const have = portraitCache.get(id);
  if (have) return have;
  const an = atlas.get(key);
  const img = atlas.textures[an.tex].image as HTMLImageElement;
  const o = (frame % an.n) * 6;
  const s = img.width / an.sw;
  const fw = an.f[o + 2];
  const fh = an.f[o + 3];
  const side = Math.max(fw, fh) + pad * 2;
  const out = Math.min(192, Math.ceil(side * s));
  const c = document.createElement('canvas');
  c.width = c.height = out;
  const g = c.getContext('2d')!;
  const k = out / side;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, an.f[o] * s, an.f[o + 1] * s, fw * s, fh * s, ((side - fw) / 2) * k, (side - fh - pad) * k, fw * k, fh * k);
  const url = c.toDataURL('image/webp', 0.9);
  portraitCache.set(id, url);
  return url;
}

export function preloadImages(urls: string[]): Promise<void[]> {
  return Promise.all(
    urls.map(
      (u) =>
        new Promise<void>((res) => {
          const im = new Image();
          im.onload = im.onerror = () => res();
          im.src = u;
        }),
    ),
  );
}
