import * as THREE from 'three';
import { EarthScene, type Tier } from './earth';
import { PhotoScene } from './photo';
import { quadVert, brightFrag, blurFrag, compositeFrag } from './shaders';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

function pickTier(gl: WebGL2RenderingContext): Tier {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const mem = nav.deviceMemory ?? 8;
  const cores = navigator.hardwareConcurrency ?? 4;
  const small = Math.min(screen.width, screen.height) < 600;
  let renderer = '';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    renderer = (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) as string;
  } catch { /* ignore */ }
  const weakGpu = /swiftshader|llvmpipe|software|mali-4|adreno \(tm\) 3|powervr sgx/i.test(renderer);
  if (weakGpu || mem <= 2 || cores <= 2) return 0;
  if (small || mem <= 4 || /intel|mali|adreno|apple gpu/i.test(renderer)) return 1;
  return 2;
}

export function startExperience() {
  const canvas = document.getElementById('stage') as HTMLCanvasElement | null;
  if (!canvas) return;
  const reducedMq = matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = reducedMq.matches;
  reducedMq.addEventListener?.('change', (e) => (reduced = e.matches));

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: true });
  } catch {
    document.documentElement.classList.remove('has-webgl');
    return;
  }
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const tier = pickTier(gl);
  const maxDpr = tier === 2 ? 2 : tier === 1 ? 1.5 : 1;
  let dpr = Math.min(devicePixelRatio || 1, maxDpr);
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // composite shader encodes sRGB itself
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 1);
  renderer.autoClear = true;

  const earth = new EarthScene(renderer, tier);
  const photo = new PhotoScene(renderer, tier);

  // ---- render targets
  const rtOpts = { type: THREE.HalfFloatType, depthBuffer: true, samples: tier === 0 ? 0 : 4 } as const;
  const rtA = new THREE.WebGLRenderTarget(2, 2, rtOpts);
  const rtB = new THREE.WebGLRenderTarget(2, 2, rtOpts);
  const bl1 = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
  const bl2 = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const mkPass = (frag: string, uniforms: Record<string, THREE.IUniform>) => {
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: quadVert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    const s = new THREE.Scene(); const mesh = new THREE.Mesh(quadGeo, m); mesh.frustumCulled = false; s.add(mesh);
    return { m, s };
  };
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bright = mkPass(brightFrag, { uSrc: { value: null }, uThreshold: { value: 1.1 } });
  const blur = mkPass(blurFrag, { uSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
  const comp = mkPass(compositeFrag, {
    uA: { value: rtA.texture }, uB: { value: rtB.texture }, uBloom: { value: bl1.texture }, uMixB: { value: 0 }, uFlash: { value: 0 },
    uExposure: { value: 1.0 }, uBloomK: { value: 0.55 }, uTime: { value: 0 }, uDim: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uGrain: { value: 0.035 },
  });

  let W = 0, H = 0;
  const resize = () => {
    W = innerWidth; H = innerHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    const pw = Math.floor(W * dpr), ph = Math.floor(H * dpr);
    rtA.setSize(pw, ph); rtB.setSize(pw, ph);
    bl1.setSize(Math.max(1, pw >> 2), Math.max(1, ph >> 2)); bl2.setSize(Math.max(1, pw >> 2), Math.max(1, ph >> 2));
    comp.m.uniforms.uRes.value.set(pw, ph);
    measure();
  };

  // ---- scroll director: map DOM sections to scene parameters
  const q = (s: string) => document.querySelector<HTMLElement>(s);
  const els = { descent: q('[data-scene="descent"]'), photo: q('[data-scene="photo"]'), lab: q('[data-scene="lab"]'), ascent: q('[data-scene="ascent"]') };
  const box = { descent: [0, 1], photo: [0, 1], lab: [0, 1], ascent: [0, 1] } as Record<keyof typeof els, number[]>;
  function measure() {
    (Object.keys(els) as (keyof typeof els)[]).forEach((k) => {
      const el = els[k]; if (!el) return;
      const r = el.getBoundingClientRect();
      box[k] = [r.top + scrollY, r.height];
    });
  }
  const prog = (k: keyof typeof els) => { const [t, h] = box[k]; return clamp01((scrollY - t) / Math.max(1, h - H)); };
  const enter = (k: keyof typeof els) => clamp01((scrollY + H - box[k][0]) / H);
  const exit = (k: keyof typeof els) => clamp01((scrollY + H - (box[k][0] + box[k][1])) / H);

  // ---- pointer (smoothed)
  let ptx = 0, pty = 0, px = 0, py = 0;
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { ptx = (e.clientX / W) * 2 - 1; pty = (e.clientY / H) * 2 - 1; } }, { passive: true });

  // ---- HUD
  const hud = {
    alt: q('[data-hud-alt]'), pos: q('[data-hud-pos]'), sun: q('[data-hud-sun]'), mode: q('[data-hud-mode]'), root: q('[data-hud]'),
  };
  const lang = document.documentElement.lang === 'fr' ? 'fr' : 'en';
  const fmt = (n: number, d = 0) => n.toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-GB', { maximumFractionDigits: d, minimumFractionDigits: d });
  const setSunLabel = (info: { date: Date; decl: number; lon: number }, live: boolean) => {
    if (!hud.sun) return;
    const d = info.date;
    const hh = String(d.getUTCHours()).padStart(2, '0'), mm = String(d.getUTCMinutes()).padStart(2, '0');
    const ns = info.decl >= 0 ? 'N' : 'S', ew = info.lon >= 0 ? 'E' : 'W';
    hud.sun.innerHTML = `${lang === 'fr' ? 'Soleil' : 'Sun'} <b>${hh}:${mm} UTC</b> · ${lang === 'fr' ? 'point subsolaire' : 'subsolar'} ${fmt(Math.abs(info.decl), 1)}°${ns} ${fmt(Math.abs(info.lon), 1)}°${ew}${live ? ` <span class="live">● ${lang === 'fr' ? 'temps réel' : 'live'}</span>` : ''}`;
  };
  setSunLabel(earth.setTime(null), false);
  const sunBtn = q('[data-sun-live]');
  let live = false;
  sunBtn?.addEventListener('click', () => {
    live = !live;
    sunBtn.setAttribute('aria-pressed', String(live));
    setSunLabel(earth.setTime(live ? new Date() : null), live);
  });

  // ---- atmospheric lab controls
  document.querySelectorAll<HTMLButtonElement>('[data-lab-mode]').forEach((b) => b.addEventListener('click', () => {
    photo.mode = +b.dataset.labMode!;
    document.querySelectorAll('[data-lab-mode]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    const desc = document.querySelectorAll<HTMLElement>('[data-lab-desc]');
    desc.forEach((d) => (d.hidden = d.dataset.labDesc !== b.dataset.labMode));
  }));
  const strength = q('[data-lab-strength]') as HTMLInputElement | null;
  const out = q('[data-lab-out]');
  strength?.addEventListener('input', () => { photo.strength = +strength.value / 100; if (out) out.textContent = `${strength.value}%`; });

  // ---- depth tags pinned to the reconstructed scene
  const tags = Array.from(document.querySelectorAll<HTMLElement>('[data-depth-tags] [data-uv]')).map((el) => {
    const [u, v, z] = el.dataset.uv!.split(',').map(Number);
    return { el, u, v, z };
  });
  const tagRoot = q('[data-depth-tags]');

  // ---- loading
  let started = false;
  const root = document.documentElement;
  let photoLoading: Promise<void> | null = null;
  const loadPhoto = () => (photoLoading ??= photo.load().then(() => { root.classList.add('photo-ready'); }).catch(() => {}));
  // if the reader scrolls toward the photograph before it is loaded, fetch it right away
  const ground = q('#ground');
  if (ground && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { loadPhoto(); io.disconnect(); } }, { rootMargin: '150% 0px' });
    io.observe(ground);
  }
  earth.load().then(async () => {
    canvas.classList.add('is-ready');
    root.classList.add('stage-ready');
    started = true;
    setTimeout(() => { canvas.style.transition = 'opacity .35s linear'; }, 1600);
    await loadPhoto();
    await earth.upgrade();
  }).catch(() => { root.classList.remove('has-webgl'); });

  addEventListener('resize', resize);
  new ResizeObserver(() => measure()).observe(document.body);
  resize();

  // ---- frame loop with adaptive resolution
  let last = performance.now(), acc = 0, frames = 0, hudT = 0, restFrames = 0, sm = { dP: 0, q: 0, lab: 0 };
  let visible = true;
  document.addEventListener('visibilitychange', () => { visible = !document.hidden; last = performance.now(); });

  const renderBloom = (src: THREE.WebGLRenderTarget) => {
    bright.m.uniforms.uSrc.value = src.texture;
    renderer.setRenderTarget(bl1); renderer.render(bright.s, orthoCam);
    for (let i = 0; i < 2; i++) {
      blur.m.uniforms.uSrc.value = bl1.texture; blur.m.uniforms.uDir.value.set((1 + i) / bl1.width, 0);
      renderer.setRenderTarget(bl2); renderer.render(blur.s, orthoCam);
      blur.m.uniforms.uSrc.value = bl2.texture; blur.m.uniforms.uDir.value.set(0, (1 + i) / bl1.height);
      renderer.setRenderTarget(bl1); renderer.render(blur.s, orthoCam);
    }
  };

  const loop = (now: number) => {
    requestAnimationFrame(loop);
    if (!visible || !started) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;

    // targets from scroll, eased for inertia
    const tP = prog('descent'), tQ = prog('photo');
    const labIn = smooth(0.15, 0.7, enter('lab'));
    const k = 1 - Math.exp(-dt * (reduced ? 30 : 6));
    sm.dP += (tP - sm.dP) * k; sm.q += (tQ - sm.q) * k; sm.lab += (labIn - sm.lab) * k;
    px += (ptx - px) * (1 - Math.exp(-dt * 3)); py += (pty - py) * (1 - Math.exp(-dt * 3));

    const pEnter = enter('photo');
    const flash = reduced ? 0 : smooth(0.86, 0.995, sm.dP) * (1 - smooth(0.5, 0.95, pEnter));
    let mixB = smooth(0.42, 0.52, pEnter);
    const labOut = exit('lab');
    mixB *= 1 - smooth(0.05, 0.7, labOut);
    const aIn = enter('ascent'), aP = prog('ascent');
    const inAscent = aIn > 0.001;
    const midFlow = labOut > 0.05 && !inAscent;
    // between the lab and the ascent the stage rests behind the content
    const veil = midFlow ? smooth(0.25, 0.85, labOut) : inAscent ? 1 - smooth(0.0, 0.55, aIn) : 0;
    canvas.style.opacity = String(1 - 0.9 * veil);
    if (hud.root) hud.root.style.opacity = String(Math.max(0, 1 - veil * 1.6));
    if (veil > 0.995) { restFrames++; if (restFrames > 3) return; } else restFrames = 0;
    const dim = 0;

    const aspect = W / H;
    // Earth scene: descent or ascent (the ascent starts low and climbs back to orbit)
    const needEarth = mixB < 0.999;
    if (needEarth && earth.ready) {
      if (inAscent) earth.update(dt, 1 - smooth(0.0, 0.95, aP * 1.15 + aIn * 0.2), 'ascent', px, py, aspect, reduced);
      else if (midFlow) earth.update(dt, 0.9, 'ascent', px, py, aspect, reduced);
      else earth.update(dt, sm.dP, 'descent', px, py, aspect, reduced);
      renderer.setRenderTarget(rtA); renderer.render(earth.scene, earth.camera);
    }
    const needPhoto = mixB > 0.001 && photo.ready;
    if (needPhoto) {
      photo.update(dt, sm.q, sm.lab, px, py, aspect, reduced);
      renderer.setRenderTarget(rtB); renderer.render(photo.scene, photo.camera);
    }
    if (tagRoot) {
      const op = needPhoto ? smooth(0.56, 0.62, sm.q) * (1 - smooth(0.9, 0.97, sm.q)) * (1 - sm.lab) * mixB : 0;
      tagRoot.style.opacity = op.toFixed(3);
      if (op > 0.001) for (const t of tags) {
        const r = photo.project(t.u, t.v, t.z, W, H);
        t.el.style.transform = `translate3d(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px, 0)`;
        t.el.style.visibility = r.ok ? 'visible' : 'hidden';
      }
    }
    renderBloom(needPhoto && mixB > 0.5 ? rtB : rtA);
    const cu = comp.m.uniforms;
    cu.uMixB.value = needPhoto ? mixB : 0;
    cu.uFlash.value = flash;
    cu.uDim.value = dim;
    cu.uTime.value = now / 1000;
    cu.uGrain.value = reduced ? 0.0 : 0.03;
    cu.uBloomK.value = needPhoto && mixB > 0.5 ? 0.25 : 0.6;
    renderer.setRenderTarget(null);
    renderer.render(comp.s, orthoCam);

    // HUD text (throttled)
    hudT += dt;
    if (hudT > 0.12) {
      hudT = 0;
      if (hud.alt && hud.pos) {
        if (mixB > 0.5) {
          hud.alt.innerHTML = lang === 'fr' ? `Profondeur <b>Z ∈ [2,2 ; 45] m</b> (estimation monoculaire)` : `Depth <b>Z ∈ [2.2, 45] m</b> (monocular estimate)`;
          hud.pos.innerHTML = lang === 'fr' ? `Couches <b>3</b> · relief <b>${fmt(photo.hud.amount * 100)} %</b>` : `Layers <b>3</b> · relief <b>${fmt(photo.hud.amount * 100)}%</b>`;
        } else {
          const h = earth.hud;
          hud.alt.innerHTML = `${lang === 'fr' ? 'Altitude' : 'Alt'} <b>${fmt(h.altKm)} km</b>`;
          hud.pos.innerHTML = `<b>${fmt(Math.abs(h.lat), 1)}°${h.lat >= 0 ? 'N' : 'S'} ${fmt(Math.abs(h.lon), 1)}°${h.lon >= 0 ? 'E' : 'W'}</b>`;
        }
      }
    }

    // adaptive resolution: keep frame time near the display budget
    acc += dt; frames++;
    if (acc > 1.5) {
      const ft = acc / frames;
      if (ft > 0.026 && dpr > 0.75) { dpr = Math.max(0.75, dpr * 0.8); resize(); }
      else if (ft < 0.0125 && dpr < Math.min(devicePixelRatio || 1, maxDpr)) { dpr = Math.min(maxDpr, devicePixelRatio || 1, dpr * 1.15); resize(); }
      acc = 0; frames = 0;
    }
  };
  requestAnimationFrame(loop);
}
