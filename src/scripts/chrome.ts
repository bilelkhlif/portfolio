// Site-wide behaviour: navigation state, reading progress, reveal-on-scroll,
// before/after video comparators, lazy media. Pure DOM, no dependencies.

export function initChrome() {
  const nav = document.querySelector<HTMLElement>('[data-nav]');
  const toggle = document.querySelector<HTMLButtonElement>('[data-nav-toggle]');
  const bar = document.querySelector<HTMLElement>('.progress');

  toggle?.addEventListener('click', () => {
    const open = nav!.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(open));
  });
  nav?.querySelectorAll('.nav__links a').forEach((a) => a.addEventListener('click', () => {
    nav.classList.remove('is-open');
    toggle?.setAttribute('aria-expanded', 'false');
  }));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav?.classList.contains('is-open')) {
      nav.classList.remove('is-open'); toggle?.setAttribute('aria-expanded', 'false'); toggle?.focus();
    }
  });

  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = window.scrollY;
      nav?.classList.toggle('is-solid', y > 40 || !document.body.classList.contains('is-immersive'));
      const h = document.documentElement.scrollHeight - innerHeight;
      if (bar) bar.style.transform = `scaleX(${h > 0 ? Math.min(1, y / h) : 0})`;
      ticking = false;
    });
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Reveal on scroll
  const rv = document.querySelectorAll<HTMLElement>('.rv');
  if ('IntersectionObserver' in window && rv.length) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    rv.forEach((el) => io.observe(el));
  } else rv.forEach((el) => el.classList.add('is-in'));

  initCompares();
  initRail();
}

/** Highlight the chapter currently under the reading line. */
function initRail() {
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('.rail a'));
  if (!links.length) return;
  const targets = links.map((a) => document.querySelector<HTMLElement>(a.getAttribute('href')!));
  let raf = 0;
  const update = () => {
    raf = 0;
    const line = innerHeight * 0.45;
    let idx = 0;
    targets.forEach((t, i) => { if (t && t.getBoundingClientRect().top <= line) idx = i; });
    links.forEach((a, i) => { a.classList.toggle('is-active', i === idx); if (i === idx) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
  update();
}

/** Before/after comparator: two synchronised videos, split by a draggable divider. */
function initCompares() {
  const els = document.querySelectorAll<HTMLElement>('[data-compare]');
  if (!els.length) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const load = (el: HTMLElement) => {
    if (el.dataset.loaded) return;
    el.dataset.loaded = '1';
    const vids = Array.from(el.querySelectorAll<HTMLVideoElement>('video'));
    vids.forEach((v) => {
      const src = v.dataset.src; if (!src) return;
      v.src = src; v.load();
    });
    const [a, b] = vids;
    if (!a || !b) return;
    const start = () => {
      if (reduce) return;
      Promise.all([a.play().catch(() => {}), b.play().catch(() => {})]);
    };
    let ready = 0;
    const onReady = () => { if (++ready === 2) { el.classList.add('is-ready'); start(); } };
    a.addEventListener('canplay', onReady, { once: true });
    b.addEventListener('canplay', onReady, { once: true });
    // keep the degraded clip locked to the clean one
    a.addEventListener('timeupdate', () => { if (Math.abs(a.currentTime - b.currentTime) > 0.08) b.currentTime = a.currentTime; });
    a.addEventListener('ended', () => { a.currentTime = 0; b.currentTime = 0; start(); });
  };

  const io = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    for (const e of entries) {
      const el = e.target as HTMLElement;
      if (e.isIntersecting) {
        load(el);
        if (!reduce && el.dataset.paused !== '1') el.querySelectorAll('video').forEach((v) => (v as HTMLVideoElement).play().catch(() => {}));
      } else el.querySelectorAll('video').forEach((v) => (v as HTMLVideoElement).pause());
    }
  }, { rootMargin: '300px 0px' }) : null;

  els.forEach((el) => {
    const range = el.querySelector<HTMLInputElement>('input[type=range]');
    const set = (v: number) => el.style.setProperty('--pos', `${v}%`);
    range?.addEventListener('input', () => set(+range.value));
    // pointer drag anywhere on the frame (in addition to the native range)
    let dragging = false;
    const fromEvent = (ev: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const v = Math.max(0, Math.min(100, ((ev.clientX - r.left) / r.width) * 100));
      set(v); if (range) range.value = String(Math.round(v));
    };
    el.addEventListener('pointerdown', (ev) => { dragging = true; fromEvent(ev); });
    addEventListener('pointermove', (ev) => { if (dragging) fromEvent(ev); });
    addEventListener('pointerup', () => { dragging = false; });

    const btn = el.parentElement?.querySelector<HTMLButtonElement>('[data-compare-toggle]');
    btn?.addEventListener('click', () => {
      const vids = el.querySelectorAll<HTMLVideoElement>('video');
      const paused = vids[0]?.paused ?? true;
      load(el);
      vids.forEach((v) => (paused ? v.play().catch(() => {}) : v.pause()));
      el.dataset.paused = paused ? '0' : '1';
      btn.setAttribute('aria-pressed', String(!paused));
    });
    if (io) io.observe(el); else load(el);
  });
}
