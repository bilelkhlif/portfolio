// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://bilelkhlif.github.io',
  base: '/portfolio',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'always' },
  compressHTML: true,
  vite: {
    build: { chunkSizeWarningLimit: 900, assetsInlineLimit: 2048, sourcemap: true },
  },
});
