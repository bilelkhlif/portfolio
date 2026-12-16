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
  requestAnimationFrame(onScroll);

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
  initDeepLinks();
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
  raf = requestAnimationFrame(update);   // first measure after the first frame, not during start-up
}

/** Before/after comparator: two synchronised videos, split by a draggable divider. */
function initCompares() {
  const els = document.querySelectorAll<HTMLElement>('[data-compare]');
  if (!els.length) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fr = document.documentElement.lang === 'fr';
  // Format choice by feature detection: VP9/WebM (half the bytes) only where the platform decodes it
  // efficiently; H.264/MP4 otherwise (Safari, iOS, older hardware). Missing H.264 -> WebM.
  const probe = document.createElement('video');
  const mp4 = probe.canPlayType('video/mp4; codecs="avc1.640028"');
  const webm = probe.canPlayType('video/webm; codecs="vp9"');
  const format: Promise<'mp4' | 'webm'> = (async () => {
    if (!mp4 && webm) return 'webm';
    if (webm !== 'probably' || !('mediaCapabilities' in navigator)) return 'mp4';
    try {
      const info = await navigator.mediaCapabilities.decodingInfo({ type: 'file', video: { contentType: 'video/webm; codecs="vp9"', width: 960, height: 540, bitrate: 900000, framerate: 25 } });
      return info.supported && info.smooth && info.powerEfficient ? 'webm' : 'mp4';
    } catch { return 'mp4'; }
  })();

  els.forEach((el) => {
    const vids = Array.from(el.querySelectorAll<HTMLVideoElement>('video'));
    const [a, b] = vids;
    const btn = el.parentElement?.querySelector<HTMLButtonElement>('[data-compare-toggle]') ?? null;
    let wantPlay = !reduce;          // the reader's intent (button)
    const label = () => {
      if (!btn) return;
      const playing = !!a && !a.paused;
      btn.textContent = playing ? (fr ? 'Pause' : 'Pause') : (fr ? 'Lire' : 'Play');
    };
    const fail = () => { el.classList.add('is-failed'); if (btn) btn.hidden = true; };
    const playBoth = () => {
      if (!a || !b) return;
      // autoplay may be refused (iOS low-power mode, data saver): keep the poster and offer "Play"
      Promise.all([a.play(), b.play()]).then(label).catch(() => { if (a.paused || b.paused) { a.pause(); b.pause(); } label(); });
    };
    const load = async () => {
      if (el.dataset.loaded) return;
      el.dataset.loaded = '1';
      const fmt = await format;
      el.dataset.format = fmt;
      vids.forEach((v) => {
        const src = (fmt === 'webm' && v.dataset.srcWebm) || v.dataset.src; if (!src) return;
        v.addEventListener('error', fail, { once: true });
        v.preload = 'auto';            // iOS loads nothing for preload="none" until playback is requested
        v.src = src; v.load();
      });
      if (!a || !b) return;
      let ready = 0;
      const onReady = () => { if (++ready === 2) { el.classList.add('is-ready'); if (wantPlay && inView) playBoth(); } };
      a.addEventListener('loadeddata', onReady, { once: true });
      b.addEventListener('loadeddata', onReady, { once: true });
      a.addEventListener('play', label); a.addEventListener('pause', label);
      // keep the degraded clip locked to the clean one
      a.addEventListener('timeupdate', () => { if (Math.abs(a.currentTime - b.currentTime) > 0.1) b.currentTime = a.currentTime; });
      a.addEventListener('ended', () => { a.currentTime = 0; b.currentTime = 0; if (wantPlay) playBoth(); });
    };
    let inView = false;

    const range = el.querySelector<HTMLInputElement>('input[type=range]');
    const set = (v: number) => el.style.setProperty('--pos', `${v}%`);
    range?.addEventListener('input', () => set(+range.value));
    // mouse/pen drag anywhere on the frame; touch uses the native range (keeps vertical scrolling natural)
    let dragging = false;
    const fromEvent = (ev: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const v = Math.max(0, Math.min(100, ((ev.clientX - r.left) / r.width) * 100));
      set(v); if (range) range.value = String(Math.round(v));
    };
    el.addEventListener('pointerdown', (ev) => { if (ev.pointerType === 'touch') return; dragging = true; fromEvent(ev); });
    addEventListener('pointermove', (ev) => { if (dragging) fromEvent(ev); }, { passive: true });
    addEventListener('pointerup', () => { dragging = false; });
    addEventListener('pointercancel', () => { dragging = false; });

    btn?.addEventListener('click', async () => {
      if (a && !a.paused) { wantPlay = false; a.pause(); b?.pause(); }
      else { wantPlay = true; await load(); playBoth(); }
      label();
    });
    label();

    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        for (const e of entries) {
          inView = e.isIntersecting;
          if (inView) load().then(() => { if (wantPlay && inView) playBoth(); });
          else vids.forEach((v) => v.pause());
        }
      }, { rootMargin: '300px 0px' }).observe(el);
    } else { inView = true; load().then(() => { if (wantPlay) playBoth(); }); }
  });
}

/** Deep links: exact landing on #sections, stable while fonts/images settle; keep the section across languages. */
export function initDeepLinks() {
  const root = document.documentElement;
  // skipped (content-visibility) sections have estimated heights; any jump to an anchor needs real ones
  const realLayout = () => root.classList.add('cv-off');
  let interacted = false;
  const mark = () => { interacted = true; };
  ['wheel', 'touchmove', 'keydown', 'pointerdown'].forEach((t) => addEventListener(t, mark, { passive: true }));
  const settle = (id: string) => {
    interacted = false;
    const check = () => {
      const t = document.getElementById(id);
      if (!t || interacted) return;
      const pad = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
      const off = t.getBoundingClientRect().top - pad;
      if (Math.abs(off) > 6) t.scrollIntoView({ block: 'start' });
    };
    [0, 120, 400, 900, 1800].forEach((ms) => window.setTimeout(() => requestAnimationFrame(check), ms));
    document.fonts?.ready.then(() => requestAnimationFrame(check));
  };
  const hash = () => decodeURIComponent(location.hash.slice(1));
  if (hash()) { realLayout(); settle(hash()); addEventListener('load', () => settle(hash()), { once: true }); }
  addEventListener('hashchange', () => { if (hash()) { realLayout(); settle(hash()); } });
  // in-page links: switch to real layout before the browser computes the scroll target
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.('a[href*="#"]') as HTMLAnchorElement | null;
    if (a && a.pathname === location.pathname && a.hash) realLayout();
  }, true);
  document.querySelectorAll<HTMLAnchorElement>('.lang a').forEach((a) => {
    a.addEventListener('click', () => {
      if (location.hash && !a.href.includes('#')) a.href = a.href + location.hash;
    });
  });
}
