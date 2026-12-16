import { test, expect, chromium } from '@playwright/test';
import { watch, overflow } from './helpers';

// Engine-specific launches: only run once (Chrome project) to avoid duplicates.
test.describe('graceful degradation', () => {
  test.beforeEach(({}, info) => { test.skip(info.project.name !== 'chrome', 'runs in the chrome project only'); });

  test('without WebGL: complete static site, no blank screens', async ({ baseURL }) => {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-3d-apis'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const problems = watch(page);
    await page.goto(baseURL!);
    await page.mouse.wheel(0, 10);        // first interaction boots the experience, which finds no usable WebGL
    await page.mouse.wheel(0, -10);
    // either WebGL is not exposed at all, or it is exposed but unusable -> stills in a compact layout
    await expect.poll(() => page.evaluate(() => { const c = document.documentElement.classList; return !c.contains('has-webgl') || c.contains('stage-compact'); }), { timeout: 15_000 }).toBe(true);
    await expect(page.locator('.stage-fallback img')).toBeVisible();
    await expect(page.locator('#ground .no-gl img')).toBeVisible();
    // cinematic scroll ranges collapse: the photo chapter is not several screens of empty space
    const h = await page.evaluate(() => document.getElementById('ground')!.offsetHeight / innerHeight);
    expect(h).toBeLessThan(4);
    for (const id of ['blur-uav', 'physics', 'measure', 'contact']) await expect(page.locator(`#${id} h2`).first()).toBeVisible();
    expect(await overflow(page)).toEqual([]);
    expect(problems).toEqual([]);
    await browser.close();
  });

  test('WebGL context loss shows stills, restore resumes', async ({ page }) => {
    await page.goto('');
    await expect(page.locator('html')).toHaveClass(/stage-ready|stage-static/, { timeout: 30_000 });
    test.skip(await page.evaluate(() => document.documentElement.classList.contains('stage-static')), 'stills mode');
    await page.evaluate(() => { (window as any).__lc = (document.getElementById('stage') as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context'); (window as any).__lc.loseContext(); });
    await expect(page.locator('html')).toHaveClass(/stage-lost/);
    await expect(page.locator('.stage-fallback')).toHaveCSS('opacity', '1');
    await page.evaluate(() => (window as any).__lc.restoreContext());
    await expect(page.locator('html')).not.toHaveClass(/stage-lost/, { timeout: 10_000 });
  });

  test('failed media requests do not break sections', async ({ page }) => {
    await page.route(/\.(mp4|webm)$/, (r) => r.abort());
    await page.route(/aircraft-.*\.(webp|png)$/, (r) => r.abort());
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('#blur-uav');
    const cmp = page.locator('#blur-uav [data-compare]').first();
    await cmp.scrollIntoViewIfNeeded();
    await expect(cmp).toHaveClass(/is-failed/, { timeout: 20_000 });
    await expect(cmp.locator('img.poster')).toBeVisible();
    await page.goto('#ground');
    await page.waitForTimeout(1500);
    await expect(page.locator('#ground .no-gl img')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('slow 3G-like network: text first, no permanent loading state', async ({ baseURL }) => {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 300, downloadThroughput: (1.6e6 / 8), uploadThroughput: (0.75e6 / 8) });
    const t0 = Date.now();
    await page.goto(baseURL!, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1')).toBeVisible();
    const fcp = await page.evaluate(() => performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? -1);
    test.info().annotations.push({ type: 'FCP on 1.6 Mbps', description: `${Math.round(fcp)} ms` });
    await expect(page.locator('.stage-fallback img')).toBeVisible();
    await expect(page.locator('html')).toHaveClass(/stage-ready|stage-static/, { timeout: 60_000 });
    test.info().annotations.push({ type: 'stage ready on 1.6 Mbps', description: `${Date.now() - t0} ms` });
    await browser.close();
  });
});
