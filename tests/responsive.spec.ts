import { test, expect } from '@playwright/test';
import { overflow, stageSettled, attachShot, watch } from './helpers';

const SIZES: [number, number][] = [
  [320, 568], [375, 667], [390, 844], [430, 932], [768, 1024], [1024, 768], [1280, 720], [1366, 768], [1440, 900],
  [1920, 1080], [2560, 1440], [3840, 2160],
  // landscape phones / portrait tablet
  [568, 320], [667, 375], [844, 390], [932, 430], [1024, 1366],
];

test.describe('responsive layouts', () => {
  test.beforeEach(({}, info) => {
    // the full size matrix runs on the three desktop engines; device projects cover their own sizes
    test.skip(!['chrome', 'firefox', 'webkit'].includes(info.project.name), 'desktop engines only');
  });
  for (const [w, h] of SIZES) {
    test(`${w}x${h}`, async ({ page }, info) => {
      test.skip(info.project.name !== 'chrome' && w >= 2560, 'very large sizes: chrome only');
      const problems = watch(page);
      await page.setViewportSize({ width: w, height: h });
      await page.goto('');
      await stageSettled(page);
      await page.waitForTimeout(800);
      // the hero headline and primary actions are fully on screen and not clipped
      const box = await page.locator('h1').boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(w + 1);
      await expect(page.locator('.hero__ctas a').first()).toBeInViewport();
      // navigation reachable
      if (w <= 980) await expect(page.locator('[data-nav-toggle]')).toBeVisible();
      else await expect(page.locator('#nav-links a[href$="research/"]')).toBeVisible();
      await attachShot(page, info, `hero-${w}x${h}`);
      for (const id of ['ground', 'blur-uav', 'physics', 'contact']) {
        await page.evaluate((i) => { const el = document.getElementById(i)!; window.scrollTo(0, el.offsetTop + Math.min(el.offsetHeight * 0.35, 500)); }, id);
        await page.waitForTimeout(450);
        await attachShot(page, info, `${id}-${w}x${h}`);
      }
      expect(await overflow(page)).toEqual([]);
      await page.goto('research/');
      expect(await overflow(page)).toEqual([]);
      // canvas tracks the viewport
      expect(problems).toEqual([]);
    });
  }

  test('orientation change keeps layout and stage consistent', async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('#physics');
    await stageSettled(page);
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(700);
    expect(await overflow(page)).toEqual([]);
    const top = await page.evaluate(() => document.getElementById('physics')!.getBoundingClientRect().top);
    expect(top).toBeLessThan(400);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(700);
    expect(await overflow(page)).toEqual([]);
    const sizes = await page.evaluate(() => { const c = document.getElementById('stage') as HTMLCanvasElement; return { cw: c.clientWidth, iw: innerWidth }; });
    expect(sizes.cw).toBe(sizes.iw);
    await attachShot(page, info, 'after-rotation');
  });
});

test.describe('visual regression (static pages)', () => {
  test.beforeEach(({}, info) => { test.skip(!['chrome', 'webkit', 'iphone-webkit'].includes(info.project.name), 'baseline engines'); });
  test('research index', async ({ page }) => {
    await page.goto('research/');
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot('research-top.png', { fullPage: false, animations: 'disabled' });
  });
  test('case study', async ({ page }) => {
    await page.goto('projects/thermal-surrogate/');
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot('case-thermal-top.png', { fullPage: false, animations: 'disabled' });
  });
});
