import * as THREE from 'three';
import { EarthScene, type Tier, type Composition } from './earth';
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
    renderer = String(gl.getParameter(gl.RENDERER) || '');
    // Chromium masks RENDERER ("WebKit WebGL"); only then ask the (deprecated in Firefox) debug extension
    if (/^webkit webgl$/i.test(renderer) || !renderer) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
    }
  } catch { /* ignore */ }
  const weakGpu = /swiftshader|llvmpipe|software|mali-4|adreno \(tm\) 3|powervr sgx/i.test(renderer);
  if (weakGpu || mem <= 2 || cores <= 2) return 0;
  if (small || mem <= 4 || /intel|mali|adreno|apple gpu/i.test(renderer)) return 1;
  return 2;
}

/** Fall back to the pre-rendered stills without changing the page layout. */
export function goStatic(reason: string) {
  const root = document.documentElement;
  root.classList.add('stage-static');
  // decided at start-up: also drop the long cinematic scroll ranges (no visual left to fill them);
  // a mid-session slowdown keeps the layout so the reader's position does not jump
  if (reason !== 'slow') root.classList.add('stage-compact');
  root.dataset.static = reason;
}

const yieldTask = () => new Promise<void>((r) => {
  const sch = (globalThis as any).scheduler;
  if (sch?.yield) sch.yield().then(r); else setTimeout(r, 0);
});

