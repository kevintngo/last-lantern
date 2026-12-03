import * as THREE from 'three';
import atlasData from '../data/atlas.json';

export interface Anim {
  /** Texture slot in the sprite shader. */
  tex: number;
  /** Atlas pixels per metre. */
  ppm: number;
  /** Seconds each drawing is held. */
  dur: number;
  n: number;
  /** Six numbers per frame: x, y, w, h (atlas pixels) and the anchor inside the frame. */
  f: Float32Array;
  sw: number;
  sh: number;
}

export interface TowerMarks {
  archers?: number[][];
  front?: number[];
  roof?: number[];
  flame?: number[];
  archerH?: number;
  gun?: number[];
  crystal?: number[];
  door?: number[];
  glow?: number[];
  /** The level towers' own parts: the hive's door, the heron's perch, the sun mirror, the quench spout, the orrery. */
  hive?: number[];
  perch?: number[];
  mirror?: number[];
  nozzle?: number[];
  orrery?: number[];
  height: number;
}

interface RawAnim {
  sheet: string;
  ppm: number;
  dur: number;
  frames: number[][];
}

const raw = atlasData as unknown as {
  sheets: Record<string, { w: number; h: number }>;
  anims: Record<string, RawAnim>;
  towers: Record<string, TowerMarks>;
  heights?: Record<string, number>;
  /** Metres one walk cycle carries a character forward, at the height it was drawn. */
  strides?: Record<string, number>;
  /** Sprite sets that have a drawn close-up for the interface (assets/ui/portraits). */
  portraits?: string[];
};

/** How many textures the sprite shader can have bound at once (see batch.ts). */
export const SLOTS = 14;
/** Sheets every level needs; the rest are a level's own cast and come and go with it. */
const COMMON = ['fx', 'towers', 'mech', 'wickguard', 'lamplighter', 'archer'];

export type Tier = 'full' | 'half';

/** Slot 0 is a tiny built-in texture: a solid white block (left) and a soft round dot (right). */
function builtin(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 32, 32);
  const grad = g.createRadialGradient(48, 16, 0, 48, 16, 15);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(32, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.premultiplyAlpha = true;
  t.colorSpace = THREE.NoColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  return t;
}

export class Atlas {
  /** Always SLOTS long: the sprite batches hold this very array, so a sheet swapped in here is on screen next frame. */
  readonly textures: THREE.Texture[] = [];
  readonly anims = new Map<string, Anim>();
  readonly towers = raw.towers;
  /** The white block and the soft dot, as one-frame animations. */
  readonly white: Anim;
  readonly dot: Anim;
  private readonly slotOf = new Map<string, number>();
  private readonly faces = new Set(raw.portraits ?? []);
  private readonly bySheet = new Map<string, Anim[]>();
  private readonly blank: THREE.Texture;
  private readonly firstCast: number;
  private tier: Tier = 'full';
  private castJob = 0;

  constructor() {
    this.blank = builtin();
    for (let i = 0; i < SLOTS; i++) this.textures.push(this.blank);
    this.white = { tex: 0, ppm: 128, dur: 1, n: 1, f: new Float32Array([4, 4, 24, 24, 12, 12]), sw: 64, sh: 32 };
    this.dot = { tex: 0, ppm: 128, dur: 1, n: 1, f: new Float32Array([33, 1, 30, 30, 15, 15]), sw: 64, sh: 32 };
    for (const [key, a] of Object.entries(raw.anims)) {
      const sheet = raw.sheets[a.sheet];
      if (!sheet) continue;
      const f = new Float32Array(a.frames.length * 6);
      a.frames.forEach((fr, i) => f.set(fr, i * 6));
      const an: Anim = { tex: -1, ppm: a.ppm, dur: a.dur, n: a.frames.length, f, sw: sheet.w, sh: sheet.h };
      this.anims.set(key, an);
      let list = this.bySheet.get(a.sheet);
      if (!list) this.bySheet.set(a.sheet, (list = []));
      list.push(an);
    }
    this.firstCast = 1 + COMMON.filter((n) => raw.sheets[n]).length;
  }

  private async fetchSheet(name: string): Promise<THREE.Texture> {
    const base = import.meta.env.BASE_URL + 'assets/atlas/';
    const t = await new THREE.TextureLoader().loadAsync(base + name + (this.tier === 'half' ? '@half' : '') + '.webp');
    t.premultiplyAlpha = true;
    t.colorSpace = THREE.NoColorSpace;
    t.flipY = false;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }

  private seat(name: string, slot: number, tex: THREE.Texture): void {
    this.textures[slot] = tex;
    this.slotOf.set(name, slot);
    for (const an of this.bySheet.get(name) ?? []) an.tex = slot;
  }

  /** The sheets every level shares. */
  async load(tier: Tier, onProgress: (done: number, total: number) => void): Promise<void> {
    this.tier = tier;
    const names = COMMON.filter((n) => raw.sheets[n]);
    let done = 0;
    await Promise.all(
      names.map(async (n, i) => {
        const t = await this.fetchSheet(n);
        this.seat(n, 1 + i, t);
        onProgress(++done, names.length);
      }),
    );
  }

  /** True if this sprite set has been drawn and packed at all (whether or not it is loaded just now). */
  exists(sheet: string): boolean {
    return !!raw.sheets[sheet];
  }

  /**
   * Bring in the cast of the level about to be played and let the last level's go. Sheets both levels use stay put.
   * Resolves when every drawing is ready to show.
   */
  async useCast(sheets: string[]): Promise<void> {
    const job = ++this.castJob;
    const want = [...new Set(sheets)].filter((n) => raw.sheets[n] && !COMMON.includes(n)).slice(0, SLOTS - this.firstCast);
    const loaded = await Promise.all(want.map(async (n) => (this.slotOf.has(n) ? null : await this.fetchSheet(n))));
    if (job !== this.castJob) {
      for (const t of loaded) t?.dispose();
      return;
    }
    // free the seats of anything not wanted any more
    const free: number[] = [];
    for (let s = this.firstCast; s < SLOTS; s++) free.push(s);
    for (const [name, slot] of [...this.slotOf]) {
      if (slot < this.firstCast) continue;
      if (want.includes(name)) free.splice(free.indexOf(slot), 1);
      else {
        this.textures[slot].dispose();
        this.textures[slot] = this.blank;
        this.slotOf.delete(name);
        for (const an of this.bySheet.get(name) ?? []) an.tex = -1;
      }
    }
    want.forEach((n, i) => {
      const t = loaded[i];
      if (t) this.seat(n, free.shift()!, t);
    });
  }

  get(name: string): Anim {
    const a = this.anims.get(name);
    if (!a || a.tex < 0) throw new Error('missing drawing: ' + name);
    return a;
  }

  /** True if the drawing exists and its sheet is loaded. */
  has(name: string): boolean {
    const a = this.anims.get(name);
    return !!a && a.tex >= 0;
  }

  /** Metres tall a character's sheet was drawn at. */
  heightOf(sprite: string): number {
    return raw.heights?.[sprite] ?? 1.3;
  }

  /** Metres one walk cycle carries a character forward, at the height it was drawn; 0 if not measured. */
  strideOf(sprite: string): number {
    return raw.strides?.[sprite] ?? 0;
  }

  /** True if this sprite set has a drawn close-up for the interface. */
  hasFace(sprite: string): boolean {
    return this.faces.has(sprite);
  }
}
