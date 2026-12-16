// Transient conduction through a four-layer wall — a JavaScript port of
// bilelkhlif/building-thermal-modeling/thermal_solver.py (explicit finite
// volumes, harmonic-mean face conductivity, Robin boundaries, diurnal forcing).

type Layer = [string, number, number, number, number]; // name, thickness m, k, rho, cp

export function simulate(layers: Layer[], opts = { nodesPerCm: 2, days: 4, dt: 5, tIn: 21, tMean: 5, tAmp: 8, hOut: 25, hIn: 8 }) {
  const total = layers.reduce((s, l) => s + l[1], 0);
  const n = Math.max(Math.round(total * 100 * opts.nodesPerCm), layers.length * 4);
  const dx = total / n;
  const k = new Float64Array(n), rho = new Float64Array(n), cp = new Float64Array(n);
  let pos = 0, idx = 0;
  layers.forEach((l, li) => {
    pos += l[1];
    let end = li === layers.length - 1 ? n : Math.round(pos / dx);
    end = Math.max(end, idx + 1);
    for (let i = idx; i < end; i++) { k[i] = l[2]; rho[i] = l[3]; cp[i] = l[4]; }
    idx = end;
  });
  const kf = new Float64Array(n - 1);
  for (let i = 0; i < n - 1; i++) kf[i] = (2 * k[i] * k[i + 1]) / (k[i] + k[i + 1]);
  let amax = 0; for (let i = 0; i < n; i++) amax = Math.max(amax, k[i] / (rho[i] * cp[i]));
  let dt = opts.dt; const dtMax = (0.4 * dx * dx) / amax; if (dt > dtMax) dt = dtMax * 0.9;
  const steps = Math.floor((opts.days * 86400) / dt);
  let T = new Float64Array(n).fill(opts.tIn), Tn = new Float64Array(n);
  const sampleEvery = Math.max(1, Math.round(900 / dt));
  const field: Float32Array[] = [], flux: number[] = [], tout: number[] = [], hours: number[] = [];
  const fluxAll = new Float64Array(steps), toutAll = new Float64Array(steps);
  for (let s = 0; s < steps; s++) {
    const t = s * dt;
    const to = opts.tMean + opts.tAmp * Math.sin((2 * Math.PI * t) / 86400 - Math.PI / 2);
    Tn.set(T);
    for (let i = 1; i < n - 1; i++) {
      const ql = (kf[i - 1] * (T[i] - T[i - 1])) / dx, qr = (kf[i] * (T[i + 1] - T[i])) / dx;
      Tn[i] = T[i] + (dt / (rho[i] * cp[i] * dx)) * (qr - ql);
    }
    Tn[0] = T[0] + (dt / ((rho[0] * cp[0] * dx) / 2)) * ((kf[0] * (T[1] - T[0])) / dx + opts.hOut * (to - T[0]));
    Tn[n - 1] = T[n - 1] + (dt / ((rho[n - 1] * cp[n - 1] * dx) / 2)) * (opts.hIn * (opts.tIn - T[n - 1]) + (kf[n - 2] * (T[n - 2] - T[n - 1])) / dx);
    const sw = T; T = Tn; Tn = sw;
    const q = opts.hIn * (T[n - 1] - opts.tIn);
    fluxAll[s] = q; toutAll[s] = to;
    if (s % sampleEvery === 0) { field.push(Float32Array.from(T)); flux.push(q); tout.push(to); hours.push(t / 3600); }
  }
  // metrics on the last simulated day (same definitions as the repository)
  const perDay = Math.floor(86400 / dt);
  let fmax = -Infinity, fmin = Infinity, pk = 0, opk = 0, omax = -Infinity;
  for (let s = steps - perDay, j = 0; s < steps; s++, j++) {
    if (fluxAll[s] > fmax) { fmax = fluxAll[s]; pk = j; }
    if (fluxAll[s] < fmin) fmin = fluxAll[s];
    if (toutAll[s] > omax) { omax = toutAll[s]; opk = j; }
  }
  const amp = (fmax - fmin) / 2;
  const lag = ((((pk - opk) * dt) / 3600) % 24 + 24) % 24;
  // drift check: if the flux peak sits at the window edge, the wall has not reached a periodic regime
  const periodic = pk > perDay * 0.02 && pk < perDay * 0.98;
  return { n, dx, dt, steps, field, flux, tout, hours, amp, lag, periodic, total };
}

