# Bilel Khlif — research portfolio

**Live:** https://bilelkhlif.github.io/portfolio/ · French: https://bilelkhlif.github.io/portfolio/fr/

An immersive, bilingual research portfolio — *Every image passes through an atmosphere* — with a fast conventional
research index alongside it.

- `/` — scroll-driven experience: Earth with ray-marched atmospheric scattering → descent → a personal photograph
  reconstructed in 2.5-D from monocular depth → physically motivated degradations of that photo → research outputs.
- `/research/` — conventional index: case studies, searchable project archive, education.
- `/projects/<slug>/` — case studies (problem, contribution, method, verified results, limitations).
- `/cesbio/`, `/onera/` — targeted research briefs. Every page also exists under `/fr/`.

## Stack

Astro (static output) · three.js with hand-written GLSL (no post-processing library) · vanilla TypeScript.
No analytics, no cookies. WebGL2 is optional: without it the site falls back to static images.

## Develop

```bash
npm install
npm run dev        # http://localhost:4321/portfolio/
npm run build      # -> dist/
```

## Test

Playwright regression suite (`tests/`): every page in both languages, direct section links, reload and
back/forward, language switching, the interactive demos, video comparators, mobile menu, reduced motion,
no-WebGL and lost-context fallbacks, failed media, throttled network, 17 viewport sizes and screenshot
baselines. Projects: Chrome, Edge, Firefox, WebKit, Pixel 7 (Chrome), iPhone 14 and iPad (WebKit emulation).

```bash
npx playwright install firefox webkit          # once
npm run build && npx playwright test           # against the local production build
BASE_URL=https://bilelkhlif.github.io/portfolio/ npx playwright test   # against the live site
```

Device projects are emulations in desktop engines, not physical phones. Tests that only apply to some
projects carry a tag (`@chrome`, `@desktop-engines`, `@baseline`, `@phone`, `@not-phone`); each project's
`grepInvert` in `playwright.config.ts` leaves the others out, so they are not scheduled rather than reported
as skipped.

## Deploy

GitHub Pages serves the `gh-pages` branch. `scripts/deploy.sh` builds the site and commits `dist/` to that branch.

## Sources and credits

- Earth: NASA Blue Marble Next Generation (Dec. 2004) and Black Marble 2016 — public domain; clouds: Solar System Scope (CC BY 4.0).
- Stars: Yale Bright Star Catalogue, 5th revised edition (5,080 stars brighter than V = 6).
- Photo depth: Depth Anything V2 (Small); masks: Faster R-CNN boxes (plus a few manual point prompts) prompting SAM (ViT-B). Processing scripts were run offline.
- Blur UAV videos: from the project page (bilelkhlif.github.io/sim-AthraX), re-encoded.
- All project numbers come from the linked repositories or from re-running their code.
