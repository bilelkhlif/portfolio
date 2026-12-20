import { expect, type Page, type TestInfo } from '@playwright/test';

/** Collects page errors, console errors and failed requests for a page. */
export function watch(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    if (/Failed to load resource.*(ERR_ABORTED|NS_BINDING_ABORTED)/i.test(t)) return;
    // Firefox reports images whose download was interrupted by a navigation as "corrupt or truncated";
    // image integrity is asserted separately (every rendered image must decode)
    if (/Image corrupt or truncated/i.test(t)) return;
    problems.push(`console: ${t.slice(0, 240)}`);
  });
  page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('does-not-exist')) problems.push(`http ${r.status()}: ${r.url()}`); });
  page.on('requestfailed', (r) => {
    const f = r.failure()?.errorText ?? '';
    // media and preload requests are legitimately cancelled when scrolling past them
    if (/ABORTED|NS_BINDING_ABORTED|cancelled|Load request cancelled/i.test(f)) return;
    if (/\.(mp4|webm)$/.test(r.url())) return;
    problems.push(`requestfailed: ${r.url()} ${f}`);
  });
  return problems;
}

/** Elements (not fixed, not clipped by an overflow ancestor) that stick out of the viewport horizontally. */
export async function overflow(page: Page) {
  return page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    const bad: string[] = [];
    if (document.documentElement.scrollWidth > W + 1) bad.push(`document scrollWidth ${document.documentElement.scrollWidth} > ${W}`);
    document.querySelectorAll<HTMLElement>('main *, header *, footer *').forEach((el) => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || el.closest('svg')) return;
      for (let p: HTMLElement | null = el; p; p = p.parentElement) if (getComputedStyle(p).position === 'fixed') return;
      const r = el.getBoundingClientRect();
      if (!r.width || (r.right <= W + 1 && r.left >= -1)) return;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const o = getComputedStyle(p).overflowX;
        if (o !== 'visible') { const pr = p.getBoundingClientRect(); if (pr.right <= W + 1 && pr.left >= -1) return; }
      }
      bad.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} [${Math.round(r.left)}, ${Math.round(r.right)}]`);
    });
    return bad.slice(0, 8);
  });
}

/** Scroll the whole page in viewport-sized steps so every lazy section initialises. */
export async function scrollThrough(page: Page, pause = 120) {
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  const vh = await page.evaluate(() => innerHeight);
  for (let y = 0; y < h; y += Math.round(vh * 0.85)) {
    await page.evaluate((yy) => window.scrollTo(0, yy), y);
    await page.waitForTimeout(pause);
  }
}

export async function stageSettled(page: Page) {
  // touch devices start the experience on the first interaction: act like a reader who begins to scroll
  await page.evaluate(() => { window.scrollBy(0, 1); window.dispatchEvent(new Event('scroll')); });
  // the experience either renders (stage-ready), degrades to stills (stage-static), or WebGL is absent
  await expect.poll(async () => page.evaluate(() => {
    const c = document.documentElement.classList;
    return c.contains('stage-ready') || c.contains('stage-static') || !c.contains('has-webgl');
  }), { timeout: 30_000 }).toBe(true);
}

export async function attachShot(page: Page, info: TestInfo, name: string) {
  await info.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
}

