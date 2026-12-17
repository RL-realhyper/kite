import { defineConfig } from 'vite';
import { resolve } from 'node:path';

process.env.VITE_KITE_SITE_URL ??= '';

export default defineConfig(({ mode }) => {
  const demo = mode === 'demo';
  if (demo) process.env.VITE_KITE_DEMO = '1';
  const page = (name: string) => resolve(__dirname, `${name}.html`);
  return {
    base: './',
    publicDir: demo ? false : 'public',
    server: { port: 5173, strictPort: true, fs: { allow: [resolve(__dirname, '..')] } },
    build: {
      outDir: demo ? resolve(__dirname, '../website/public/demo/app') : 'dist-webui',
      emptyOutDir: true,
      target: 'chrome120',
      cssMinify: true,
      assetsInlineLimit: demo ? 0 : undefined,
      rollupOptions: {
        input: demo ? { newtab: page('newtab') } : {
          index: page('index'),
          settings: page('settings'),
          downloads: page('downloads'),
          newtab: page('newtab'),
          browser: page('browser'),
          extensions: page('extensions'),
          'whats-new': page('whats-new'),
          welcome: page('welcome'),
          scratchpad: page('scratchpad'),
          files: page('files'),
          panel: page('panel'),
          passwords: page('passwords'),
          shield: page('shield'),
          sync: page('sync'),
          translator: page('translator'),
          vpn: page('vpn'),
          workspaces: page('workspaces'),
        },
      },
    },
  };
});
