import * as THREE from 'three';
import { photoVert, photoFrag } from './shaders';
import type { Tier } from './earth';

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
  hud = { amount: 0 };
  private mats: THREE.ShaderMaterial[] = [];
  private loader = new THREE.TextureLoader();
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
      uScan: { value: 0 }, uDepthView: { value: 0 }, uExposure: { value: 1 }, uEdgeFade: { value: 0.06 }, uMask: { value: empty }, uFlat: { value: 0 },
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
    return new Promise<THREE.Texture>((res, rej) => this.loader.load(url, (t) => {
      t.colorSpace = THREE.NoColorSpace;
      t.generateMipmaps = mips;
      t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
      t.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
      res(t);
    }, undefined, rej));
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
    // pre-upload so the first scroll into the chapter does not hitch
    [color, bg, depth, mask, depthS].forEach((t) => this.renderer.initTexture(t));
    this.ready = true;
  }

  /** Project a photo point (uv, true depth Z) to viewport pixels, following the current relief amount. */
  project(u: number, v: number, Z: number, W: number, H: number) {
    const z = ZFLAT + (Z - ZFLAT) * this.uniforms.uAmount.value;
    const p = new THREE.Vector3((u - 0.5) * 2 * TAN_X * z, (v - 0.5) * 2 * TAN_Y * z, -z).project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * W, y: (1 - (p.y * 0.5 + 0.5)) * H, ok: p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05 };
  }

  /**
   * q: progress through the "ground truth" chapter (0..1); lab: 0..1 presence of the
   * atmospheric lab; px/py pointer in [-1,1]; aspect of the viewport.
   */
  update(dt: number, q: number, lab: number, px: number, py: number, aspect: number, reduced: boolean) {
    this.time += dt;
    const narrow = aspect < 0.9;
    // framing by vertical coverage c of the photograph (c = 1: full height); never upscale much
    const fovOf = (c: number) => 2 * Math.atan(c * TAN_Y) / D2R;
    const side = narrow ? 0 : 0.2;
    const cMin = narrow ? Math.max(0.78, PHOTO_ASPECT / aspect * 0.92) : 0.62;
    const top = (c: number) => Math.max(0, VFOV / 2 - fovOf(c) / 2 - 0.4);
    const K: [number, Pose][] = [
      [0.00, { pitch: top(cMin), yaw: 0, fovMode: cMin, x: 0, y: 0, z: 0, amount: 0, offset: side }],
      [0.16, { pitch: top(cMin) * 0.8, yaw: 0, fovMode: cMin, x: 0, y: 0, z: 0, amount: 0, offset: side }],
      [0.36, { pitch: Math.min(top(cMin + 0.06), 5.6), yaw: -1.4, fovMode: cMin + 0.06, x: -0.12, y: 0.03, z: -0.18, amount: 1, offset: side }],
      [0.52, { pitch: -Math.min(top(cMin + 0.12), 1.5), yaw: 1.4, fovMode: cMin + 0.12, x: 0.14, y: -0.02, z: -0.22, amount: 1, offset: side }],
      [0.72, { pitch: 0, yaw: -3.2, fovMode: 1.1, x: 0.2, y: 0.06, z: 0.5, amount: 1, offset: side }],
      [0.86, { pitch: 0, yaw: 3.0, fovMode: 1.1, x: -0.18, y: 0.03, z: 0.45, amount: 1, offset: side }],
      [1.00, { pitch: 0.3, yaw: -0.6, fovMode: 1.04, x: 0.06, y: 0.0, z: 0.15, amount: 1, offset: side }],
    ];
    let a = K[0], b = K[K.length - 1];
    for (let i = 0; i < K.length - 1; i++) if (q >= K[i][0] && q <= K[i + 1][0]) { a = K[i]; b = K[i + 1]; break; }
    if (q >= 1) { a = b = K[K.length - 1]; }
    const tt = a === b ? 0 : smooth(0, 1, (q - a[0]) / (b[0] - a[0]));
    const P = {} as Pose;
    (Object.keys(a[1]) as (keyof Pose)[]).forEach((k) => (P[k] = lerp(a[1][k], b[1][k], tt)));
    // in the lab the camera settles near the original viewpoint
    const L: Pose = { pitch: 0.4, yaw: 0, fovMode: 1.04, x: 0, y: 0, z: 0.1, amount: 1, offset: side };
    (Object.keys(P) as (keyof Pose)[]).forEach((k) => (P[k] = lerp(P[k], L[k], lab)));

    const cam = this.camera;
    const m = reduced ? 0.25 : 1;
    cam.position.set(P.x * m + px * 0.12 * m * P.amount, P.y * m - py * 0.05 * m * P.amount, P.z);
    // look toward a pivot ~6 m into the scene so lateral motion orbits the diorama
    const pivotZ = -6;
    const dir = new THREE.Vector3(Math.sin(P.yaw * D2R * m), Math.sin(P.pitch * D2R), -Math.cos(P.yaw * D2R * m)).normalize();
    const target = new THREE.Vector3(0, 0, 0).addScaledVector(dir, -pivotZ);
    target.x += (P.x * m) * 0.35;
    cam.lookAt(target);
    cam.fov = fovOf(P.fovMode);
    cam.aspect = aspect;
    const w = 1000, h = w / aspect;
    cam.setViewOffset(w, h, -P.offset * w, 0, w, h);
    cam.updateProjectionMatrix();

    const U = this.uniforms;
    U.uTime.value = this.time;
    U.uAmount.value = P.amount;
    // depth reveal: show the network's depth estimate, then sweep an iso-depth line
    U.uDepthView.value = smooth(0.38, 0.44, q) * (1 - smooth(0.5, 0.58, q)) * 0.7 * (1 - lab);
    U.uScan.value = q > 0.4 && q < 0.66 ? smooth(0.42, 0.64, q) : 0;
    U.uEdgeFade.value = 0.07;
    U.uMode.value = lab > 0.02 ? this.mode : 0;
    U.uStrength.value = this.strength * smooth(0.0, 0.6, lab);
    this.hud.amount = P.amount;
  }
}
