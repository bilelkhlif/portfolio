// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://bilelkhlif.github.io',
  base: '/portfolio',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'auto' },
  compressHTML: true,
  vite: {
    build: { chunkSizeWarningLimit: 900, assetsInlineLimit: 2048 },
  },
});
