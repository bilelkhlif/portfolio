// Lid-driven cavity — a line-for-line JavaScript port of
// bilelkhlif/cfd-uav-aerodynamics/cfd_solver.py (projection method,
// explicit momentum + iterative pressure Poisson), running live.

export function initCavity(root: HTMLElement) {
  const canvas = root.querySelector('canvas') as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;
  const reSlider = root.querySelector<HTMLInputElement>('[data-re]')!;
  const reOut = root.querySelector<HTMLOutputElement>('[data-re-out]')!;
  const stepOut = root.querySelector<HTMLElement>('[data-step]')!;
  const keOut = root.querySelector<HTMLElement>('[data-ke]')!;
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-reset]')!;
  const playBtn = root.querySelector<HTMLButtonElement>('[data-play]')!;
  const spark = root.querySelector<HTMLCanvasElement>('[data-spark]')!;
  const sctx = spark.getContext('2d')!;
  const lang = document.documentElement.lang;

  const nx = 41, ny = 41, nit = 50, rho = 1, dt = 0.001, lid = 1;
  const dx = 2 / (nx - 1), dy = 2 / (ny - 1);
  const N = nx * ny;
  let u = new Float64Array(N), v = new Float64Array(N), p = new Float64Array(N);
  let un = new Float64Array(N), vn = new Float64Array(N), pn = new Float64Array(N);
  const b = new Float64Array(N);
  let nu = 0.1, step = 0;
  let energy: number[] = [];
  const I = (j: number, i: number) => j * nx + i; // j: row (y), i: column (x)

  function reset() {
    u.fill(0); v.fill(0); p.fill(0); step = 0; energy = [];
    for (let i = 0; i < nx; i++) u[I(ny - 1, i)] = lid;
    seedParticles();
  }

  function solveStep() {
    un.set(u); vn.set(v);
    // build_up_b
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const dudx = (un[I(j, i + 1)] - un[I(j, i - 1)]) / (2 * dx);
      const dvdy = (vn[I(j + 1, i)] - vn[I(j - 1, i)]) / (2 * dy);
      const dudy = (un[I(j + 1, i)] - un[I(j - 1, i)]) / (2 * dy);
      const dvdx = (vn[I(j, i + 1)] - vn[I(j, i - 1)]) / (2 * dx);
      b[I(j, i)] = rho * ((1 / dt) * (dudx + dvdy) - dudx * dudx - 2 * dudy * dvdx - dvdy * dvdy);
    }
    // pressure_poisson
    const dx2 = dx * dx, dy2 = dy * dy, den = 2 * (dx2 + dy2);
    for (let it = 0; it < nit; it++) {
      pn.set(p);
      for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
        p[I(j, i)] = ((pn[I(j, i + 1)] + pn[I(j, i - 1)]) * dy2 + (pn[I(j + 1, i)] + pn[I(j - 1, i)]) * dx2) / den - (dx2 * dy2) / den * b[I(j, i)];
      }
      for (let j = 0; j < ny; j++) { p[I(j, nx - 1)] = p[I(j, nx - 2)]; p[I(j, 0)] = p[I(j, 1)]; }
      for (let i = 0; i < nx; i++) { p[I(0, i)] = p[I(1, i)]; p[I(ny - 1, i)] = 0; }
    }
    // momentum
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = I(j, i);
      u[k] = un[k] - un[k] * dt / dx * (un[k] - un[I(j, i - 1)]) - vn[k] * dt / dy * (un[k] - un[I(j - 1, i)])
        - dt / (2 * rho * dx) * (p[I(j, i + 1)] - p[I(j, i - 1)])
        + nu * (dt / dx2 * (un[I(j, i + 1)] - 2 * un[k] + un[I(j, i - 1)]) + dt / dy2 * (un[I(j + 1, i)] - 2 * un[k] + un[I(j - 1, i)]));
      v[k] = vn[k] - un[k] * dt / dx * (vn[k] - vn[I(j, i - 1)]) - vn[k] * dt / dy * (vn[k] - vn[I(j - 1, i)])
        - dt / (2 * rho * dy) * (p[I(j + 1, i)] - p[I(j - 1, i)])
        + nu * (dt / dx2 * (vn[I(j, i + 1)] - 2 * vn[k] + vn[I(j, i - 1)]) + dt / dy2 * (vn[I(j + 1, i)] - 2 * vn[k] + vn[I(j - 1, i)]));
    }
    for (let i = 0; i < nx; i++) { u[I(0, i)] = 0; v[I(0, i)] = 0; v[I(ny - 1, i)] = 0; }
    for (let j = 0; j < ny; j++) { u[I(j, 0)] = 0; u[I(j, nx - 1)] = 0; v[I(j, 0)] = 0; v[I(j, nx - 1)] = 0; }
    for (let i = 0; i < nx; i++) u[I(ny - 1, i)] = lid;
    let ke = 0; for (let k = 0; k < N; k++) ke += u[k] * u[k] + v[k] * v[k];
    energy.push(ke / N);
    step++;
  }

  // bilinear sample of the velocity field at domain coords (x,y) in [0,2]
  function sample(f: Float64Array, x: number, y: number) {
    const gx = Math.min(nx - 1.001, Math.max(0, x / dx)), gy = Math.min(ny - 1.001, Math.max(0, y / dy));
    const i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j;
    return (f[I(j, i)] * (1 - fx) + f[I(j, i + 1)] * fx) * (1 - fy) + (f[I(j + 1, i)] * (1 - fx) + f[I(j + 1, i + 1)] * fx) * fy;
  }

  // particles for visualisation only (advected with the solved field)
  const NP = 1400;
  const px = new Float32Array(NP), py = new Float32Array(NP), age = new Float32Array(NP);
  function seedParticles() { for (let k = 0; k < NP; k++) { px[k] = 0.04 + Math.random() * 1.92; py[k] = 0.04 + Math.random() * 1.92; age[k] = Math.random() * 200; } }

  const img = new ImageData(nx, ny);
  const field = document.createElement('canvas'); field.width = nx; field.height = ny;
  const fctx = field.getContext('2d')!;
  function colormap(t: number): [number, number, number] {
    // dark navy -> sky -> warm white (sequential, single family)
    t = Math.min(1, Math.max(0, t));
    const a = [8, 12, 24], m = [36, 112, 205], e = [214, 236, 255];
    const s = t < 0.6 ? t / 0.6 : (t - 0.6) / 0.4;
    const c0 = t < 0.6 ? a : m, c1 = t < 0.6 ? m : e;
    return [c0[0] + (c1[0] - c0[0]) * s, c0[1] + (c1[1] - c0[1]) * s, c0[2] + (c1[2] - c0[2]) * s];
  }

  function draw() {
    const W = canvas.width, H = canvas.height;
    // normalise by the interior maximum (the lid row would otherwise saturate the scale)
    let vmax = 1e-6;
    for (let j = 1; j < ny - 2; j++) for (let i = 1; i < nx - 1; i++) { const k = I(j, i); vmax = Math.max(vmax, Math.hypot(u[k], v[k])); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = I(j, i); const s = Math.min(1, Math.hypot(u[k], v[k]) / vmax);
      const [r, g, bb] = colormap(Math.pow(s, 0.75));
      const o = ((ny - 1 - j) * nx + i) * 4; // flip: lid at the top
      img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = bb; img.data[o + 3] = 255;
    }
    fctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 1;
    ctx.drawImage(field, 0, 0, W, H);
    // particles
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    const sx = W / 2, sy = H / 2;
    for (let k = 0; k < NP; k++) {
      const uu = sample(u, px[k], py[k]), vv = sample(v, px[k], py[k]);
      px[k] += uu * 0.012; py[k] += vv * 0.012; age[k] += 1;
      if (px[k] < 0.02 || px[k] > 1.98 || py[k] < 0.02 || py[k] > 1.98 || age[k] > 260) { px[k] = 0.04 + Math.random() * 1.92; py[k] = 0.04 + Math.random() * 1.92; age[k] = 0; }
      const a = Math.min(1, age[k] / 30) * Math.min(1, (260 - age[k]) / 30);
      ctx.globalAlpha = a * 0.8;
      ctx.fillRect(px[k] * sx, H - py[k] * sy, 1.6 * devicePixelRatio, 1.6 * devicePixelRatio);
    }
    ctx.globalAlpha = 1;
    // lid indicator
    ctx.fillStyle = '#ffb45e'; ctx.fillRect(0, 0, W, 3 * devicePixelRatio);
    // sparkline of mean kinetic energy
    const sw = spark.width, sh = spark.height;
    sctx.clearRect(0, 0, sw, sh);
    if (energy.length > 1) {
      const emax = Math.max(...energy) * 1.05;
      sctx.strokeStyle = '#338ced'; sctx.lineWidth = 2 * devicePixelRatio; sctx.beginPath();
      const n = energy.length, len = Math.max(n, 600);
      for (let k = 0; k < n; k++) { const X = (k / len) * sw, Y = sh - (energy[k] / emax) * (sh - 4) - 2; k ? sctx.lineTo(X, Y) : sctx.moveTo(X, Y); }
      sctx.stroke();
    }
    stepOut.textContent = String(step);
    keOut.textContent = energy.length ? energy[energy.length - 1].toFixed(5) : '—';
  }

  function size() {
    const r = canvas.getBoundingClientRect();
    canvas.width = Math.round(r.width * devicePixelRatio); canvas.height = Math.round(r.width * devicePixelRatio);
    const s = spark.getBoundingClientRect();
    spark.width = Math.round(s.width * devicePixelRatio); spark.height = Math.round(s.height * devicePixelRatio);
  }

  const setRe = () => { const Re = +reSlider.value; nu = 2 / Re; reOut.textContent = String(Re); };
  reSlider.addEventListener('input', setRe);
  resetBtn.addEventListener('click', () => { reset(); draw(); });
  let running = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const label = () => { playBtn.textContent = running ? (lang === 'fr' ? 'Pause' : 'Pause') : (lang === 'fr' ? 'Lancer' : 'Run'); playBtn.setAttribute('aria-pressed', String(!running)); };
  playBtn.addEventListener('click', () => { running = !running; label(); });
  label();

  let inView = false, sized = false;
  // size lazily: measuring at start-up would force a layout of the whole page before first paint
  new IntersectionObserver((e) => {
    inView = e[0].isIntersecting;
    if (inView && !sized) { sized = true; size(); draw(); }
  }, { rootMargin: '300px' }).observe(root);
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = window.setTimeout(() => { size(); draw(); }, 150); });
  setRe(); reset();
  // main-thread budget adapts to the observed frame interval so scrolling never stutters
  let budget = 4, lastT = performance.now();
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    const frame = now - lastT; lastT = now;
    if (!inView || !running || document.hidden) return;
    if (frame > 24) budget = Math.max(1.2, budget * 0.8); else if (frame < 17.5) budget = Math.min(5, budget + 0.1);
    const t0 = performance.now();
    let n = 0;
    while (n < 10 && (n === 0 || performance.now() - t0 < budget)) { solveStep(); n++; }
    draw();
  };
  requestAnimationFrame(loop);
}