export function initThermal(root: HTMLElement) {
  const heat = root.querySelector<HTMLCanvasElement>('[data-heat]')!;
  const plot = root.querySelector<HTMLCanvasElement>('[data-plot]')!;
  const th = root.querySelector<HTMLInputElement>('[data-th]')!;
  const kk = root.querySelector<HTMLInputElement>('[data-k]')!;
  const thOut = root.querySelector<HTMLElement>('[data-th-out]')!;
  const kOut = root.querySelector<HTMLElement>('[data-k-out]')!;
  const ampOut = root.querySelector<HTMLElement>('[data-amp]')!;
  const lagOut = root.querySelector<HTMLElement>('[data-lag]')!;
  const timeOut = root.querySelector<HTMLElement>('[data-time]')!;
  const warn = root.querySelector<HTMLElement>('[data-warn]')!;
  const fr = document.documentElement.lang === 'fr';
  const nf = (v: number, d: number) => v.toLocaleString(fr ? 'fr-FR' : 'en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });

  type Result = ReturnType<typeof simulate>;
  let lastR: Result | null = null, lastLayers: Layer[] = [];
  const show = (r: Result, ms: number, layers: Layer[]) => {
    lastR = r; lastLayers = layers;
    ampOut.textContent = `${nf(r.amp, 3)} W/m²`;
    lagOut.textContent = `${nf(r.lag, 2)} h`;
    timeOut.textContent = `${r.steps.toLocaleString(fr ? 'fr-FR' : 'en-GB')} ${fr ? 'pas' : 'steps'} · ${nf(ms, 0)} ms`;
    warn.hidden = r.periodic;
    drawHeat(r, layers); drawPlot(r);
  };
  // the solver (~70k explicit steps) runs in a module worker; main-thread fallback if workers are unavailable
  let worker: Worker | null = null, seq = 0;
  const pending = new Map<number, Layer[]>();
  try {
    worker = new Worker(new URL('./thermal.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; r: Result; ms: number }>) => {
      const layers = pending.get(e.data.id); pending.delete(e.data.id);
      if (layers && e.data.id === seq) show(e.data.r, e.data.ms, layers);
    };
    worker.onerror = () => { worker = null; run(); };
  } catch { worker = null; }

  const run = () => {
    const thick = +th.value / 100, cond = +kk.value / 1000;
    thOut.textContent = `${nf(thick * 100, 0)} cm`; kOut.textContent = `${nf(cond, 3)} W/m·K`;
    const layers: Layer[] = [
      ['exterior cladding', 0.02, 0.9, 1900, 840], ['insulation', thick, cond, 30, 1450],
      ['structural (concrete)', 0.15, 1.4, 2300, 880], ['interior gypsum', 0.015, 0.17, 800, 1090],
    ];
    seq++;
    if (worker) {
      pending.clear(); pending.set(seq, layers); worker.postMessage({ id: seq, layers });
      // a worker that never answers (blocked or slow-loading script) must not leave the demo empty
      const id = seq;
      window.setTimeout(() => {
        if (seq !== id || !pending.has(id)) return;
        pending.delete(id); worker = null;
        const t0 = performance.now(); show(simulate(layers), performance.now() - t0, layers);
      }, 4000);
      return;
    }
    const t0 = performance.now();
    const r = simulate(layers);
    show(r, performance.now() - t0, layers);
  };

  function drawHeat(r: ReturnType<typeof simulate>, layers: Layer[]) {
    const rect = heat.getBoundingClientRect();
    const W = (heat.width = Math.round(rect.width * devicePixelRatio)), H = (heat.height = Math.round(rect.height * devicePixelRatio));
    const ctx = heat.getContext('2d')!;
    const cols = r.field.length, rows = r.n;
    const img = new ImageData(cols, rows);
    // diverging around the indoor set-point (21 °C): cold = blue, warm = orange, neutral grey midpoint
    for (let c = 0; c < cols; c++) for (let j = 0; j < rows; j++) {
      const T = r.field[c][j];
      const t = Math.max(-1, Math.min(1, (T - 13) / 8));
      const neutral = [56, 56, 60], cold = [51, 140, 237], warm = [231, 102, 36];
      const tgt = t < 0 ? cold : warm, a = Math.abs(t);
      const o = (j * cols + c) * 4;
      img.data[o] = neutral[0] + (tgt[0] - neutral[0]) * a; img.data[o + 1] = neutral[1] + (tgt[1] - neutral[1]) * a; img.data[o + 2] = neutral[2] + (tgt[2] - neutral[2]) * a; img.data[o + 3] = 255;
    }
    const tmp = document.createElement('canvas'); tmp.width = cols; tmp.height = rows; tmp.getContext('2d')!.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(tmp, 0, 0, W, H);
    // layer boundaries
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.setLineDash([3 * devicePixelRatio, 4 * devicePixelRatio]); ctx.lineWidth = devicePixelRatio;
    let acc = 0;
    ctx.font = `${11 * devicePixelRatio}px "IBM Plex Mono", monospace`; ctx.fillStyle = 'rgba(255,255,255,0.8)';
    layers.forEach((l, i) => {
      const y0 = (acc / r.total) * H; acc += l[1]; const y1 = (acc / r.total) * H;
      if (i < layers.length - 1) { ctx.beginPath(); ctx.moveTo(0, y1); ctx.lineTo(W, y1); ctx.stroke(); }
      const names = fr ? ['parement', 'isolant', 'béton', 'plâtre'] : ['cladding', 'insulation', 'concrete', 'gypsum'];
      if (y1 - y0 > 14 * devicePixelRatio) ctx.fillText(names[i], 8 * devicePixelRatio, (y0 + y1) / 2 + 4 * devicePixelRatio);
    });
    ctx.setLineDash([]);
  }

  function drawPlot(r: ReturnType<typeof simulate>) {
    const rect = plot.getBoundingClientRect();
    const W = (plot.width = Math.round(rect.width * devicePixelRatio)), H = (plot.height = Math.round(rect.height * devicePixelRatio));
    const ctx = plot.getContext('2d')!; const d = devicePixelRatio;
    ctx.clearRect(0, 0, W, H);
    const n = r.flux.length;
    const fmin = Math.min(...r.flux), fmax = Math.max(...r.flux);
    const pad = (fmax - fmin) * 0.1 || 0.1;
    const X = (i: number) => (i / (n - 1)) * W;
    const Y = (v: number) => H - 14 * d - ((v - (fmin - pad)) / (fmax - fmin + 2 * pad)) * (H - 24 * d);
    ctx.strokeStyle = 'rgba(236,232,223,0.12)'; ctx.lineWidth = d;
    for (let day = 1; day < 4; day++) { const x = (day / 4) * W; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H - 12 * d); ctx.stroke(); }
    ctx.fillStyle = 'rgba(236,232,223,0.55)'; ctx.font = `${10.5 * d}px "IBM Plex Mono", monospace`;
    for (let day = 0; day < 4; day++) ctx.fillText(fr ? `jour ${day + 1}` : `day ${day + 1}`, (day / 4) * W + 6 * d, H - 2 * d);
    // last day shading (metric window)
    ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fillRect(0.75 * W, 0, 0.25 * W, H - 12 * d);
    ctx.strokeStyle = '#e76624'; ctx.lineWidth = 2 * d; ctx.beginPath();
    r.flux.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v)))); ctx.stroke();
    ctx.fillStyle = 'rgba(236,232,223,0.85)';
    ctx.fillText(fr ? 'flux vers la pièce (W/m²)' : 'heat flux into the room (W/m²)', 6 * d, 13 * d);
  }

  let raf = 0, rz = 0;
  const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(run); };
  th.addEventListener('input', schedule); kk.addEventListener('input', schedule);
  // resizing only redraws; it never re-runs the solver
  addEventListener('resize', () => { clearTimeout(rz); rz = window.setTimeout(() => { if (lastR) { drawHeat(lastR, lastLayers); drawPlot(lastR); } }, 150); });
  new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { run(); o.disconnect(); } }, { rootMargin: '200px' }).observe(root);
}
