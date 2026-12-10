import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const built = join(root, 'chromium-ui', 'dist-webui');
const out = join(root, 'prototype');

const STORAGE_FALLBACK = `(() => {
  const memory = () => {
    const items = new Map();
    return {
      get length() { return items.size; },
      key: (index) => [...items.keys()][index] ?? null,
      getItem: (key) => (items.has(String(key)) ? items.get(String(key)) : null),
      setItem: (key, value) => { items.set(String(key), String(value)); },
      removeItem: (key) => { items.delete(String(key)); },
      clear: () => items.clear(),
    };
  };
  for (const name of ['localStorage', 'sessionStorage']) {
    try {
      const store = window[name];
      store.setItem('kite-probe', '1');
      store.removeItem('kite-probe');
    } catch {
      try { Object.defineProperty(window, name, { value: memory(), configurable: true }); } catch {}
    }
  }
})();
`;

const SEARCH = 'A working preview of the Kite browser window: tabs, tab groups, an address bar with a tracker shield, a live-sky new tab page, settings, downloads, extensions and a VPN panel. Websites open as sample pages, with a link to the real site. Looks like a calm, cloudy desktop web browser.';

function prepare(html, { entry }) {
  let page = html.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/i, '');
  page = page.replace('<head>', '<head>\n    <script src="./storage-fallback.js"></script>');
  if (entry) {
    page = page.replace(/<title>[^<]*<\/title>/, `<title>Kite browser prototype</title>\n    <meta name="claude:search" content="${SEARCH}" />`);
  }
  return page;
}

if (!existsSync(join(built, 'browser.html'))) {
  console.error('Build the pages first: npm run ui:build');
  process.exit(1);
}
rmSync(out, { recursive: true, force: true });
cpSync(built, out, { recursive: true });
writeFileSync(join(out, 'storage-fallback.js'), STORAGE_FALLBACK);
for (const name of readdirSync(out).filter((file) => file.endsWith('.html'))) {
  const path = join(out, name);
  writeFileSync(path, prepare(readFileSync(path, 'utf8'), { entry: false }));
}
writeFileSync(join(out, 'index.html'), prepare(readFileSync(join(built, 'browser.html'), 'utf8'), { entry: true }));
console.log(`Prototype ready in prototype/ (${readdirSync(out).length} entries). Open prototype/index.html through a local server or publish the folder.`);
