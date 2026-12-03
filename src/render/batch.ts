import * as THREE from 'three';
import { SLOTS, type Anim } from './atlas';

const FLOATS = 12; // x y u v  r g b a  flash add tex lift

const VERT = /* glsl */ `precision highp float;
in vec2 position;
in vec2 uv;
in vec4 tint;
in vec4 fx;
uniform vec2 uCam;
uniform vec2 uScale;
out vec2 vUv;
out vec4 vTint;
out vec4 vFx;
void main() {
  vUv = uv;
  vTint = tint;
  vFx = fx;
  gl_Position = vec4((position - uCam) * uScale, 0.0, 1.0);
}`;

function sampler(n: number): string {
  let s = 'vec4 pick(float t, vec2 uv) {\n';
  for (let i = 0; i < n; i++) s += `  ${i ? 'else ' : ''}if (t < ${i}.5) return texture(uTex[${i}], uv);\n`;
  return s + '  return vec4(0.0);\n}\n';
}

const FRAG = (n: number) => /* glsl */ `precision highp float;
uniform sampler2D uTex[${n}];
uniform vec4 uRim;
uniform vec3 uRimCol;
uniform vec4 uInk;
uniform float uInkW;
in vec2 vUv;
in vec4 vTint;
in vec4 vFx;
out vec4 o;
${sampler(n)}
void main() {
  // one screen pixel across and down, in the drawing's own coordinates (taken here, where every pixel runs)
  vec2 ddx = dFdx(vUv);
  vec2 ddy = dFdy(vUv);
  vec4 t = pick(vFx.z, vUv);
  vec3 c = t.rgb;
  // vFx.w: the lift in its fraction; its whole part holds flags, 1 = edge light, 2 = ink line
  float flags = floor(vFx.w);
  float lift = fract(vFx.w);
  if (lift > 0.0) {
    // lift: open up the dark paints and keep their colour, so a figure still reads against a night background
    float ta = max(t.a, 0.001);
    vec3 u = c / ta;
    u = mix(u, sqrt(u), lift);
    float l = dot(u, vec3(0.3, 0.59, 0.11));
    c = mix(vec3(l), u, 1.0 + 0.3 * lift) * ta;
  }
  vec3 rgb = c * vTint.rgb;
  if (mod(flags, 2.0) >= 1.0) {
    // edge light: a thin line of moonlight (or sun) along the side of the figure that faces it,
    // painted the way a tone matte was on a cel
    vec2 off = (ddx * uRim.x + ddy * uRim.y) * uRim.z;
    float open = 1.0 - pick(vFx.z, vUv + off).a;
    rgb += uRimCol * (t.a * open * uRim.w);
  }
  if (flags >= 2.0 && uInk.w > 0.0) {
    // ink line: the drawing's own outline is thinned away when it is shrunk to play size, so the edge of the
    // figure is inked again, the same width on screen at any zoom. It is how a cel stands off a painted background.
    vec2 ox = ddx * uInkW;
    vec2 oy = ddy * uInkW;
    float inner = min(min(pick(vFx.z, vUv + ox).a, pick(vFx.z, vUv - ox).a), min(pick(vFx.z, vUv + oy).a, pick(vFx.z, vUv - oy).a));
    float edge = clamp(t.a - inner, 0.0, 1.0);
    rgb = mix(rgb, uInk.rgb * t.a, edge * uInk.w);
  }
  // hit flash: a warm overexposed cel, as if the frame was shot with the light too close
  rgb = mix(rgb, vec3(1.0, 0.93, 0.78) * t.a, vFx.x);
  float a = t.a * vTint.a;
  o = vec4(rgb * vTint.a, a * (1.0 - vFx.y));
}`;

/** Silhouettes only, for the cast-shadow mask. */
const FRAG_SHADOW = (n: number) => /* glsl */ `precision highp float;
uniform sampler2D uTex[${n}];
in vec2 vUv;
in vec4 vTint;
in vec4 vFx;
out vec4 o;
${sampler(n)}
void main() {
  float a = pick(vFx.z, vUv).a * vTint.a;
  o = vec4(a, a, a, a);
}`;

/**
 * Every drawing on screen goes through one of these: quads are queued with a sort key, sorted back to front,
 * and drawn in a single call. All atlas sheets are bound at once, so sorting never breaks the batch.
 */
export class SpriteBatch {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.RawShaderMaterial;
  private readonly stage: Float32Array;
  private readonly keys: Float32Array;
  private readonly order: Uint32Array;
  private readonly gpu: Float32Array;
  private readonly buffer: THREE.InterleavedBuffer;
  private readonly geo: THREE.BufferGeometry;
  count = 0;
  /** Map pixels per metre. */
  ppu = 128;

