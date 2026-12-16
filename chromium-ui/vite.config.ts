import { defineConfig } from 'vite';
import { resolve } from 'node:path';

process.env.VITE_KITE_SITE_URL ??= '';

export default defineConfig({
  base: './',
  server: { port: 5173, strictPort: true, fs: { allow: [resolve(__dirname, '..')] } },
  build: {
    outDir: 'dist-webui',
    target: 'chrome120',
    cssMinify: true,
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        settings: resolve(__dirname, 'settings.html'),
        downloads: resolve(__dirname, 'downloads.html'),
        newtab: resolve(__dirname, 'newtab.html'),
        browser: resolve(__dirname, 'browser.html'),
        extensions: resolve(__dirname, 'extensions.html'),
        'whats-new': resolve(__dirname, 'whats-new.html'),
        welcome: resolve(__dirname, 'welcome.html'),
        scratchpad: resolve(__dirname, 'scratchpad.html'),
        files: resolve(__dirname, 'files.html'),
        shield: resolve(__dirname, 'shield.html'),
        sync: resolve(__dirname, 'sync.html'),
        vpn: resolve(__dirname, 'vpn.html'),
        workspaces: resolve(__dirname, 'workspaces.html'),
      },
    },
  },
});
