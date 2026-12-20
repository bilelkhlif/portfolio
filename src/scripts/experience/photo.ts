import * as THREE from 'three';
import { photoVert, photoFrag } from './shaders';
import type { Tier } from './earth';
import { loadTexture, idle } from './texture';

const BASE = import.meta.env.BASE_URL.replace(/\/+$/, '');
const D2R = Math.PI / 180;
// Photograph geometry: 944 × 2026 px, assumed vertical field of view 58°.
const PHOTO_ASPECT = 944 / 2026;
const VFOV = 58;
const TAN_Y = Math.tan((VFOV / 2) * D2R);
const TAN_X = TAN_Y * PHOTO_ASPECT;
export const ZN = 2.2, ZF = 45, ZFLAT = 5.8;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

interface Pose { pitch: number; yaw: number; fovMode: number; x: number; y: number; z: number; amount: number; offset: number }

export class PhotoScene {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 1, 0.05, 400);
  ready = false;
  mode = 1;          // 0 none, 1 dust, 2 heat shimmer, 3 rain, 4 motion blur
  strength = 0.55;
  hud = { amount: 0, left: 0 };
  bounds = { left: 0, right: 0, top: 0, bottom: 0 };
  frame = { left: 0, right: 0, top: 0, bottom: 0 };
  band: { top: number; bottom: number } | null = null;
  private mats: THREE.ShaderMaterial[] = [];
  private time = 0;
  private uniforms: Record<string, THREE.IUniform>;

  constructor(private renderer: THREE.WebGLRenderer, tier: Tier) {
    const segY = tier === 0 ? 220 : tier === 1 ? 360 : 512;
    const segX = Math.round(segY * PHOTO_ASPECT);
    const geo = new THREE.PlaneGeometry(1, 1, segX, segY);
    const empty = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); empty.needsUpdate = true;
    this.uniforms = {
      uDepth: { value: empty }, uDepthS: { value: empty }, uAmount: { value: 0 }, uZn: { value: ZN }, uZf: { value: ZF }, uZflat: { value: ZFLAT },
      uTan: { value: new THREE.Vector2(TAN_X, TAN_Y) }, uTime: { value: 0 }, uMode: { value: 0 }, uStrength: { value: 0 },
      uBand: { value: new THREE.Vector4(0, 0, 1, 0) }, uWin: { value: new THREE.Vector4(0, 0, 0, 0) }, uWinR: { value: 12 }, uExposure: { value: 1 }, uMask: { value: empty }, uFlat: { value: 0 },
    };
    const make = (channel: number, order: number) => {
      const m = new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3, vertexShader: photoVert, fragmentShader: photoFrag,
        transparent: true, depthWrite: channel === 0 || channel === 3, depthTest: true,
        blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { ...this.uniforms, uColor: { value: empty }, uChannel: { value: channel } },
      });
      const mesh = new THREE.Mesh(geo, m);
      mesh.frustumCulled = false; mesh.renderOrder = order;
      this.scene.add(mesh); this.mats.push(m);
    };
    make(3, -1); make(0, 0); make(1, 1); make(2, 2);
  }

  private tex(url: string, mips = true) {
    return loadTexture(url, this.renderer, mips).then((t) => { t.anisotropy = Math.min(4, t.anisotropy); return t; });
  }

  async load() {
    const [color, bg, depth, mask, depthS] = await Promise.all([
      this.tex(`${BASE}/media/photo/aircraft-color.webp`), this.tex(`${BASE}/media/photo/aircraft-bg.webp`),
      this.tex(`${BASE}/media/photo/aircraft-depth.png`, false), this.tex(`${BASE}/media/photo/aircraft-mask.png`, false),
      this.tex(`${BASE}/media/photo/aircraft-depth-smooth.png`, false),
    ]);
    this.uniforms.uDepth.value = depth;
    this.uniforms.uDepthS.value = depthS;
    this.uniforms.uMask.value = mask;
    this.mats[0].uniforms.uColor.value = bg;
    this.mats[1].uniforms.uColor.value = bg;
    this.mats[2].uniforms.uColor.value = color;
    this.mats[3].uniforms.uColor.value = color;
    // pre-upload and pre-compile at idle time so the first scroll into the chapter does not hitch
    for (const t of [color, bg, depth, mask, depthS]) { await idle(); this.renderer.initTexture(t); }
    await idle();
    try { await (this.renderer as any).compileAsync?.(this.scene, this.camera); } catch { /* compiled on first draw instead */ }
    this.ready = true;
  }

  /** Project a photo point (uv, true depth Z) to viewport pixels, following the current relief amount. */
  project(u: number, v: number, Z: number, W: number, H: number) {
    const z = Z === ZFLAT ? ZFLAT : ZFLAT + (Z - ZFLAT) * this.uniforms.uAmount.value;
    const p = new THREE.Vector3((u - 0.5) * 2 * TAN_X * z, (v - 0.5) * 2 * TAN_Y * z, -z).project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * W, y: (1 - (p.y * 0.5 + 0.5)) * H, ok: p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05 };
  }

  /**
   * q: progress through the "ground truth" chapter (0..1); lab: 0..1 presence of the
   * atmospheric lab; px/py pointer in [-1,1]; aspect of the viewport.
   */
  update(dt: number, q: number, lab: number, px: number, py: number, aspect: number, reduced: boolean, safeLeft = 0, W = 1000, H = 1000, region?: { top: number; bottom: number }, clip?: { top: number; bottom: number }) {
    this.time += dt;
    // portrait screens frame the photograph inside a band (between the nav and the docked card):
    // the keyframes are evaluated for that band's aspect, then mapped into it with a vertical lens shift
    const regionH = region ? Math.max(80, region.bottom - region.top) : H;
    if (region) aspect = W / regionH;
    const narrow = aspect < 0.9 && !region;
    // framing by vertical coverage c of the photograph (c = 1: full height); never upscale much
    const fovOf = (c: number) => 2 * Math.atan(c * TAN_Y) / D2R;
    const side = narrow ? 0 : 0.2;
    const cMin = narrow ? Math.max(0.78, PHOTO_ASPECT / aspect * 0.92) : region ? Math.max(0.6, (PHOTO_ASPECT / aspect) * 0.95) : 0.62;
    const top = (c: number) => Math.max(0, VFOV / 2 - fovOf(c) / 2 - 0.4);
    // whole-photograph framing: between the nav bar and the HUD strip on landscape screens
    const padT = region ? 0 : 76, padB = region ? 0 : 44;
    const full = Math.max(1.04, H / Math.max(200, H - padT - padB));
    // Small, slow viewpoint changes only: a few centimetres sideways around the original camera position,
    // which is all a single monocular depth map can support (see the 'honest limits' note in the copy)
    const K: [number, Pose][] = [
      [0.00, { pitch: top(cMin), yaw: 0, fovMode: cMin, x: 0, y: 0, z: 0, amount: 0, offset: side }],
      [0.16, { pitch: top(cMin) * 0.8, yaw: 0, fovMode: cMin, x: 0, y: 0, z: 0, amount: 0, offset: side }],
      [0.36, { pitch: top(cMin + 0.06) * 0.6, yaw: 0, fovMode: cMin + 0.06, x: -0.045, y: 0.008, z: -0.05, amount: 1, offset: side }],
      [0.52, { pitch: top(cMin + 0.12) * 0.3, yaw: 0, fovMode: cMin + 0.12, x: 0.045, y: -0.004, z: -0.07, amount: 1, offset: side }],
      [0.72, { pitch: 0, yaw: 0, fovMode: full, x: -0.04, y: 0.006, z: 0, amount: 1, offset: side }],
      [0.86, { pitch: 0, yaw: 0, fovMode: full, x: 0.04, y: 0, z: 0, amount: 1, offset: side }],
      [1.00, { pitch: 0.3, yaw: 0, fovMode: full, x: 0, y: 0, z: 0, amount: 1, offset: side }],
    ];
    let a = K[0], b = K[K.length - 1];
    for (let i = 0; i < K.length - 1; i++) if (q >= K[i][0] && q <= K[i + 1][0]) { a = K[i]; b = K[i + 1]; break; }
    if (q >= 1) { a = b = K[K.length - 1]; }
    const tt = a === b ? 0 : smooth(0, 1, (q - a[0]) / (b[0] - a[0]));
    const P = {} as Pose;
    (Object.keys(a[1]) as (keyof Pose)[]).forEach((k) => (P[k] = lerp(a[1][k], b[1][k], tt)));
    // in the lab the camera settles at the original viewpoint
    const L: Pose = { pitch: 0.4, yaw: 0, fovMode: full, x: 0, y: 0, z: 0, amount: 1, offset: side };
    (Object.keys(P) as (keyof Pose)[]).forEach((k) => (P[k] = lerp(P[k], L[k], lab)));

    const cam = this.camera;
    const m = reduced ? 0.25 : 1;
    cam.position.set((P.x + px * 0.025 * P.amount) * m, (P.y - py * 0.012 * P.amount) * m, P.z * m);
    // always look at the same point of the photograph's mid-depth plane: that plane (and the window
    // drawn on it) stays put, nearer layers move one way and farther ones the other
    cam.lookAt(0, Math.tan(P.pitch * D2R) * ZFLAT, -ZFLAT);
    // fit the photograph into the free area right of the text column (desktop), centred, never under the copy
    const margin = Math.max(16, W * 0.02);
    let c = P.fovMode;
    let cx = W / 2;
    if (safeLeft > 0) {
      const avail = Math.max(80, W - safeLeft - margin);
      c = Math.max(c, Math.min(2.4, (H * PHOTO_ASPECT) / (avail * 0.96)));   // zoom out until it fits
      cx = safeLeft + avail / 2;
    }
    const bandScale = H / regionH;           // the band shows what the full screen would have shown
    const dpr = this.renderer.getPixelRatio();
    if (region) {
      const bt = clip ? Math.max(region.top, clip.top) : region.top, bb = clip ? Math.min(region.bottom, clip.bottom) : region.bottom;
      this.uniforms.uBand.value.set((H - bt) * dpr, (H - bb) * dpr, 22 * dpr, 1);
      this.band = { top: bt, bottom: bb };
    } else { this.uniforms.uBand.value.w = 0; this.band = null; }
    const offY = region ? H / 2 - (region.top + region.bottom) / 2 : -(padT - padB) / 2;
    cam.fov = fovOf(c * bandScale);
    cam.aspect = W / H;
    const place = (shift: number) => { cam.setViewOffset(W, H, W / 2 - shift, offY, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
    place(cx);
    if (safeLeft > 0) {
      // perspective and yaw skew the slab: measure its projected corners, zoom out if it is wider than
      // the free area, then slide it so it sits inside [safeLeft, W - margin]
      const bounds = () => { const xs = [0, 1].flatMap((u) => [0, 0.5, 1].map((v) => this.project(u, v, ZFLAT, W, H).x)); return [Math.min(...xs), Math.max(...xs)]; };
      const avail = Math.max(80, W - margin - safeLeft);
      let [minX, maxX] = bounds();
      if (maxX - minX > avail) { c *= ((maxX - minX) / avail) * 1.03; cam.fov = fovOf(c); place(cx); [minX, maxX] = bounds(); }
      let dx = 0;
      if (minX < safeLeft) dx = safeLeft - minX;
      else if (maxX > W - margin) dx = (W - margin) - maxX;
      if (dx) place(cx + dx);
    }
    this.hud.left = safeLeft;
    // on-screen bounds of the slab (exposed for layout checks)
    {
      const pts = [0, 1].flatMap((u) => [0, 0.5, 1].map((v) => this.project(u, v, ZFLAT, W, H)));
      this.bounds = { left: Math.min(...pts.map((p) => p.x)), right: Math.max(...pts.map((p) => p.x)), top: Math.min(...pts.map((p) => p.y)), bottom: Math.max(...pts.map((p) => p.y)) };
      // window: the largest axis-aligned rectangle inside the slab, inset by more than the largest
      // parallax shift (about 4 % of the width at the nearest depth for the moves above)
      const c00 = this.project(0, 0, ZFLAT, W, H), c10 = this.project(1, 0, ZFLAT, W, H);
      const c01 = this.project(0, 1, ZFLAT, W, H), c11 = this.project(1, 1, ZFLAT, W, H);
      const l = Math.max(c00.x, c01.x), r = Math.min(c10.x, c11.x), t = Math.max(c01.y, c11.y), b = Math.min(c00.y, c10.y);
      const ix = (r - l) * 0.05, iy = (b - t) * 0.03;
      this.frame = { left: l + ix, right: r - ix, top: t + iy, bottom: b - iy };
      this.uniforms.uWin.value.set((l + ix) * dpr, (H - (b - iy)) * dpr, (r - ix) * dpr, (H - (t + iy)) * dpr);
      this.uniforms.uWinR.value = 12 * dpr;
    }

    const U = this.uniforms;
    U.uTime.value = this.time;
    U.uAmount.value = P.amount;
    U.uMode.value = lab > 0.02 ? this.mode : 0;
    U.uStrength.value = this.strength * smooth(0.0, 0.6, lab);
    this.hud.amount = P.amount;
  }
}