  constructor(textures: THREE.Texture[], readonly capacity = 3072, shadow = false) {
    // the atlas keeps this array at SLOTS entries and swaps sheets in and out of it as levels change
    const n = SLOTS;
    this.stage = new Float32Array(capacity * 4 * FLOATS);
    this.gpu = new Float32Array(capacity * 4 * FLOATS);
    this.keys = new Float32Array(capacity);
    this.order = new Uint32Array(capacity);
    this.buffer = new THREE.InterleavedBuffer(this.gpu, FLOATS);
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.InterleavedBufferAttribute(this.buffer, 2, 0));
    geo.setAttribute('uv', new THREE.InterleavedBufferAttribute(this.buffer, 2, 2));
    geo.setAttribute('tint', new THREE.InterleavedBufferAttribute(this.buffer, 4, 4));
    geo.setAttribute('fx', new THREE.InterleavedBufferAttribute(this.buffer, 4, 8));
    const idx = new Uint32Array(capacity * 6);
    for (let i = 0; i < capacity; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.setDrawRange(0, 0);
    this.geo = geo;
    this.material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VERT,
      fragmentShader: shadow ? FRAG_SHADOW(n) : FRAG(n),
      uniforms: {
        uTex: { value: textures }, uCam: { value: new THREE.Vector2() }, uScale: { value: new THREE.Vector2(1, 1) },
        uRim: { value: new THREE.Vector4(0.7, 0.7, 2, 0) }, uRimCol: { value: new THREE.Vector3(1, 1, 1) },
        uInk: { value: new THREE.Vector4(0.1, 0.06, 0.12, 0) }, uInkW: { value: 1.5 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendEquation: shadow ? THREE.MaxEquation : THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: shadow ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: shadow ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
  }

  begin(): void {
    this.count = 0;
  }

  /** Edge light for figures drawn with `lift >= 1`: which way the light lies on screen (y up), line width in buffer pixels, strength, colour. */
  setRim(dx: number, dy: number, width: number, strength: number, r: number, g: number, b: number): void {
    const m = Math.hypot(dx, dy) || 1;
    (this.material.uniforms.uRim.value as THREE.Vector4).set(dx / m, dy / m, width, strength);
    (this.material.uniforms.uRimCol.value as THREE.Vector3).set(r, g, b);
  }

  /** Ink line for figures drawn with the ink flag (`lift` + 2): colour, strength (0..1) and width in buffer pixels. */
  setInk(r: number, g: number, b: number, strength: number, width: number): void {
    (this.material.uniforms.uInk.value as THREE.Vector4).set(r, g, b, strength);
    this.material.uniforms.uInkW.value = width;
  }

  /** Raw quad: four corners (top-left, top-right, bottom-left, bottom-right) in map pixels. */
  quad(
    tex: number, key: number,
    x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number,
    u0: number, v0: number, u1: number, v1: number,
    r: number, g: number, b: number, a: number, flash = 0, add = 0, lift = 0,
  ): void {
    if (this.count >= this.capacity) return;
    const s = this.stage;
    let o = this.count * 4 * FLOATS;
    this.keys[this.count] = key;
    this.count++;
    for (let i = 0; i < 4; i++) {
      s[o] = i === 0 ? x0 : i === 1 ? x1 : i === 2 ? x2 : x3;
      s[o + 1] = i === 0 ? y0 : i === 1 ? y1 : i === 2 ? y2 : y3;
      s[o + 2] = i & 1 ? u1 : u0;
      s[o + 3] = i & 2 ? v1 : v0;
      s[o + 4] = r;
      s[o + 5] = g;
      s[o + 6] = b;
      s[o + 7] = a;
      s[o + 8] = flash;
      s[o + 9] = add;
      s[o + 10] = tex;
      s[o + 11] = lift;
      o += FLOATS;
    }
  }

  /**
   * One drawing, standing upright with its anchor at (x, y) map pixels.
   * `scale` multiplies its natural size; `flip` mirrors it; `top`/`bottom` trim it (fractions of its height).
   */
  put(
    an: Anim, frame: number, x: number, y: number, key: number, scale = 1, flip = false,
    r = 1, g = 1, b = 1, a = 1, flash = 0, add = 0, top = 0, bottom = 1, sy = 1, lift = 0, lean = 0,
  ): void {
    const f = an.f;
    const o = (frame % an.n) * 6;
    const k = (this.ppu / an.ppm) * scale;
    const fw = f[o + 2];
    const fh = f[o + 3];
    const ox = f[o + 4];
    const oy = f[o + 5];
    let l = -ox * k;
    let rr = (fw - ox) * k;
    if (flip) {
      l = (ox - fw) * k;
      rr = ox * k;
    }
    const t = (fh * top - oy) * k * sy;
    const bt = (fh * bottom - oy) * k * sy;
    let u0 = f[o] / an.sw;
    let u1 = (f[o] + fw) / an.sw;
    if (flip) {
      const tmp = u0;
      u0 = u1;
      u1 = tmp;
    }
    const v0 = (f[o + 1] + fh * top) / an.sh;
    const v1 = (f[o + 1] + fh * bottom) / an.sh;
    // `lean` pushes the top edge sideways (map pixels): a figure swaying on its feet
    this.quad(an.tex, key, x + l + lean, y + t, x + rr + lean, y + t, x + l, y + bt, x + rr, y + bt, u0, v0, u1, v1, r, g, b, a, flash, add, lift);
  }

  /** A drawing turned about its anchor (arrows, the muzzle flash, tumbling shells). */
  putRot(an: Anim, frame: number, x: number, y: number, key: number, scale: number, rot: number, r = 1, g = 1, b = 1, a = 1, add = 0, flipY = false): void {
    const f = an.f;
    const o = (frame % an.n) * 6;
    const k = (this.ppu / an.ppm) * scale;
    const fw = f[o + 2];
    const fh = f[o + 3];
    const l = -f[o + 4] * k;
    const rr = (fw - f[o + 4]) * k;
    let t = -f[o + 5] * k;
    let bt = (fh - f[o + 5]) * k;
    if (flipY) {
      t = -t;
      bt = -bt;
    }
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const u0 = f[o] / an.sw;
    const u1 = (f[o] + fw) / an.sw;
    const v0 = f[o + 1] / an.sh;
    const v1 = (f[o + 1] + fh) / an.sh;
    this.quad(
      an.tex, key,
      x + l * c - t * s, y + l * s + t * c, x + rr * c - t * s, y + rr * s + t * c,
      x + l * c - bt * s, y + l * s + bt * c, x + rr * c - bt * s, y + rr * s + bt * c,
      u0, v0, u1, v1, r, g, b, a, 0, add,
    );
  }

  /**
   * The shadow a standing drawing throws on the ground: the same frame with its feet where they are and its head
   * pushed over by (dx, dy) map pixels.
   */
  putShadow(an: Anim, frame: number, x: number, y: number, scale: number, flip: boolean, dx: number, dy: number, a: number, squash = 1): void {
    const f = an.f;
    const o = (frame % an.n) * 6;
    const k = (this.ppu / an.ppm) * scale;
    const fw = f[o + 2];
    const fh = f[o + 3];
    const ox = f[o + 4];
    const oy = f[o + 5];
    let l = -ox * k;
    let rr = (fw - ox) * k;
    if (flip) {
      l = (ox - fw) * k;
      rr = ox * k;
    }
    // how far above the feet the top and bottom of the frame are, as a fraction of the standing height
    const hpx = oy * k;
    const ft = hpx > 1 ? 1 : 0;
    const fb = hpx > 1 ? -((fh - oy) * k) / hpx : 0;
    let u0 = f[o] / an.sw;
    let u1 = (f[o] + fw) / an.sw;
    if (flip) {
      const tmp = u0;
      u0 = u1;
      u1 = tmp;
    }
    const v0 = f[o + 1] / an.sh;
    const v1 = (f[o + 1] + fh) / an.sh;
    const tx = dx * hpx * ft * squash;
    const ty = dy * hpx * ft * squash;
    const bx = dx * hpx * fb * squash;
    const by = dy * hpx * fb * squash;
    this.quad(an.tex, 0, x + l + tx, y + ty, x + rr + tx, y + ty, x + l + bx, y + by, x + rr + bx, y + by, u0, v0, u1, v1, 1, 1, 1, a);
  }

  /** A plain coloured rectangle or soft dot from the built-in texture. */
  rect(an: Anim, x: number, y: number, w: number, h: number, key: number, r: number, g: number, b: number, a: number, add = 0, rot = 0): void {
    const f = an.f;
    const u0 = f[0] / an.sw;
    const u1 = (f[0] + f[2]) / an.sw;
    const v0 = f[1] / an.sh;
    const v1 = (f[1] + f[3]) / an.sh;
    if (rot === 0) {
      this.quad(an.tex, key, x, y, x + w, y, x, y + h, x + w, y + h, u0, v0, u1, v1, r, g, b, a, 0, add);
    } else {
      // (x, y) is the middle of the left edge; w runs along the angle, h is the thickness
      const c = Math.cos(rot);
      const s = Math.sin(rot);
      const hx = (-s * h) / 2;
      const hy = (c * h) / 2;
      this.quad(an.tex, key, x - hx, y - hy, x + c * w - hx, y + s * w - hy, x + hx, y + hy, x + c * w + hx, y + s * w + hy, u0, v0, u1, v1, r, g, b, a, 0, add);
    }
  }

  /** Sort back to front and hand the quads to the GPU. */
  end(camX: number, camY: number, sx: number, sy: number): void {
    const n = this.count;
    const ord = this.order;
    for (let i = 0; i < n; i++) ord[i] = i;
    const keys = this.keys;
    // insertion sort: the order barely changes from frame to frame
    const sub = ord.subarray(0, n);
    sub.sort((a, b) => keys[a] - keys[b] || a - b);
    const span = 4 * FLOATS;
    for (let i = 0; i < n; i++) {
      const src = sub[i] * span;
      this.gpu.set(this.stage.subarray(src, src + span), i * span);
    }
    this.buffer.clearUpdateRanges();
    this.buffer.addUpdateRange(0, n * span);
    this.buffer.needsUpdate = true;
    this.geo.setDrawRange(0, n * 6);
    (this.material.uniforms.uCam.value as THREE.Vector2).set(camX, camY);
    (this.material.uniforms.uScale.value as THREE.Vector2).set(sx, sy);
  }
}
