import { defineConfig } from 'vite';
import { resolve } from 'node:path';

process.env.VITE_KITE_SITE_URL ??= '';

const PAGE_NAMES = ['document', 'location', 'CSS', 'CSSStyleSheet', 'innerWidth', 'innerHeight'];
const PAGE_CALLS = ['matchMedia', 'addEventListener', 'removeEventListener'];

const pageScripts = {
  name: 'kite-page-scripts',
  transform(code: string, id: string) {
    if (!/engine\/shield\/(hide|picker)\.js$/.test(id)) return;
    const calls = PAGE_CALLS.map((name) => `const ${name} = page.${name}.bind(page);`).join('');
    return { code: `export default (page) => { const { ${PAGE_NAMES.join(', ')} } = page; ${calls} const globalThis = page; return ${code.trim()}; };`, map: null };
  },
};

export default defineConfig(({ mode }) => {
  const demo = mode === 'demo';
  if (demo) process.env.VITE_KITE_DEMO = '1';
  const page = (name: string) => resolve(__dirname, `${name}.html`);
  return {
    base: './',
    plugins: [pageScripts],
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
          containers: page('containers'),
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
          'saved-passwords': page('saved-passwords'),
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
