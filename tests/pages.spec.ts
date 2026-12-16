import { test, expect } from '@playwright/test';
import { watch, overflow, stageSettled } from './helpers';

const PAGES = [
  '', 'fr/', 'research/', 'fr/research/', 'cesbio/', 'fr/cesbio/', 'onera/', 'fr/onera/',
  'projects/blur-uav/', 'projects/greenbench/', 'projects/cfd-lstm/', 'projects/thermal-surrogate/',
  'projects/visual-odometry/', 'projects/football-ar/', 'fr/projects/greenbench/', 'fr/projects/thermal-surrogate/',
];

for (const path of PAGES) {
  test(`page /${path} loads cleanly`, async ({ page }) => {
    const problems = watch(page);
    const res = await page.goto(path, { waitUntil: 'load' });
    expect(res?.status()).toBe(200);
    await expect(page.locator('h1').first()).toBeVisible();
    if (path === '' || path === 'fr/') await stageSettled(page);
    else await page.waitForTimeout(600);
    expect(await overflow(page), 'horizontal overflow').toEqual([]);
    expect(problems, 'errors / failed requests').toEqual([]);
    // html lang matches the route
    expect(await page.getAttribute('html', 'lang')).toBe(path.startsWith('fr/') ? 'fr' : 'en');
  });
}

test('every rendered image decodes', async ({ page }) => {
  for (const path of ['', 'research/', 'projects/greenbench/', 'projects/visual-odometry/']) {
    await page.goto(path);
    // bring lazy images in, then wait for all of them
    await page.evaluate(async () => { document.querySelectorAll('img[loading="lazy"]').forEach((i) => ((i as HTMLImageElement).loading = 'eager')); });
    await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 30_000 });
    const broken = await page.evaluate(() => [...document.images].filter((i) => i.naturalWidth === 0 && getComputedStyle(i).display !== 'none').map((i) => i.src));
    expect(broken, path).toEqual([]);
  }
});

test('unknown routes return the custom 404 page', async ({ page }) => {
  const res = await page.goto('does-not-exist/');
  expect(res?.status()).toBe(404);
  await expect(page.locator('h1')).toContainText(/scattered/i);
});

test('every internal link and asset on the research index resolves', async ({ page, request }) => {
  await page.goto('research/');
  const urls = await page.evaluate(() => [...new Set([...document.querySelectorAll('a[href], img[src]')].map((e) => (e as HTMLAnchorElement).href || (e as HTMLImageElement).src))].filter((u) => u.startsWith(location.origin)));
  expect(urls.length).toBeGreaterThan(10);
  for (const u of urls) {
    const r = await request.get(u.split('#')[0]);
    expect(r.status(), u).toBe(200);
  }
});

test('CV download is a real PDF', async ({ page, request }) => {
  await page.goto('research/');
  const href = await page.locator('a[href$=".pdf"]').first().getAttribute('href');
  const r = await request.get(href!);
  expect(r.status()).toBe(200);
  expect(r.headers()['content-type']).toContain('pdf');
  expect((await r.body()).subarray(0, 4).toString()).toBe('%PDF');
});

test('research archive search and domain filter', async ({ page }) => {
  await page.goto('research/');
  const items = page.locator('[data-archive] [data-item]');
  const total = await items.count();
  expect(total).toBeGreaterThan(10);
  await page.fill('[data-q]', 'qiskit');
  await expect(page.locator('[data-archive] [data-item]:visible')).toHaveCount(1);
  await page.fill('[data-q]', '');
  await page.click('[data-dom="awards"]');
  const n = await page.locator('[data-archive] [data-item]:visible').count();
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThan(total);
  await page.fill('[data-q]', 'zzzz-no-match');
  await expect(page.locator('[data-empty]')).toBeVisible();
});
