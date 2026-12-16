import { test, expect, type Page } from '@playwright/test';
import { stageSettled, attachShot } from './helpers';

// Minimum distance (px) between the visible scene and free-standing text (negative = overlap).
async function clearance(page: Page) {
  return page.evaluate(() => {
    const st = (window as any).__stage;
    if (!st || st.info.scene === 'none' || st.info.veil > 0.6) return null;
    const els = [...document.querySelectorAll('.hero__inner > .kicker, .hero__inner > h1, .hero__inner > .lede, .hero__ctas .btn, .hero__inner > .small')]
      .filter((e) => (e as HTMLElement).offsetParent);
    let worst = Infinity;
    for (const e of els) {
      const rects = e.classList.contains('btn') ? [e.getBoundingClientRect()] : (() => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()]; })();
      for (const q of rects) {
        if (!q.width || q.bottom < 0 || q.top > innerHeight) continue;
        const d = st.earth.lastDisk;
        const nx = Math.max(q.left, Math.min(d.cx, q.right)), ny = Math.max(q.top, Math.min(d.cy, q.bottom));
        worst = Math.min(worst, Math.hypot(d.cx - nx, d.cy - ny) - d.r);
      }
    }
    return worst === Infinity ? null : worst;
  });
}

const SIZES: [number, number][] = [[1440, 900], [1366, 768], [1280, 720], [1024, 768], [1920, 1080], [2560, 1440], [390, 844], [375, 667], [320, 568], [768, 1024], [844, 390], [568, 320]];

test.describe('scene composition never covers text', () => {
  test.beforeEach(({}, info) => { test.skip(!['chrome', 'firefox', 'webkit'].includes(info.project.name), 'desktop engines'); });
  for (const [w, h] of SIZES) {
    test(`hero globe clears the copy at ${w}x${h}`, async ({ page }, info) => {
      test.skip(info.project.name !== 'chrome' && w >= 2560, 'chrome only');
      await page.setViewportSize({ width: w, height: h });
      await page.goto('');
      await page.evaluate(() => window.scrollTo(0, 1));
      await stageSettled(page);
      test.skip(!(await page.evaluate(() => document.documentElement.classList.contains('stage-ready'))), 'stills mode');
      for (const f of [0, 0.12, 0.25]) {
        await page.evaluate((ff) => window.scrollTo(0, innerHeight * ff), f);
        await page.waitForTimeout(f === 0 ? 6000 : 1200);     // includes the intro sweep
        const c = await clearance(page);
        if (c !== null) expect(c, `clearance at scroll ${f}`).toBeGreaterThanOrEqual(-1);
      }
      await attachShot(page, info, `hero-${w}x${h}`);
    });
  }

  test('photograph stays right of the text column on desktop', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('#ground');
    await expect(page.locator('html')).toHaveClass(/photo-ready/, { timeout: 40_000 });
    for (const f of [0.1, 0.45, 0.75]) {
      await page.evaluate((ff) => { const el = document.getElementById('ground')!; window.scrollTo(0, el.offsetTop + (el.offsetHeight - innerHeight) * ff); }, f);
      await page.waitForTimeout(1500);
      const r = await page.evaluate(() => {
        const st = (window as any).__stage; if (st.info.scene !== 'photo') return null;
        const panels = [...document.querySelectorAll('.steps--ground .panel')].map((p) => p.getBoundingClientRect()).filter((q) => q.bottom > 0 && q.top < innerHeight);
        const right = Math.max(0, ...panels.map((q) => q.right));
        return { left: st.photo.bounds.left, right: st.photo.bounds.right, panelRight: right, W: innerWidth };
      });
      if (!r) continue;
      expect(r.left, `photo left edge at ${f}`).toBeGreaterThanOrEqual(r.panelRight - 1);
      expect(r.right, `photo right edge at ${f}`).toBeLessThanOrEqual(r.W + 1);
    }
  });

  test('render loop runs on screen, rests behind content, resumes', async ({ page }) => {
    await page.goto('');
    await page.evaluate(() => window.scrollTo(0, 1));
    await stageSettled(page);
    test.skip(!(await page.evaluate(() => document.documentElement.classList.contains('stage-ready'))), 'stills mode');
    const f1 = await page.evaluate(() => (window as any).__stage.info.frames);
    await page.waitForTimeout(1200);
    // headless Firefox/WebKit on this machine render WebGL at ~7-15 fps: assert progress, not a frame rate
    expect(await page.evaluate(() => (window as any).__stage.info.frames)).toBeGreaterThan(f1 + 2);
    await page.evaluate(() => document.getElementById('measure')!.scrollIntoView());
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => (window as any).__stage.info.resting)).toBe(true);
    const f2 = await page.evaluate(() => (window as any).__stage.info.frames);
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => (window as any).__stage.info.frames)).toBe(f2);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => (window as any).__stage.info.frames)).toBeGreaterThan(f2 + 2);
  });
});

test.describe('portrait chapters: docked cards never cover the scene', () => {
  test.beforeEach(({}, info) => { test.skip(!/android|iphone/.test(info.project.name), 'phone projects'); });
  test('photo window stays clear while cards dock and leave', async ({ page }) => {
    await page.goto('');
    await page.evaluate(() => window.scrollTo(0, 1));
    await stageSettled(page);
    test.skip(!(await page.evaluate(() => document.documentElement.classList.contains('stage-ready'))), 'stills mode');
    await expect(page.locator('html')).toHaveClass(/photo-ready/, { timeout: 40_000 });
    const [start, end] = await page.evaluate(() => { const g = document.getElementById('ground')!, l = document.getElementById('lab')!; return [g.offsetTop, l.offsetTop + l.offsetHeight - innerHeight]; });
    const vh = await page.evaluate(() => innerHeight);
    for (let y = start; y < end; y += Math.round(vh * 0.3)) {
      await page.evaluate((yy) => window.scrollTo(0, yy), y);
      await page.waitForTimeout(650);
      const r = await page.evaluate(() => {
        const st = (window as any).__stage; if (st.info.scene !== 'photo' || st.info.veil > 0.6) return null;
        const cards = [...document.querySelectorAll('.experience .panel')].filter((e) => +getComputedStyle(e).opacity > 0.3).map((e) => e.getBoundingClientRect()).filter((q) => q.bottom > 70 && q.top < innerHeight);
        const b0 = st.photo.bounds, bd = st.photo.band || { top: -1e9, bottom: 1e9 };
        const bb = { left: b0.left, right: b0.right, top: Math.max(b0.top, bd.top + 22), bottom: Math.min(b0.bottom, bd.bottom - 22) };
        const area = Math.max(1, (bb.right - bb.left) * (bb.bottom - bb.top));
        let covered = 0;
        for (const q of cards) covered += Math.max(0, Math.min(q.right, bb.right) - Math.max(q.left, bb.left)) * Math.max(0, Math.min(q.bottom, bb.bottom) - Math.max(q.top, bb.top)) / area;
        return { covered, stacked: cards.length > 1 && cards.reduce((a, q) => a + q.height, 0) > innerHeight * 0.7 };
      });
      if (!r) continue;
      expect(r.covered, `photo covered at y=${y}`).toBeLessThan(0.12);
      expect(r.stacked, `stacked cards at y=${y}`).toBe(false);
    }
  });
});
