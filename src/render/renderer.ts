import * as THREE from 'three';
import type { LayoutData, LevelTheme } from '../data/types';
import { Atlas, type Tier } from './atlas';
import { SpriteBatch } from './batch';

export const MAX_LIGHTS = 28;

const FS_VERT = /* glsl */ `precision highp float;
in vec3 position;
out vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** Firelight gathered at low resolution: pools are soft, so a quarter-size buffer is plenty. */
const LIGHT_FRAG = /* glsl */ `precision highp float;
in vec2 vUv;
out vec4 o;
uniform vec2 uCam;
uniform vec2 uView;
uniform float uZoom;
uniform vec4 uLights[${MAX_LIGHTS}];
uniform vec3 uLightCol[${MAX_LIGHTS}];
uniform int uLightN;
void main() {
  vec2 p = uCam + (vec2(vUv.x, 1.0 - vUv.y) - 0.5) * uView / uZoom;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (i >= uLightN) break;
    vec4 L = uLights[i];
    vec2 d = (p - L.xy) * vec2(1.0, 2.0);
    float q = dot(d, d) / (L.z * L.z);
    float f = max(0.0, 1.0 - q);
    acc += uLightCol[i] * (f * f * L.w);
  }
  o = vec4(acc * 0.5, 1.0);
}`;

const MAP_FRAG = /* glsl */ `precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uMap;
uniform sampler2D uShadow;
uniform sampler2D uLight;
uniform vec2 uMapSize;
uniform vec2 uCam;
uniform vec2 uView;
uniform float uZoom;
uniform vec3 uShadowCol;
uniform float uShadowA;
uniform float uLightGain;
uniform vec4 uRing;
uniform vec4 uRing2;
uniform vec4 uGlow;
uniform vec4 uDim;
uniform vec4 uSpot;
uniform vec3 uSpotCol;
uniform vec3 uBackdrop;
uniform float uTime;
uniform vec3 uBgWb;
uniform vec3 uBgLo;
uniform vec3 uBgHi;
uniform float uBgSat;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// the painting's own grade: white balance, more of it toward the darkest and the brightest parts, then saturation
vec3 paint(vec3 c) {
  float l = dot(c, vec3(0.3, 0.55, 0.15));
  c *= uBgWb * mix(vec3(1.0), uBgHi, smoothstep(0.3, 0.9, l)) * mix(uBgLo, vec3(1.0), smoothstep(0.05, 0.4, l));
  float l2 = dot(c, vec3(0.3, 0.55, 0.15));
  return max(mix(vec3(l2), c, uBgSat), 0.0);
}
float ring(vec2 p, vec4 r) {
  if (r.w <= 0.0) return 0.0;
  vec2 d = (p - r.xy) * vec2(1.0, 2.0);
  float q = length(d);
  // a chalked line with a slightly uneven hand, and a breath of fill inside it
  float ang = atan(d.y, d.x);
  float wob = sin(ang * 9.0 + uTime * 0.6) * 1.6 + sin(ang * 23.0) * 0.8;
  float w = 2.2 / uZoom;
  float line = 1.0 - smoothstep(w * 0.5, w * 1.5, abs(q - r.z + wob));
  float dash = 0.72 + 0.28 * step(0.25, fract(ang * 14.0 / 6.2831 + uTime * 0.04));
  float fill = (1.0 - smoothstep(r.z - 4.0, r.z, q)) * 0.07;
  return (line * dash * 0.8 + fill) * r.w;
}
void main() {
  vec2 sc = vec2(vUv.x, 1.0 - vUv.y);
  vec2 p = uCam + (sc - 0.5) * uView / uZoom;
  vec2 uv = p / uMapSize;
  float outside = max(max(-uv.x, uv.x - 1.0), max(-uv.y, uv.y - 1.0));
  vec3 col;
  if (outside > 0.0) {
    // beyond the edge of the painting: only its broad colours, far out of focus and dimmed, like the dark card
    // around a cel setup. Nothing sharp is carried across the edge, so nothing streaks.
    vec2 m = 1.0 - abs(1.0 - mod(uv, 2.0));
    float k = smoothstep(0.0, 1.0, clamp(outside * 9.0, 0.0, 1.0));
    vec3 soft = paint(textureLod(uMap, m, 6.0).rgb);
    vec3 far = mix(paint(textureLod(uMap, m, 7.5).rgb), uBackdrop, 0.6) * 0.5;
    col = mix(soft * 0.86, far, k);
  } else {
    col = paint(texture(uMap, uv).rgb);
    // the last sliver of the painting goes out of focus too, so the edge is a soft one
    float edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y) * (uMapSize.y / uMapSize.x));
    float e = 1.0 - smoothstep(0.0, 0.011, edge);
    if (e > 0.0) col = mix(col, paint(textureLod(uMap, uv, 6.0).rgb) * 0.86, e * e);
  }
  float sh = texture(uShadow, vUv).r;
  col = mix(col, uShadowCol + col * 0.3, sh * uShadowA);
  // firelight is added to the night the background was painted in: what the surface would show by fire alone.
  // A cast shadow is where the fire cannot reach, so it keeps most of that light out too.
  vec3 light = texture(uLight, vUv).rgb * 2.0 * uLightGain * (1.0 - sh * 0.85);
  float lum = dot(col, vec3(0.3, 0.55, 0.15));
  col += (col * 0.55 + lum * 0.6) * light * 2.1;
  if (uDim.w > 0.0) {
    vec2 d = (p - uDim.xy) * vec2(1.0, 1.6);
    float f = 1.0 - smoothstep(0.0, uDim.z, length(d));
    col *= 1.0 - uDim.w * (0.14 + 0.5 * f);
  }
  if (uSpot.w > 0.0) {
    // a patch of strong light lying on the ground, whatever the hour: a shaft of sun, the pool of a lens
    vec2 d = (p - uSpot.xy) * vec2(1.0, 2.0);
    float f = 1.0 - smoothstep(uSpot.z * 0.45, uSpot.z, length(d));
    col += (col * 0.7 + 0.07) * uSpotCol * (f * uSpot.w) * (1.0 - sh * 0.6);
  }
  if (uGlow.w > 0.0) {
    vec2 d = (p - uGlow.xy) * vec2(1.0, 2.0);
    float f = 1.0 - smoothstep(uGlow.z * 0.55, uGlow.z, length(d));
    col += col * vec3(1.0, 0.82, 0.5) * f * uGlow.w;
  }
  float rg = ring(p, uRing) + ring(p, uRing2);
  col = mix(col, vec3(1.0, 0.95, 0.8), clamp(rg, 0.0, 1.0));
  o = vec4(col, 1.0);
}`;

const BRIGHT_FRAG = /* glsl */ `precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uTex;
void main() {
  vec3 c = texture(uTex, vUv).rgb;
  float l = dot(c, vec3(0.3, 0.55, 0.15));
  o = vec4(c * smoothstep(0.7, 1.0, l), 1.0);
}`;

const BLUR_FRAG = /* glsl */ `precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uTex;
uniform vec2 uDir;
void main() {
  vec3 c = texture(uTex, vUv).rgb * 0.227;
  c += (texture(uTex, vUv + uDir * 1.385).rgb + texture(uTex, vUv - uDir * 1.385).rgb) * 0.316;
  c += (texture(uTex, vUv + uDir * 3.231).rgb + texture(uTex, vUv - uDir * 3.231).rgb) * 0.070;
  o = vec4(c, 1.0);
}`;

/**
 * The last step: make the frame look photographed off cels onto 35mm print stock, the way a 1990s animated
 * feature reached the screen. Soft, grainy, a touch of halation on the fires, a gently unsteady gate.
 */
const FILM_FRAG = /* glsl */ `precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec2 uRes;
uniform float uFrame;
uniform float uFilm;
uniform float uFade;
uniform vec3 uLift;
uniform vec3 uGain;
uniform float uSat;
uniform float uSoft;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// film grain: integer-hashed value noise, smoothly interpolated and laid at an angle to the pixel grid,
// so it has no rows or columns of its own (a per-pixel hash on a square lattice reads as scan lines)
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rnd(ivec2 p, uint f) { return float(pcg(uint(p.x) + pcg(uint(p.y) + pcg(f))) >> 8) * (1.0 / 16777216.0); }
float vnoise(vec2 p, uint f) {
  ivec2 i = ivec2(floor(p));
  vec2 u = fract(p);
  u = u * u * (3.0 - 2.0 * u);
  return mix(mix(rnd(i, f), rnd(i + ivec2(1, 0), f), u.x), mix(rnd(i + ivec2(0, 1), f), rnd(i + ivec2(1, 1), f), u.x), u.y);
}
void main() {
  vec2 uv = vUv;
  float f = uFrame;
  vec3 c = texture(uScene, uv).rgb;
  if (uFilm > 0.0) {
    // lens + print softness, light enough that the ink lines of the cels stay crisp
    vec2 px = 1.0 / uRes;
    vec3 soft = (texture(uScene, uv + px * vec2(0.9, 0.9)).rgb + texture(uScene, uv + px * vec2(-0.9, 0.9)).rgb
               + texture(uScene, uv + px * vec2(0.9, -0.9)).rgb + texture(uScene, uv + px * vec2(-0.9, -0.9)).rgb) * 0.25;
    c = mix(c, soft, uSoft * uFilm);
    // halation: bright fire bleeds a little warm light into the emulsion around it
    vec3 bloom = texture(uBloom, uv).rgb;
    c += bloom * vec3(1.0, 0.62, 0.38) * 0.2 * uFilm;
    // print response: gentle shoulder, slightly lifted blacks, a little extra colour
    float l = dot(c, vec3(0.3, 0.55, 0.15));
    c = mix(vec3(l), c, mix(1.0, 1.07, uFilm) * uSat);
    c = c * (1.0 + 0.06 * uFilm) / (1.0 + 0.06 * uFilm * c);
    c = (c * (1.0 - 0.022 * uFilm) + vec3(0.021, 0.02, 0.02) * uFilm) * uGain + uLift;
    // exposure breathing, barely
    c *= 1.0 + (hash(vec2(f, 3.3)) - 0.5) * 0.006 * uFilm;
    // grain: two sizes of soft clump, strongest in the mid-tones
    uint fi = uint(f);
    vec2 gp = gl_FragCoord.xy;
    float g = vnoise(mat2(0.891, 0.454, -0.454, 0.891) * gp / 1.9, fi) + vnoise(mat2(0.530, -0.848, 0.848, 0.530) * gp / 1.25, fi + 977u) - 1.0;
    c += g * 0.046 * uFilm * (0.35 + 0.65 * (1.0 - abs(l * 2.0 - 1.0)));
    // the odd speck of dust on a frame
    vec2 cell = floor(vUv * vec2(14.0, 9.0));
    float pick = hash(cell + f * 3.1);
    if (pick > 0.9965) {
      vec2 ctr = (cell + vec2(hash(cell + f), hash(cell - f))) / vec2(14.0, 9.0);
      float d = length((vUv - ctr) * uRes) ;
      c *= 1.0 - 0.5 * uFilm * (1.0 - smoothstep(0.6, 2.2, d));
    }
    // vignette from the projector lens
    vec2 q = vUv - 0.5;
    c *= 1.0 - dot(q, q) * 0.42 * uFilm;
  } else {
    float l = dot(c, vec3(0.3, 0.55, 0.15));
    c = mix(vec3(l), c, uSat) * uGain + uLift;
  }
  o = vec4(c * uFade, 1.0);
}`;

function fsMesh(frag: string, uniforms: Record<string, THREE.IUniform>): THREE.Mesh {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mat = new THREE.RawShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, glslVersion: THREE.GLSL3 });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  return m;
}

function rt(w: number, h: number): THREE.WebGLRenderTarget {
  const t = new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), { depthBuffer: false, stencilBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
  t.texture.colorSpace = THREE.NoColorSpace;
  t.texture.generateMipmaps = false;
  return t;
}

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly atlas = new Atlas();
  world!: SpriteBatch;
  shadows!: SpriteBatch;
  /** View size in CSS pixels. */
  vw = 1;
  vh = 1;
  dpr = 1;
  readonly cam: Camera = { x: 0, y: 0, zoom: 1 };
  shakeX = 0;
  shakeY = 0;
  film = 1;
  /** How much the film pass softens the frame (0 none). */
  soft = 0.2;
  fade = 1;
  readonly tier: Tier;
  readonly mapTier: Tier;

  private readonly dummy = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private sceneRT = rt(2, 2);
  private shadowRT = rt(2, 2);
  private lightRT = rt(2, 2);
  private bloomA = rt(2, 2);
  private bloomB = rt(2, 2);
  private readonly sShadow = new THREE.Scene();
  private readonly sMain = new THREE.Scene();
  private readonly sLight = new THREE.Scene();
  private readonly sBright = new THREE.Scene();
  private readonly sBlur = new THREE.Scene();
  private readonly sFilm = new THREE.Scene();
  private mapMesh!: THREE.Mesh;
  private lightMesh!: THREE.Mesh;
  private brightMesh!: THREE.Mesh;
  private blurMesh!: THREE.Mesh;
  private filmMesh!: THREE.Mesh;
  private readonly lightData = Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4());
  private readonly lightCol = Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector3());
  private lightN = 0;
  private mapTex: THREE.Texture | null = null;
  private mapSize = new THREE.Vector2(3840, 1920);
  private readonly blank: THREE.Texture;

  constructor(readonly canvas: HTMLCanvasElement) {
    THREE.ColorManagement.enabled = false;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false });
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.gl.autoClear = false;
    this.gl.setClearColor(0x000000, 1);
    const coarse = matchMedia('(pointer: coarse)').matches;
    const small = Math.min(screen.width, screen.height) < 700;
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
    this.tier = coarse && small ? 'half' : 'full';
    this.mapTier = this.gl.capabilities.maxTextureSize < 4096 || mem < 4 ? 'half' : 'full';
    const data = new Uint8Array([20, 16, 40, 255]);
    this.blank = new THREE.DataTexture(data, 1, 1);
    this.blank.needsUpdate = true;
  }

  async init(onProgress: (done: number, total: number) => void): Promise<void> {
    await this.atlas.load(this.tier, onProgress);
    this.world = new SpriteBatch(this.atlas.textures, 3072, false);
    this.shadows = new SpriteBatch(this.atlas.textures, 1024, true);
    this.sShadow.add(this.shadows.mesh);
    this.lightMesh = fsMesh(LIGHT_FRAG, {
      uCam: { value: new THREE.Vector2() }, uView: { value: new THREE.Vector2() }, uZoom: { value: 1 },
      uLights: { value: this.lightData }, uLightCol: { value: this.lightCol }, uLightN: { value: 0 },
    });
    this.sLight.add(this.lightMesh);
    this.mapMesh = fsMesh(MAP_FRAG, {
      uMap: { value: this.blank }, uShadow: { value: this.shadowRT.texture }, uLight: { value: this.lightRT.texture },
      uMapSize: { value: this.mapSize }, uCam: { value: new THREE.Vector2() }, uView: { value: new THREE.Vector2() }, uZoom: { value: 1 },
      uShadowCol: { value: new THREE.Vector3(0.1, 0.08, 0.2) }, uShadowA: { value: 0.45 }, uLightGain: { value: 1 },
      uRing: { value: new THREE.Vector4() }, uRing2: { value: new THREE.Vector4() }, uGlow: { value: new THREE.Vector4() }, uDim: { value: new THREE.Vector4() }, uSpot: { value: new THREE.Vector4() }, uSpotCol: { value: new THREE.Vector3(1, 1, 1) },
      uBackdrop: { value: new THREE.Vector3() }, uTime: { value: 0 },
      uBgWb: { value: new THREE.Vector3(1, 1, 1) }, uBgLo: { value: new THREE.Vector3(1, 1, 1) }, uBgHi: { value: new THREE.Vector3(1, 1, 1) }, uBgSat: { value: 1 },
    });
    this.mapMesh.renderOrder = 0;
    this.world.mesh.renderOrder = 1;
    this.sMain.add(this.mapMesh, this.world.mesh);
    this.brightMesh = fsMesh(BRIGHT_FRAG, { uTex: { value: this.sceneRT.texture } });
    this.sBright.add(this.brightMesh);
    this.blurMesh = fsMesh(BLUR_FRAG, { uTex: { value: this.bloomA.texture }, uDir: { value: new THREE.Vector2() } });
    this.sBlur.add(this.blurMesh);
    this.filmMesh = fsMesh(FILM_FRAG, {
      uScene: { value: this.sceneRT.texture }, uBloom: { value: this.bloomA.texture }, uRes: { value: new THREE.Vector2() },
      uFrame: { value: 0 }, uFilm: { value: 1 }, uFade: { value: 1 }, uLift: { value: new THREE.Vector3() }, uSat: { value: 1 },
      uGain: { value: new THREE.Vector3(1, 1, 1) }, uSoft: { value: 0.2 },
    });
    this.sFilm.add(this.filmMesh);
  }

  resize(): void {
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    const coarse = matchMedia('(pointer: coarse)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, coarse ? 2 : 2);
    // keep the frame buffer within reason on very large displays
    const scale = Math.min(1, Math.sqrt((2560 * 1440) / (w * h * dpr * dpr)));
    this.dpr = dpr * scale;
    this.vw = w;
    this.vh = h;
    this.gl.setPixelRatio(this.dpr);
    this.gl.setSize(w, h, false);
    const pw = Math.round(w * this.dpr);
    const ph = Math.round(h * this.dpr);
    this.sceneRT.setSize(pw, ph);
    this.shadowRT.setSize(pw >> 1, ph >> 1);
    this.lightRT.setSize(pw >> 2, ph >> 2);
    this.bloomA.setSize(pw >> 2, ph >> 2);
    this.bloomB.setSize(pw >> 2, ph >> 2);
  }

  /** Load the painting for a level. Returns once it is on the GPU. */
  async setMap(url: string, layout: LayoutData, theme: LevelTheme): Promise<void> {
    const loader = new THREE.TextureLoader();
    const t = await loader.loadAsync(url);
    t.colorSpace = THREE.NoColorSpace;
    t.flipY = false;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4;
    this.gl.initTexture(t);
    if (this.mapTex) this.mapTex.dispose();
    this.mapTex = t;
    this.mapSize.set(layout.size[0], layout.size[1]);
    const u = (this.mapMesh.material as THREE.RawShaderMaterial).uniforms;
    u.uMap.value = t;
    (u.uShadowCol.value as THREE.Vector3).fromArray(theme.shadowColor);
    u.uShadowA.value = theme.shadowAlpha;
    u.uLightGain.value = theme.lightGain;
    (u.uBackdrop.value as THREE.Vector3).fromArray(theme.backdrop);
    this.applyGrade(theme);
  }

  /** Take up a land's grade: the painting's own, and the whole frame's. Cheap, so it can follow a slider. */
  applyGrade(theme: LevelTheme): void {
    const u = (this.mapMesh.material as THREE.RawShaderMaterial).uniforms;
    (u.uBgWb.value as THREE.Vector3).fromArray(theme.bg.wb);
    (u.uBgLo.value as THREE.Vector3).fromArray(theme.bg.lo);
    (u.uBgHi.value as THREE.Vector3).fromArray(theme.bg.hi);
    u.uBgSat.value = theme.bg.sat;
    const fu = (this.filmMesh.material as THREE.RawShaderMaterial).uniforms;
    (fu.uLift.value as THREE.Vector3).fromArray(theme.grade.lift);
    (fu.uGain.value as THREE.Vector3).fromArray(theme.grade.gain);
    fu.uSat.value = theme.grade.sat;
  }

  clearMap(): void {
    if (!this.mapMesh) return;
    (this.mapMesh.material as THREE.RawShaderMaterial).uniforms.uMap.value = this.blank;
  }

  beginLights(): void {
    this.lightN = 0;
  }

  /** x, y in map pixels; radius in map pixels along the ground's x. */
  light(x: number, y: number, radius: number, r: number, g: number, b: number, power: number): void {
    if (this.lightN >= MAX_LIGHTS || power <= 0.001) return;
    this.lightData[this.lightN].set(x, y, radius, power);
    this.lightCol[this.lightN].set(r, g, b);
    this.lightN++;
  }

  setRing(which: 0 | 1, x: number, y: number, radius: number, alpha: number): void {
    const u = (this.mapMesh.material as THREE.RawShaderMaterial).uniforms;
    ((which ? u.uRing2 : u.uRing).value as THREE.Vector4).set(x, y, radius, alpha);
  }

  setGlow(x: number, y: number, radius: number, alpha: number): void {
    ((this.mapMesh.material as THREE.RawShaderMaterial).uniforms.uGlow.value as THREE.Vector4).set(x, y, radius, alpha);
  }

  /** A patch of strong light on the ground that shows in daylight too. Radius in map pixels along x. */
  setSpot(x: number, y: number, radius: number, alpha: number, r = 1, g = 0.9, b = 0.6): void {
    const u = (this.mapMesh.material as THREE.RawShaderMaterial).uniforms;
    (u.uSpot.value as THREE.Vector4).set(x, y, radius, alpha);
    (u.uSpotCol.value as THREE.Vector3).set(r, g, b);
  }

  setDim(x: number, y: number, radius: number, amount: number): void {
    ((this.mapMesh.material as THREE.RawShaderMaterial).uniforms.uDim.value as THREE.Vector4).set(x, y, radius, amount);
  }

  /** Map pixels to CSS pixels. */
  toScreen(x: number, y: number): { x: number; y: number } {
    return { x: (x - this.cam.x) * this.cam.zoom + this.vw / 2, y: (y - this.cam.y) * this.cam.zoom + this.vh / 2 };
  }

  toMap(sx: number, sy: number): { x: number; y: number } {
    return { x: (sx - this.vw / 2) / this.cam.zoom + this.cam.x, y: (sy - this.vh / 2) / this.cam.zoom + this.cam.y };
  }

  render(time: number): void {
    const gl = this.gl;
    const cx = this.cam.x + this.shakeX;
    const cy = this.cam.y + this.shakeY;
    const z = this.cam.zoom;
    const sx = (2 * z) / this.vw;
    const sy = (-2 * z) / this.vh;
    this.shadows.end(cx, cy, sx, sy);
    this.world.end(cx, cy, sx, sy);

    const lu = (this.lightMesh.material as THREE.RawShaderMaterial).uniforms;
    (lu.uCam.value as THREE.Vector2).set(cx, cy);
    (lu.uView.value as THREE.Vector2).set(this.vw, this.vh);
    lu.uZoom.value = z;
    lu.uLightN.value = this.lightN;
    gl.setRenderTarget(this.lightRT);
    gl.render(this.sLight, this.dummy);

    gl.setRenderTarget(this.shadowRT);
    gl.clear();
    gl.render(this.sShadow, this.dummy);

    const mu = (this.mapMesh.material as THREE.RawShaderMaterial).uniforms;
    (mu.uCam.value as THREE.Vector2).set(cx, cy);
    (mu.uView.value as THREE.Vector2).set(this.vw, this.vh);
    mu.uZoom.value = z;
    mu.uTime.value = time;
    mu.uShadow.value = this.shadowRT.texture;
    mu.uLight.value = this.lightRT.texture;
    gl.setRenderTarget(this.sceneRT);
    gl.clear();
    gl.render(this.sMain, this.dummy);

    const fu = (this.filmMesh.material as THREE.RawShaderMaterial).uniforms;
    if (this.film > 0) {
      (this.brightMesh.material as THREE.RawShaderMaterial).uniforms.uTex.value = this.sceneRT.texture;
      gl.setRenderTarget(this.bloomA);
      gl.render(this.sBright, this.dummy);
      const bu = (this.blurMesh.material as THREE.RawShaderMaterial).uniforms;
      for (let i = 0; i < 2; i++) {
        bu.uTex.value = this.bloomA.texture;
        (bu.uDir.value as THREE.Vector2).set((1 + i) / this.bloomA.width, 0);
        gl.setRenderTarget(this.bloomB);
        gl.render(this.sBlur, this.dummy);
        bu.uTex.value = this.bloomB.texture;
        (bu.uDir.value as THREE.Vector2).set(0, (1 + i) / this.bloomA.height);
        gl.setRenderTarget(this.bloomA);
        gl.render(this.sBlur, this.dummy);
      }
    }
    fu.uScene.value = this.sceneRT.texture;
    fu.uBloom.value = this.bloomA.texture;
    (fu.uRes.value as THREE.Vector2).set(this.sceneRT.width, this.sceneRT.height);
    fu.uFrame.value = Math.floor(time * 24) % 4096;
    fu.uFilm.value = this.film;
    fu.uSoft.value = this.soft;
    fu.uFade.value = this.fade;
    gl.setRenderTarget(null);
    gl.render(this.sFilm, this.dummy);
  }
}
