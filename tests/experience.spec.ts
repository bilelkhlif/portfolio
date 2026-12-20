import { test, expect } from '@playwright/test';
import { watch, overflow, scrollThrough, stageSettled, attachShot } from './helpers';

test.describe('immersive home page', () => {
  test('the stage starts, every chapter renders, nothing throws', async ({ page }, info) => {
    const problems = watch(page);
    await page.goto('');
    await stageSettled(page);
    const cls = await page.getAttribute('html', 'class');
    info.annotations.push({ type: 'stage', description: cls ?? '' });
    for (const id of ['orbit', 'ground', 'lab', 'blur-uav', 'physics', 'vision', 'measure', 'journey', 'contact']) {
      await page.locator(`#${id}`).scrollIntoViewIfNeeded();
      await page.evaluate((i) => { const el = document.getElementById(i)!; window.scrollTo(0, el.offsetTop + Math.min(el.offsetHeight * 0.4, 600)); }, id);
      await page.waitForTimeout(700);
      await attachShot(page, info, id);
    }
    await scrollThrough(page, 60);
    expect(await overflow(page)).toEqual([]);
    expect(problems).toEqual([]);
  });

  test('direct section links land on the section and stay there', async ({ page }) => {
    for (const id of ['physics', 'measure', 'journey']) {
      await page.goto(`#${id}`);
      await page.waitForTimeout(400);
      const top1 = await page.evaluate((i) => document.getElementById(i)!.getBoundingClientRect().top, id);
      expect(Math.abs(top1), `#${id} right after load`).toBeLessThan(140);
      await page.waitForTimeout(2500);
      const top2 = await page.evaluate((i) => document.getElementById(i)!.getBoundingClientRect().top, id);
      expect(Math.abs(top2), `#${id} after assets settled`).toBeLessThan(140);
    }
  });

  test('reload keeps the reading position', async ({ page }) => {
    await page.goto('#measure');
    await page.waitForTimeout(800);
    await page.reload();
    await page.waitForTimeout(1500);
    const top = await page.evaluate(() => document.getElementById('measure')!.getBoundingClientRect().top);
    expect(Math.abs(top)).toBeLessThan(220);
  });

  test('browser back and forward restore anchors', async ({ page }) => {
    await page.goto('');
    await page.evaluate(() => { location.hash = 'physics'; });
    await page.waitForTimeout(300);
    await page.evaluate(() => { location.hash = 'journey'; });
    await page.waitForTimeout(300);
    await page.goBack();
    await expect(page).toHaveURL(/#physics$/);
    // history scroll restoration is asynchronous; the position must converge on the anchor
    await expect.poll(async () => Math.abs(await page.evaluate(() => document.getElementById('physics')!.getBoundingClientRect().top)), { timeout: 5000 }).toBeLessThan(160);
    await page.goForward();
    await expect(page).toHaveURL(/#journey$/);
  });

  // phones: the menu path is covered by the mobile-menu test
  test('language switch keeps the current section', { tag: '@not-phone' }, async ({ page }) => {
    await page.goto('#physics');
    const toggle = page.locator('[data-nav-toggle]');
    if (await toggle.isVisible()) await toggle.click();   // tablets: the switch lives in the menu
    await page.click('.lang a[hreflang="fr"]');
    await expect(page).toHaveURL(/\/fr\/#physics$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  });

  test('atmospheric lab controls respond', async ({ page }) => {
    await page.goto('#lab');
    await stageSettled(page);
    const isStatic = await page.evaluate(() => document.documentElement.classList.contains('stage-static') || !document.documentElement.classList.contains('has-webgl'));
    test.skip(isStatic, 'stills mode on this engine');
    await page.evaluate(() => { const el = document.getElementById('lab')!; window.scrollTo(0, el.offsetTop + el.offsetHeight * 0.3); });
    await page.click('[data-lab-mode="3"]');
    await expect(page.locator('[data-lab-mode="3"]')).toHaveAttribute('aria-pressed', 'true');
    // the matching explanation is selected (on short portrait screens its paragraph is compacted away)
    await expect(page.locator('[data-lab-desc="3"]')).not.toHaveAttribute('hidden', /.*/);
    await expect(page.locator('[data-lab-desc="1"]')).toHaveAttribute('hidden', /.*/);
    await page.locator('[data-lab-strength]').fill('80');
    await expect(page.locator('[data-lab-out]')).toHaveText('80%');
  });

  test('before/after videos load and the divider works with the keyboard', async ({ page }, info) => {
    await page.goto('#blur-uav');
    const cmp = page.locator('#blur-uav [data-compare]').first();
    await cmp.scrollIntoViewIfNeeded();
    const settled = () => cmp.evaluate((el) => el.classList.contains('is-ready') || el.classList.contains('is-failed'));
    // autoplay may be refused (iOS low-power mode, busy devices): the poster stays and "Play" must work
    try { await expect.poll(settled, { timeout: 12_000 }).toBe(true); }
    catch { await page.locator('#blur-uav [data-compare-toggle]').first().click(); await expect.poll(settled, { timeout: 30_000 }).toBe(true); }
    expect(await cmp.evaluate((el) => el.classList.contains('is-failed'))).toBe(false);
    info.annotations.push({ type: 'video format', description: (await cmp.getAttribute('data-format')) ?? '' });
    const range = cmp.locator('input[type=range]');
    await range.focus();
    for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
    expect(await cmp.evaluate((el) => el.style.getPropertyValue('--pos'))).toBe('60%');
    // play / pause toggle reflects the real media state
    const btn = page.locator('#blur-uav [data-compare-toggle]').first();
    await btn.click();
    await page.waitForTimeout(300);
    const paused1 = await cmp.locator('video').first().evaluate((v: HTMLVideoElement) => v.paused);
    await expect(btn).toHaveText(paused1 ? /Play|Lire/ : /Pause/);
  });

  test('live solvers run and react to input', async ({ page }) => {
    await page.goto('#physics');
    const cav = page.locator('[data-cavity]');
    await cav.scrollIntoViewIfNeeded();
    const s1 = Number(await page.locator('[data-step]').textContent());
    // the solver advances on animation frames; a busy engine (3-D scene starting after the deep link) may delay the first ones
    await expect.poll(async () => Number(await page.locator('[data-step]').textContent()), { timeout: 10_000 }).toBeGreaterThan(s1);
    const th = page.locator('[data-thermal]');
    await th.scrollIntoViewIfNeeded();
    await expect(page.locator('[data-amp]')).toHaveText(/0[.,]46/, { timeout: 20_000 });
    await page.locator('[data-th]').fill('14');
    await expect(page.locator('[data-amp]')).not.toHaveText(/0[.,]46/, { timeout: 20_000 });
    await expect(page.locator('[data-th-out]')).toHaveText('14 cm');
  });
});

test('mobile menu opens, traps nothing, closes with Escape', { tag: '@phone' }, async ({ page }) => {
  await page.goto('research/');
  const toggle = page.locator('[data-nav-toggle]');
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#nav-links a', { hasText: /Overview/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await page.locator('#nav-links a[hreflang="fr"]').click();
  await expect(page).toHaveURL(/\/fr\/research\/$/);
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('content is visible without animation', async ({ page }) => {
    const problems = watch(page);
    await page.goto('');
    await expect(page.locator('html')).toHaveClass(/reduced-motion/);
    await page.locator('#journey').scrollIntoViewIfNeeded();
    const op = await page.locator('#journey .timeline li').first().evaluate((el) => getComputedStyle(el).opacity);
    expect(Number(op)).toBe(1);
    expect(problems).toEqual([]);
  });
});
