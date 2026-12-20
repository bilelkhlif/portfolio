import { test, expect } from '@playwright/test';
import { watch, overflow, stageSettled } from './helpers';

const PAGES = [
  '', 'fr/', 'research/', 'fr/research/', 'cesbio/', 'fr/cesbio/', 'onera/', 'fr/onera/',
  'projects/blur-uav/', 'projects/greenbench/', 'projects/cfd-lstm/', 'projects/thermal-surrogate/',
  'projects/visual-odometry/', 'projects/football-ar/', 'fr/projects/greenbench/', 'fr/projects/thermal-surrogate/',
  'fr/projects/blur-uav/', 'fr/projects/cfd-lstm/', 'fr/projects/visual-odometry/', 'fr/projects/football-ar/',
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

// ---- universal portfolio: any visitor finds who, what, CV, work and contact without the tour
for (const lang of ['', 'fr/']) {
  test(`home hero answers who / what / where, before any animation (${lang || 'en'})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(lang);
    await expect(page.locator('h1')).toHaveText(/Bilel Khlif/);
    await expect(page.locator('.hero__claim')).toBeVisible();
    for (const sel of ['.hero__ctas a[href$="research/#projects"]', '.hero__ctas a[href$=".pdf"]', '.hero__ctas a[href^="mailto:"]']) {
      await expect(page.locator(sel)).toBeInViewport();
    }
    // the nav carries no institution-specific entries
    const nav = await page.locator('#nav-links').innerText();
    expect(nav).not.toMatch(/CESBIO|ONERA|KAUST/);
  });

  test(`overview offers every pathway and the full record (${lang || 'en'})`, async ({ page }) => {
    await page.goto(`${lang}research/`);
    for (const id of ['projects', 'research', 'engineering', 'aerospace', 'graduate', 'archive', 'about', 'contact']) {
      await expect(page.locator(`#${id}`), id).toHaveCount(1);
    }
    for (const id of ['research', 'engineering', 'aerospace', 'graduate']) await expect(page.locator(`.paths a[href="#${id}"]`)).toBeVisible();
    await expect(page.locator('#projects .work__card')).toHaveCount(6);
    expect(await page.locator('main').innerText()).toMatch(/92/);   // entrance-exam rank is stated
  });
}

test('case studies carry the full structure, from problem to links', async ({ page }) => {
  for (const slug of ['blur-uav', 'greenbench', 'cfd-lstm', 'thermal-surrogate', 'visual-odometry', 'football-ar']) {
    await page.goto(`projects/${slug}/`);
    for (const id of ['problem', 'why', 'contribution', 'method', 'implementation', 'results', 'limitations', 'learned', 'links']) {
      await expect(page.locator(`h2#${id}`), `${slug} #${id}`).toHaveCount(1);
    }
    expect(await page.locator('#links + ul a').count(), slug).toBeGreaterThan(0);
  }
});

test('shared links keep working: briefs and the /projects/ shortcut', async ({ page }) => {
  for (const path of ['cesbio/', 'onera/', 'fr/cesbio/', 'fr/onera/']) {
    const r = await page.goto(path);
    expect(r?.status(), path).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
    expect(await page.title()).not.toMatch(/^For |^Pour (le|l’)/);
  }
  await page.goto('projects/');
  await expect(page).toHaveURL(/\/research\/#projects$/);
  await page.goto('fr/projects/');
  await expect(page).toHaveURL(/\/fr\/research\/#projects$/);
});

test('audience links land exactly on their overview section', async ({ page }) => {
  for (const id of ['research', 'engineering', 'aerospace', 'graduate', 'about', 'projects']) {
    await page.goto(`research/#${id}`);
    await page.waitForTimeout(500);
    await expect.poll(async () => Math.abs(await page.evaluate((i) => document.getElementById(i)!.getBoundingClientRect().top, id)), { timeout: 5000 }).toBeLessThan(140);
  }
  // in-page: the pathway cards scroll to their section
  await page.goto('research/');
  await page.click('.paths a[href="#graduate"]');
  await expect.poll(async () => Math.abs(await page.evaluate(() => document.getElementById('graduate')!.getBoundingClientRect().top)), { timeout: 5000 }).toBeLessThan(140);
});
