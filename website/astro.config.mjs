import { defineConfig } from 'astro/config';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const brand = JSON.parse(readFileSync(new URL('../brand.json', import.meta.url), 'utf8'));

export default defineConfig({
  site: process.env.SITE_URL || brand.siteUrl,
  output: 'static',
  trailingSlash: 'ignore',
  build: { format: 'directory', inlineStylesheets: 'auto' },
  compressHTML: true,
  devToolbar: { enabled: false },
  vite: {
    server: { fs: { allow: [root] } },
    build: { assetsInlineLimit: 2048 },
  },
});