export async function startExperience() {
  const canvas = document.getElementById('stage') as HTMLCanvasElement | null;
  if (!canvas) return;
  const reducedMq = matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = reducedMq.matches;
  reducedMq.addEventListener?.('change', (e) => (reduced = e.matches));

  let renderer: THREE.WebGLRenderer;
  try {
    // create the context ourselves first: a refused context then degrades silently instead of throwing in three.js
    const attrs: WebGLContextAttributes = { antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: true };
    const context = canvas.getContext('webgl2', attrs);
    if (!context) throw new Error('no webgl2');
    renderer = new THREE.WebGLRenderer({ canvas, context, ...attrs });
  } catch {
    goStatic('nogl');   // WebGL exposed but unusable (blocklisted GPU, disabled 3D APIs): keep layout, show stills
    return;
  }
  await yieldTask();
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const root = document.documentElement;
  const tier = pickTier(gl);
  root.dataset.tier = String(tier);
  // Software / very weak GPUs: keep the pre-rendered stills, skip real-time rendering entirely
  if (tier === 0 && !/[?&]gl=force/.test(location.search)) { goStatic('tier'); renderer.dispose(); return; }
  const maxDpr = tier === 2 ? 2 : 1.5;
  // drawing-buffer pixel budget per frame (protects 4K/5K screens and phones with DPR 3)
  const budget = tier === 2 ? 3.7e6 : 2.0e6;
  const capDpr = (w: number, h: number, want: number) => Math.max(0.5, Math.min(want, Math.sqrt(budget / Math.max(1, w * h))));
  let dpr = capDpr(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, maxDpr));
  const floatRT = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const maxSamples = (gl.getParameter(gl.MAX_SAMPLES) as number) || 0;
  // MSAA only on high-tier GPUs and only 2x: the main cost driver of GPU memory at high DPR
  const samples = !floatRT || tier < 2 ? 0 : Math.min(maxSamples, 2);
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // composite shader encodes sRGB itself
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 1);
  renderer.autoClear = true;

  const earth = new EarthScene(renderer, tier);
  // the photograph's geometry (~120k vertices) is built later, when its textures are fetched
  let photo: PhotoScene | null = null;
  const lab = { mode: 1, strength: 0.55 };
  await yieldTask();

  // ---- render targets
  // HDR targets when the GPU can render to half floats; otherwise 8-bit (bloom threshold lowered)
  const rtType = floatRT ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const rtOpts = { type: rtType, depthBuffer: true, samples };
  // one scene target shared by the Earth and the photograph (they never need to be blended:
  // the switch happens under the white cloud flash or a short dip to black)
  const rtA = new THREE.WebGLRenderTarget(2, 2, rtOpts);
  const rtB = rtA;
  const bl1 = new THREE.WebGLRenderTarget(2, 2, { type: rtType, depthBuffer: false });
  const bl2 = new THREE.WebGLRenderTarget(2, 2, { type: rtType, depthBuffer: false });
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const mkPass = (frag: string, uniforms: Record<string, THREE.IUniform>) => {
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: quadVert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    const s = new THREE.Scene(); const mesh = new THREE.Mesh(quadGeo, m); mesh.frustumCulled = false; s.add(mesh);
    return { m, s };
  };
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bright = mkPass(brightFrag, { uSrc: { value: null }, uThreshold: { value: floatRT ? 1.1 : 0.82 } });
  const blur = mkPass(blurFrag, { uSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
  const comp = mkPass(compositeFrag, {
    uA: { value: rtA.texture }, uB: { value: rtB.texture }, uBloom: { value: bl1.texture }, uMixB: { value: 0 }, uFlash: { value: 0 },
    uExposure: { value: 1.0 }, uBloomK: { value: 0.55 }, uTime: { value: 0 }, uDim: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uGrain: { value: 0.035 },
  });

  // W,H: size of the GPU buffers / camera aspect. VH: live viewport height for scroll maths.
  let W = 0, H = 0, VH = innerHeight;
  const resize = (force = false) => {
    VH = innerHeight;
    const nw = innerWidth, nh = innerHeight;
    const heightOnly = nw === W && Math.abs(nh - H) < Math.max(140, H * 0.2);
    if (!force && heightOnly && W) { measure(); return; }  // address bar show/hide: keep buffers, CSS stretches slightly
    W = nw; H = nh;
    dpr = capDpr(W, H, dpr);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    const pw = Math.max(1, Math.floor(W * dpr)), ph = Math.max(1, Math.floor(H * dpr));
    rtA.setSize(pw, ph);
    bl1.setSize(Math.max(1, pw >> 2), Math.max(1, ph >> 2)); bl2.setSize(Math.max(1, pw >> 2), Math.max(1, ph >> 2));
    comp.m.uniforms.uRes.value.set(pw, ph);
    measure();
  };
  let resizeTimer = 0;
  const onResize = () => { clearTimeout(resizeTimer); resizeTimer = window.setTimeout(() => resize(), 120); VH = innerHeight; };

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
    measureLayout();
  }
  // ---- text-aware composition: where the copy is, the scenes are not
  // measured from the actual rendered text (line boxes, not containers), on resize, font load and reflow
  const layout = { portrait: false, heroRight: 0, heroBottomDoc: 0, stepsRight: 0, groundRight: 0, labRight: 0, contactRight: 0, contactBottomDoc: 0, gap: 32,
    stepBoxes: [] as { top: number; bottom: number; right: number }[], cardBoxes: [] as { top: number; bottom: number }[] };
  const textRight = (els: Element[], boxes = false) => {
    let r = 0;
    for (const el of els) {
      if (!(el as HTMLElement).offsetParent && getComputedStyle(el).position !== 'fixed') continue;
      if (boxes) { const b = el.getBoundingClientRect(); if (b.width) r = Math.max(r, b.right); continue; }
      const rg = document.createRange(); rg.selectNodeContents(el);
      for (const rr of Array.from(rg.getClientRects())) if (rr.width) r = Math.max(r, rr.right);
    }
    return r;
  };
  const bottomDoc = (els: Element[]) => els.reduce((m, el) => { const b = el.getBoundingClientRect(); return b.height ? Math.max(m, b.bottom + scrollY) : m; }, 0);
  function measureLayout() {
    const qa = (sel: string) => Array.from(document.querySelectorAll(sel));
    layout.portrait = innerWidth / innerHeight < 0.9;
    layout.gap = Math.max(28, innerWidth * 0.028);
    const heroText = qa('.hero__inner > p, .hero__inner > h1');
    const heroBtns = qa('.hero__ctas .btn');
    layout.heroRight = Math.max(textRight(heroText), textRight(heroBtns, true));
    layout.heroBottomDoc = bottomDoc([...heroText, ...heroBtns]);
    layout.stepsRight = textRight(qa('.steps--orbit .panel'), true);
    layout.cardBoxes = qa('.experience .panel').map((el) => { const b = el.getBoundingClientRect(); return { top: b.top + scrollY, bottom: b.bottom + scrollY }; });
    layout.stepBoxes = qa('.steps--orbit .panel').map((el) => { const b = el.getBoundingClientRect(); return { top: b.top + scrollY, bottom: b.bottom + scrollY, right: b.right }; });
    layout.groundRight = textRight(qa('.steps--ground .panel'), true);
    layout.labRight = textRight(qa('#lab .panel'), true);
    layout.contactRight = textRight(qa('#contact .panel'), true);
    layout.contactBottomDoc = bottomDoc(qa('#contact .panel'));
  }
  // portrait screens: the free band between the nav and the docked card (or below the lab card)
  const navEl = q('[data-nav]');
  const orbitCards = Array.from(document.querySelectorAll('.steps--orbit .panel'));
  const groundCards = Array.from(document.querySelectorAll('.steps--ground .panel'));
  const labCard = q('#lab .panel');
  const band = (cards: Element[], below?: Element | null) => {
    let top = (navEl?.getBoundingClientRect().bottom ?? 60) + 8, bottom = VH - 10;
    // cards in the lower part bound the band from below; cards in the upper part (e.g. the lab card) from above
    for (const el of [...cards, ...(below ? [below] : [])]) {
      if (+getComputedStyle(el).opacity < 0.3) continue;      // an exiting card is fading out
      const r = el.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= VH) continue;
      if (r.top > VH * 0.3) bottom = Math.min(bottom, r.top - 12);
      else top = Math.max(top, r.bottom + 10);
    }
    return { top, bottom: Math.max(top + VH * 0.25, bottom) };
  };
  const regionSm = { top: -1, bottom: -1 };
  const smoothBand = (b: { top: number; bottom: number }, dt: number) => {
    const k = regionSm.top < 0 ? 1 : 1 - Math.exp(-dt * 6);
    regionSm.top += (b.top - regionSm.top) * k; regionSm.bottom += (b.bottom - regionSm.bottom) * k;
    return { top: regionSm.top, bottom: regionSm.bottom };
  };

  // the reserved text column follows what is actually on screen (smoothed so the globe glides, never jumps)
  let edgeSmooth = -1;
  const compFor = (phase: 'descent' | 'ascent', dt = 1): Composition => {
    if (layout.portrait) {
      let target: number;
      if (phase === 'ascent') target = Math.max(VH * 0.36, layout.contactBottomDoc - scrollY + layout.gap);
      else if (layout.heroBottomDoc - scrollY > 0) target = Math.max(VH * 0.36, layout.heroBottomDoc - scrollY + layout.gap);
      else { const b = band(orbitCards); target = b.top + (b.bottom - b.top) * 0.28; }   // the planet's cap fills the band above the card
      // the planet rises as the copy scrolls away; on short screens it waits below the fold
      edgeSmooth = edgeSmooth < 0 ? target : edgeSmooth + (target - edgeSmooth) * (1 - Math.exp(-dt * 6));
      return { layout: 'bottom', edge: edgeSmooth };
    }
    let right: number;
    if (phase === 'ascent') right = layout.contactRight;
    else {
      const heroVisible = layout.heroBottomDoc - scrollY > 0;
      right = heroVisible ? layout.heroRight : 0;
      for (const b of layout.stepBoxes) if (b.bottom - scrollY > 0 && b.top - scrollY < VH) right = Math.max(right, b.right);
      // panels have their own background: if they leave no room, the planet may pass behind them
      if (innerWidth - right - layout.gap < innerWidth * 0.2) right = heroVisible ? layout.heroRight : innerWidth * 0.55;
      if (!right) right = layout.heroRight;
    }
    const target = right + layout.gap;
    edgeSmooth = edgeSmooth < 0 ? target : edgeSmooth + (target - edgeSmooth) * (1 - Math.exp(-dt * 5));
    return { layout: 'side', edge: edgeSmooth };
  };

  const prog = (k: keyof typeof els) => { const [t, h] = box[k]; return clamp01((scrollY - t) / Math.max(1, h - VH)); };
  const enter = (k: keyof typeof els) => clamp01((scrollY + VH - box[k][0]) / VH);
  const exit = (k: keyof typeof els) => clamp01((scrollY + VH - (box[k][0] + box[k][1])) / VH);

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
    lab.mode = +b.dataset.labMode!; if (photo) photo.mode = lab.mode;
    document.querySelectorAll('[data-lab-mode]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    const desc = document.querySelectorAll<HTMLElement>('[data-lab-desc]');
    desc.forEach((d) => (d.hidden = d.dataset.labDesc !== b.dataset.labMode));
  }));
  const strength = q('[data-lab-strength]') as HTMLInputElement | null;
  const out = q('[data-lab-out]');
  strength?.addEventListener('input', () => { lab.strength = +strength.value / 100; if (photo) photo.strength = lab.strength; if (out) out.textContent = `${strength.value}%`; });

  // ---- depth tags pinned to the reconstructed scene
  const tags = Array.from(document.querySelectorAll<HTMLElement>('[data-depth-tags] [data-uv]')).map((el) => {
    const [u, v, z] = el.dataset.uv!.split(',').map(Number);
    return { el, u, v, z };
  });
  const tagRoot = q('[data-depth-tags]');

  // ---- loading
  let started = false;
  let photoLoading: Promise<void> | null = null;
  const loadPhoto = () => (photoLoading ??= (async () => {
    await yieldTask();
    const p = new PhotoScene(renderer, tier);
    p.mode = lab.mode; p.strength = lab.strength;
    await p.load();
    photo = p;
    root.classList.add('photo-ready');
  })().catch(() => {}));
  // if the reader scrolls toward the photograph before it is loaded, fetch it right away
  const ground = q('#ground');
  if (ground && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { loadPhoto(); io.disconnect(); } }, { rootMargin: '250% 0px' });
    io.observe(ground);
  }
  earth.load().then(async () => {
    // compile the Earth programs before revealing the canvas (parallel compile where supported)
    measureLayout();
    earth.update(0, 0, 'descent', 0, 0, innerWidth, innerHeight, compFor('descent'), reduced);
    try { await (renderer as any).compileAsync?.(earth.scene, earth.camera); } catch { /* first draw compiles */ }
    canvas.classList.add('is-ready');
    root.classList.add('stage-ready');
    started = true;
    setTimeout(() => { canvas.style.transition = 'opacity .35s linear'; }, 1600);
    // desktops warm the photograph right away; touch devices fetch it only as the reader approaches it
    if (!matchMedia('(pointer: coarse)').matches) await loadPhoto();
    await earth.upgrade();
  }).catch(() => goStatic('assets'));

  addEventListener('resize', onResize);
  addEventListener('orientationchange', () => window.setTimeout(() => resize(true), 250));
  new ResizeObserver(() => measure()).observe(document.body);
  document.fonts?.ready.then(() => measure());
  const stageInfo = { scene: 'none', veil: 0, frames: 0, resting: false };
  (window as any).__stage = { earth, layout, info: stageInfo, get photo() { return photo; } };   // inspection hook for visual tests
  resize(true);

  // ---- WebGL context loss: show the stills, resume when the context comes back
  let lost = false;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; root.classList.add('stage-lost'); }, false);
  canvas.addEventListener('webglcontextrestored', () => { lost = false; root.classList.remove('stage-lost'); resize(true); }, false);

  // ---- frame loop with adaptive resolution
  let last = performance.now(), acc = 0, frames = 0, hudT = 0, restFrames = 0, slowChecks = 0, first = true;
  const sm = { dP: 0, q: 0, lab: 0 };
  let stopped = false;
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
    if (stopped) return;
    requestAnimationFrame(loop);
    if (!visible || !started || lost) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;

    // targets from scroll, eased for inertia (no easing on the first frame: deep links and reloads start in place)
    const tP = prog('descent'), tQ = prog('photo');
    const labIn = smooth(0.15, 0.7, enter('lab'));
    if (first) { sm.dP = tP; sm.q = tQ; sm.lab = labIn; first = false; }
    const k = 1 - Math.exp(-dt * (reduced ? 30 : 6));
    sm.dP += (tP - sm.dP) * k; sm.q += (tQ - sm.q) * k; sm.lab += (labIn - sm.lab) * k;
    px += (ptx - px) * (1 - Math.exp(-dt * 3)); py += (pty - py) * (1 - Math.exp(-dt * 3));

    const pEnter = enter('photo');
    // a short, soft cloud passage (never pure white) that hides the switch to the photograph
    const flash = reduced ? 0 : 0.82 * smooth(0.9, 0.99, sm.dP) * (1 - smooth(0.16, 0.44, pEnter));
    let mixB = smooth(0.08, 0.14, pEnter);
    const labOut = exit('lab');
    mixB *= 1 - smooth(0.05, 0.7, labOut);
    const aIn = enter('ascent'), aP = prog('ascent');
    const inAscent = aIn > 0.001;
    const midFlow = labOut > 0.05 && !inAscent;
    // between the lab and the ascent the stage rests behind the content
    const veil = midFlow ? smooth(0.25, 0.85, labOut) : inAscent ? 1 - smooth(0.0, 0.55, aIn) : 0;
    canvas.style.opacity = String(1 - 0.9 * veil);
    // the HUD yields whenever the hero copy reaches the bottom strip it occupies
    const strip = scrollY + VH - 64;
    const heroLow = !layout.portrait && (layout.heroBottomDoc - scrollY > VH - 64 || layout.cardBoxes.some((b) => b.bottom > strip && b.top < scrollY + VH));
    if (hud.root) hud.root.style.opacity = heroLow ? '0' : String(Math.max(0, 1 - veil * 1.6));
    if (veil > 0.995) { restFrames++; if (restFrames > 3) { acc = 0; frames = 0; stageInfo.resting = true; return; } } else restFrames = 0;
    stageInfo.resting = false; stageInfo.frames++;
    const dim = 0;

    const aspect = W / H;
    // exactly one scene is rendered per frame
    const showPhoto = !!photo?.ready && mixB >= 0.5;
    const flashing = flash > 0.05;
    const dip = flashing ? 0 : 1 - Math.min(1, Math.abs(mixB - 0.5) * 4);   // dip to black around a switch
    const needPhoto = showPhoto;
    stageInfo.scene = showPhoto ? 'photo' : earth.ready ? 'earth' : 'none';
    stageInfo.veil = veil;
    if (showPhoto && photo) {
      // keep the photograph clear of the text column (desktop); portrait layouts put panels over it
      const safeLeft = layout.portrait ? 0 : (sm.lab > 0.5 ? layout.labRight : layout.groundRight) + layout.gap;
      // the framing eases toward the free band; the visible area is clipped to the band as it is right now,
      // so a card moving in (fast scroll, slow device) never shows the photograph through it
      const rawBand = layout.portrait ? band(groundCards, labCard) : undefined;
      const region = rawBand ? smoothBand(rawBand, dt) : undefined;
      photo.update(dt, sm.q, sm.lab, px, py, aspect, reduced, safeLeft, W, H, region, rawBand);
      renderer.setRenderTarget(rtA); renderer.render(photo.scene, photo.camera);
    } else if (earth.ready) {
      if (inAscent) earth.update(dt, 1 - smooth(0.0, 0.95, aP * 1.15 + aIn * 0.2), 'ascent', px, py, W, H, compFor('ascent', dt), reduced);
      else if (midFlow) earth.update(dt, 0.9, 'ascent', px, py, W, H, compFor('ascent'), reduced);
      else earth.update(dt, sm.dP, 'descent', px, py, W, H, compFor('descent', dt), reduced);
      renderer.setRenderTarget(rtA); renderer.render(earth.scene, earth.camera);
    }
    if (tagRoot) {
      // readings need room: compact labels on small photo windows, none when the window is tiny
      const fw = photo ? photo.frame.right - photo.frame.left : 0;
      const op = needPhoto && fw >= 180 ? smooth(0.56, 0.62, sm.q) * (1 - smooth(0.9, 0.97, sm.q)) * (1 - sm.lab) * mixB : 0;
      tagRoot.style.opacity = op.toFixed(3);
      tagRoot.classList.toggle('compact', fw < 300);
      if (op > 0.001) for (const t of tags) {
        const r = photo!.project(t.u, t.v, t.z, W, H);
        t.el.style.transform = `translate3d(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px, 0)`;
        t.el.classList.toggle('flip', r.x > W - Math.min(190, W * 0.45));   // keep the label on screen
        t.el.style.visibility = r.ok ? 'visible' : 'hidden';
      }
    }
    renderBloom(rtA);
    const cu = comp.m.uniforms;
    cu.uMixB.value = 0;
    cu.uFlash.value = flash;
    cu.uDim.value = Math.max(dim, dip * (inAscent || midFlow || mixB > 0.02 ? 1 : 0));
    cu.uTime.value = now / 1000;
    cu.uGrain.value = reduced ? 0.0 : 0.03;
    cu.uBloomK.value = showPhoto ? 0.25 : 0.6;
    renderer.setRenderTarget(null);
    renderer.render(comp.s, orthoCam);

    // HUD text (throttled)
    hudT += dt;
    if (hudT > 0.12) {
      hudT = 0;
      if (hud.alt && hud.pos) {
        if (mixB > 0.5) {
          hud.alt.innerHTML = lang === 'fr' ? `Profondeur <b>Z ∈ [2,2 ; 45] m</b> (estimation monoculaire)` : `Depth <b>Z ∈ [2.2, 45] m</b> (monocular estimate)`;
          const amt = photo?.hud.amount ?? 0;
          hud.pos.innerHTML = lang === 'fr' ? `Couches <b>3</b> · relief <b>${fmt(amt * 100)} %</b>` : `Layers <b>3</b> · relief <b>${fmt(amt * 100)}%</b>`;
        } else {
          const h = earth.hud;
          hud.alt.innerHTML = `${lang === 'fr' ? 'Altitude' : 'Alt'} <b>${fmt(h.altKm)} km</b>`;
          hud.pos.innerHTML = `<b>${fmt(Math.abs(h.lat), 1)}°${h.lat >= 0 ? 'N' : 'S'} ${fmt(Math.abs(h.lon), 1)}°${h.lon >= 0 ? 'E' : 'W'}</b>`;
        }
      }
    }

    // adaptive resolution from observed frame time; persistent slowness at the floor -> static stills
    acc += dt; frames++;
    if (acc > 1.5) {
      const ft = acc / frames;
      const ceiling = capDpr(W, H, Math.min(devicePixelRatio || 1, maxDpr));
      if (ft > 0.026 && dpr > 0.6) { dpr = Math.max(0.6, dpr * 0.8); resize(true); }
      else if (ft < 0.0125 && dpr < ceiling) { dpr = Math.min(ceiling, dpr * 1.15); resize(true); }
      slowChecks = ft > 0.055 && dpr <= 0.61 ? slowChecks + 1 : 0;
      if (slowChecks >= 3) { stopped = true; goStatic('slow'); }
      acc = 0; frames = 0;
    }
  };
  requestAnimationFrame(loop);
}
