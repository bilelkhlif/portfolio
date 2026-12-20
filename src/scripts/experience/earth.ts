import * as THREE from 'three';
import { earthVert, earthFrag, cloudFrag, atmoVert, atmoFrag, starVert, starFrag } from './shaders';
import { sunAndSidereal, dirLatLon, bvToRgb } from './astro';
import { loadTexture, idle } from './texture';

const BASE = import.meta.env.BASE_URL.replace(/\/+$/, '');
const R_ATM = 1.03;

export type Tier = 0 | 1 | 2;
export interface Composition { layout: 'side' | 'bottom'; edge: number }

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export class EarthScene {
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  sun = new THREE.Vector3(1, 0, 0);
  gmst = 0;
  ready = false;
  hud = { altKm: 0, lat: 0, lon: 0 };
  private earthMat: THREE.ShaderMaterial;
  private cloudMat: THREE.ShaderMaterial;
  private atmoMat: THREE.ShaderMaterial;
  private starMat: THREE.ShaderMaterial;
  private stars?: THREE.Points;
  private sky = new THREE.Group();
  private tmp = { x: 0, y: 0, z: 0 };
  private time = 0;
  private drift = 0;
  private intro = 0;
  /** last on-screen disk (px) — used by tests and the layout guard */
  lastDisk = { cx: 0, cy: 0, r: 0 };

  constructor(private renderer: THREE.WebGLRenderer, private tier: Tier) {
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.001, 200);
    const seg = tier === 0 ? 96 : 192;
    const geo = new THREE.SphereGeometry(1, seg, seg / 2);
    const blank = new THREE.DataTexture(new Uint8Array([10, 14, 24, 255]), 1, 1); blank.needsUpdate = true;
    const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
    const shared = { uSun: { value: this.sun }, uCam: { value: this.camera.position }, uCloudShift: { value: 0 } };
    this.earthMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: earthVert, fragmentShader: earthFrag,
      uniforms: { ...shared, uDay: { value: blank }, uNight: { value: black }, uClouds: { value: black }, uLights: { value: 1 } },
    });
    this.scene.add(new THREE.Mesh(geo, this.earthMat));

    this.cloudMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: earthVert, fragmentShader: cloudFrag, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...shared, uClouds: { value: black } },
    });
    const clouds = new THREE.Mesh(geo, this.cloudMat); clouds.scale.setScalar(1.006); clouds.renderOrder = 1;
    this.scene.add(clouds);

    this.atmoMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: atmoVert, fragmentShader: atmoFrag, side: THREE.BackSide,
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor,
      uniforms: { uSun: { value: this.sun }, uCam: { value: this.camera.position }, uRa: { value: R_ATM }, uSteps: { value: tier === 0 ? 10 : tier === 1 ? 14 : 20 }, uIntensity: { value: 1 } },
    });
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(R_ATM, 96, 48), this.atmoMat); atmo.renderOrder = 2;
    this.scene.add(atmo);

    this.starMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: starVert, fragmentShader: starFrag, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uPix: { value: Math.min(2, renderer.getPixelRatio()) }, uTwinkle: { value: 1 }, uTime: { value: 0 }, uFade: { value: 1 } },
    });
    this.scene.add(this.sky);
    this.setTime(null);
  }

  /** Art-directed default: afternoon over Tunis on today's date (14:30 UTC: the Sun stays about 14-46° up over the year, the terminator stays in view). `live` uses the current instant. */
  setTime(date: Date | null) {
    const d = date ?? (() => { const n = new Date(); return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate(), 14, 30)); })();
    const s = sunAndSidereal(d);
    dirLatLon(s.decl, s.subsolarLon, this.tmp);
    this.sun.set(this.tmp.x, this.tmp.y, this.tmp.z).normalize();
    this.gmst = s.gmst;
    // celestial sphere rotates by -GMST about the pole in the Earth-fixed frame
    this.sky.rotation.set(0, -this.gmst * Math.PI / 180, 0);
    return { date: d, decl: s.decl, lon: s.subsolarLon };
  }

  private async tex(url: string) {
    const t = await loadTexture(url, this.renderer);
    t.wrapS = THREE.RepeatWrapping;
    return t;
  }

  /** Fast first frame: 1K maps (~200 KB). */
  async load() {
    const first = 1024;
    const [day, night, clouds] = await Promise.all([
      this.tex(`${BASE}/textures/earth/day-${first}.webp`), this.tex(`${BASE}/textures/earth/lights-${first}.webp`), this.tex(`${BASE}/textures/earth/clouds-${first}.webp`),
    ]);
    this.apply(day, night, clouds);
    this.ready = true;
    this.loadStars();
  }

  /** Progressive sharpening, capped by GPU tier and by the measured network. */
  async upgrade() {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; downlink?: number; effectiveType?: string } }).connection;
    // 2K is ~1:1 with the on-screen globe; 4K maps caused multi-hundred-ms GPU upload stalls
    let target = this.tier >= 1 ? 2048 : 1024;
    target = Math.min(target, this.renderer.capabilities.maxTextureSize);
    if (conn?.saveData || /(^|-)2g|slow-2g/.test(conn?.effectiveType ?? '')) target = 1024;
    else if (conn?.downlink !== undefined && conn.downlink < 3) target = Math.min(target, 2048);
    const steps = [2048, 4096].filter((r) => r <= target);
    for (const r of steps) {
      try {
        const [d2, n2, c2] = await Promise.all([this.tex(`${BASE}/textures/earth/day-${r}.webp`), this.tex(`${BASE}/textures/earth/lights-${r}.webp`), this.tex(`${BASE}/textures/earth/clouds-${r}.webp`)]);
        // upload one map per idle slot so a big texture never lands in the middle of a scroll
        for (const t of [d2, n2, c2]) { await idle(); this.renderer.initTexture(t); }
        this.apply(d2, n2, c2);
      } catch { break; }
    }
  }

  private apply(day: THREE.Texture, night: THREE.Texture, clouds: THREE.Texture) {
    const old = [this.earthMat.uniforms.uDay.value, this.earthMat.uniforms.uNight.value, this.earthMat.uniforms.uClouds.value];
    this.earthMat.uniforms.uDay.value = day;
    this.earthMat.uniforms.uNight.value = night;
    this.earthMat.uniforms.uClouds.value = clouds;
    this.cloudMat.uniforms.uClouds.value = clouds;
    old.forEach((t: THREE.Texture) => { if (t && t !== day && t !== night && t !== clouds) t.dispose(); });
  }

  private async loadStars() {
    try {
      const buf = await (await fetch(`${BASE}/data/stars.bin`)).arrayBuffer();
      const dv = new DataView(buf);
      const n = Math.floor(buf.byteLength / 6);
      const pos = new Float32Array(n * 3), mag = new Float32Array(n), col = new Float32Array(n * 3);
      const o = { x: 0, y: 0, z: 0 };
      for (let i = 0; i < n; i++) {
        const ra = dv.getUint16(i * 6, true) / 65535 * 360;
        const dec = dv.getInt16(i * 6 + 2, true) / 32767 * 90;
        const v = dv.getUint8(i * 6 + 4) / 25 - 2;
        const bv = dv.getInt8(i * 6 + 5) / 60;
        dirLatLon(dec, ra, o);
        pos[i * 3] = o.x * 90; pos[i * 3 + 1] = o.y * 90; pos[i * 3 + 2] = o.z * 90;
        mag[i] = v;
        const c = bvToRgb(bv); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aMag', new THREE.BufferAttribute(mag, 1));
      g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
      this.stars = new THREE.Points(g, this.starMat);
      this.stars.frustumCulled = false;
      this.stars.renderOrder = -1;
      this.sky.add(this.stars);
    } catch { /* stars are decorative */ }
  }

  /**
   * Layout-aware framing. `comp` describes where text lives on screen:
   *  - side:   text column on the left; the globe's left edge is locked at comp.edge (px from the left)
   *  - bottom: text on top (portrait); the globe's top edge is locked at comp.edge (px from the top)
   * p: 0..1 progress (descent: orbit -> ground; ascent: 1 = low -> 0 = high orbit).
   * The globe is placed with a lens shift (setViewOffset), so it stays a perfect circle wherever it sits.
   */
  update(dt: number, p: number, mode: 'descent' | 'ascent', px: number, py: number, W: number, H: number, comp: Composition, reduced: boolean) {
    this.time += dt;
    if (!reduced) this.drift += dt;
    this.intro = reduced ? 99 : this.intro + dt;
    const ie = 1 - Math.pow(1 - Math.min(1, this.intro / 5.5), 3); // ease-out over 5.5 s
    this.starMat.uniforms.uTime.value = this.time;
    this.starMat.uniforms.uTwinkle.value = reduced ? 0 : 1;
    this.cloudMat.uniforms.uCloudShift.value = this.earthMat.uniforms.uCloudShift.value = (this.drift * 0.00012) % 1;

    const bottom = comp.layout === 'bottom';
    // phases: rest (hero text on screen) -> approach (edge-locked growth) -> dive (tilt to the horizon)
    const pA = mode === 'descent' ? smooth(0.3, 0.86, p) : clamp01(p);
    const k = mode === 'descent' ? smooth(0.86, 0.995, p) : 0;
    const eA = easeInOut(pA);

    // sub-satellite point drifts from the central Mediterranean to Tunisia during the approach
    const lat0 = mode === 'descent' ? 26 : 30, lon0 = mode === 'descent' ? 18 + this.drift * 0.15 : 22 + this.drift * 0.12;
    const lat1 = 36.6, lon1 = 10.4;
    const swing = mode === 'descent' ? (1 - ie) * (1 - eA) : 0;
    const lat = lat0 + (lat1 - lat0) * eA - swing * 8;
    const lon = lon0 + (lon1 - lon0) * eA + swing * 38;

    // focal length in px; the rest radius comes from the free space next to / below the text
    const fov = (bottom ? 40 : 30) + (bottom ? 6 : 18) * k;
    const f = (H / 2) / Math.tan((fov * Math.PI) / 360);
    const free = Math.max(0, bottom ? H - comp.edge : W - comp.edge);
    let r0: number;
    if (bottom) r0 = Math.max(W * 0.62, Math.min(W * 0.95, free * 0.9));
    else {
      r0 = Math.min(H * 0.44, free * 0.6);
      if (r0 < H * 0.3) r0 = H * 0.45;        // cramped: a large limb on the edge instead of a tiny globe
    }
    const alt0 = 1 / Math.sin(Math.atan(r0 / f)) - 1;
    // descent: down to ~950 km, where the limb and the thin shell of the atmosphere are still in view and the
    // 2K textures still hold; the dive below that happens under the cloud passage. Ascent: from ~3,000 km,
    // so the contact portrait stands against the curved limb rather than a featureless cloud field.
    const altA = mode === 'descent' ? 0.15 : 0.48;
    let alt = alt0 * Math.pow(altA / alt0, Math.pow(eA, 1.1));
    if (k > 0) alt = altA * Math.pow(0.035 / altA, k);
    alt *= 1 + swing * 0.9;                     // intro: arrive from further out, never toward the text
    const rNow = f * Math.tan(Math.asin(1 / (1 + alt)));

    const S = new THREE.Vector3(); dirLatLon(lat, lon, this.tmp); S.set(this.tmp.x, this.tmp.y, this.tmp.z);
    const cam = this.camera;
    cam.position.copy(S).multiplyScalar(1 + alt);

    // forward: toward Earth's centre; toward the sunward horizon during the dive
    const down = S.clone().negate();
    const sunT = this.sun.clone().sub(S.clone().multiplyScalar(this.sun.dot(S)));
    if (sunT.lengthSq() < 1e-6) sunT.set(0, 1, 0);
    sunT.normalize();
    const fwd = down.clone().lerp(sunT.clone().addScaledVector(down, 0.06), k).normalize();
    // gentle pointer parallax (kept small so the globe never drifts into the text margin)
    const right = new THREE.Vector3().crossVectors(fwd, S).normalize();
    const upv = new THREE.Vector3().crossVectors(right, fwd).normalize();
    fwd.addScaledVector(right, px * 0.006).addScaledVector(upv, -py * 0.004).normalize();
    const up = new THREE.Vector3(0, 1, 0).lerp(S, k).normalize();
    cam.up.copy(up);
    cam.lookAt(cam.position.clone().add(fwd));

    // screen-space placement: lens shift puts the disk's edge exactly at comp.edge
    const cx = bottom ? W / 2 : comp.edge + rNow;
    const cy = bottom ? comp.edge + rNow : H * 0.52;
    const offX = (W / 2 - cx) * (1 - k), offY = (H / 2 - cy) * (1 - k);
    cam.fov = fov;
    cam.aspect = W / H;
    cam.near = Math.max(0.0005, alt * 0.2);
    cam.far = 200;
    cam.setViewOffset(W, H, offX, offY, W, H);
    cam.updateProjectionMatrix();

    this.atmoMat.uniforms.uIntensity.value = 1.0 + 0.4 * k;
    this.starMat.uniforms.uFade.value = 1 - k * 0.9;
    this.hud.altKm = alt * 6371; this.hud.lat = lat; this.hud.lon = lon;
    this.lastDisk = { cx: W / 2 - offX, cy: H / 2 - offY, r: rNow };
  }
}
