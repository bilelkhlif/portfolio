import { defineConfig, devices } from '@playwright/test';

// BASE_URL=https://bilelkhlif.github.io/portfolio/ npx playwright test   -> runs against the live site
const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:4321/portfolio/';
const gpu = ['--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];

export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  expect: { timeout: 15_000, toHaveScreenshot: { maxDiffPixelRatio: 0.03 } },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  retries: 1,
  reporter: [['list'], ['json', { outputFile: 'test-results/results.json' }], ['html', { open: 'never', outputFolder: 'test-results/html' }]],
  use: { baseURL: BASE_URL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: process.env.BASE_URL ? undefined : {
    command: 'npm run preview -- --port 4321 --host 127.0.0.1',
    url: 'http://127.0.0.1:4321/portfolio/',
    reuseExistingServer: true,
    timeout: 60_000,
  },
  // Each project runs only the tests that apply to it (no by-design skips in the report):
  //   @chrome           chrome only (engine-specific launches, very large viewports)
  //   @desktop-engines  chrome, firefox, webkit (full size matrix, desktop composition)
  //   @baseline         chrome, webkit, iphone-webkit (screenshot baselines)
  //   @phone            android-chrome, iphone-webkit;  @not-phone: every other project
  projects: [
    { name: 'chrome', grepInvert: /@phone\b/, use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 900 }, launchOptions: { args: gpu } } },
    { name: 'edge', grepInvert: /@chrome\b|@desktop-engines|@baseline|@phone\b/, use: { ...devices['Desktop Edge'], channel: 'msedge', viewport: { width: 1366, height: 768 }, launchOptions: { args: gpu } } },
    { name: 'firefox', grepInvert: /@chrome\b|@baseline|@phone\b/, use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 720 } } },
    { name: 'webkit', grepInvert: /@chrome\b|@phone\b/, use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 } } },
    { name: 'android-chrome', grepInvert: /@chrome\b|@desktop-engines|@baseline|@not-phone/, use: { ...devices['Pixel 7'], channel: 'chrome', launchOptions: { args: gpu } } },
    { name: 'iphone-webkit', grepInvert: /@chrome\b|@desktop-engines|@not-phone/, use: { ...devices['iPhone 14'] } },
    { name: 'ipad-webkit', grepInvert: /@chrome\b|@desktop-engines|@baseline|@phone\b/, use: { ...devices['iPad (gen 7)'] } },
  ],
});
