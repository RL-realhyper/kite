import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const built = join(root, 'chromium-ui', 'dist-webui');
const out = join(root, 'prototype');
const site = join(root, 'website', 'dist');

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


function prepare(html, { entry }) {
  let page = html.replace(/\s*<meta http-equiv="Content-Security-Policy"[^>]*>/i, '');
  page = page.replace('<head>', '<head>\n    <script src="./storage-fallback.js"></script>');
  if (entry) {
    page = page.replace(/<title>[^<]*<\/title>/, `<title>Kite browser prototype</title>`);
  }
  return page;
}

const SITE_FRAME = `(() => {
  const target = location.origin === 'null' ? '*' : location.origin;
  const send = (message) => { if (parent !== window) parent.postMessage(message, target); };
  const path = document.currentScript.dataset.path;
  const report = () => send({ type: 'kite-site', path: path + location.hash, title: document.title });
  report();
  addEventListener('load', () => document.dispatchEvent(new Event('astro:page-load')));
  addEventListener('hashchange', report);
  addEventListener('click', (event) => {
    const link = event.target.closest?.('a[href]');
    if (!link || !/^https?:/.test(link.getAttribute('href'))) return;
    event.preventDefault();
    send({ type: 'kite-navigate', url: link.href });
  }, true);
})();
`;

function embedPage(html, path) {
  const up = '../'.repeat(path.split('/').length - 2) || './';
  const local = (url) => {
    const [, file, rest] = /^\/([^?#]*)(.*)$/.exec(url);
    const skipped = /^source\/(files\/|.*\.tar\.gz)/.test(file);
    return skipped ? `https://getkite.pages.dev${url}` : `${up}${file === '' || file.endsWith('/') ? `${file}index.html` : file}${rest}`;
  };
  return html
    .replace(/<script type="module" src="[^"]*ClientRouter[^"]*"><\/script>/g, '')
    .replace(/<script\b(?![^>]*\bsrc=)[^>]*>[^<]*view-transition[^<]*<\/script>/g, '')
    .replace(/(href|src)="(\/(?!\/)[^"]*)"/g, (match, name, url) => `${name}="${local(url)}"`)
    .replace('<head>', `<head><script src="${up}../storage-fallback.js"></script>`)
    .replace('</head>', `<style>@view-transition { navigation: auto; }</style></head>`)
    .replace('</body>', `<script src="${up}site-frame.js" data-path="${path}"></script></body>`);
}

function embedSite() {
  if (!existsSync(join(site, 'index.html'))) return 0;
  const target = join(out, 'site');
  cpSync(site, target, { recursive: true, filter: (from) => !/[\\/](source[\\/]files|_headers|og\.png|404\.html|robots\.txt|sitemap\.xml)$|\.tar\.gz|-(cyrillic|vietnamese|symbols2)[^\\/]*\.woff2?$/.test(from) });
  writeFileSync(join(target, 'site-frame.js'), SITE_FRAME);
  let pages = 0;
  for (const name of readdirSync(target, { recursive: true }).map(String)) {
    const file = join(target, name);
    const slug = name.replaceAll('\\', '/');
    if (slug.endsWith('index.html')) {
      writeFileSync(file, embedPage(readFileSync(file, 'utf8'), `/${slug.slice(0, -'index.html'.length)}`));
      pages++;
    } else if (slug.endsWith('.css')) {
      writeFileSync(file, readFileSync(file, 'utf8').replaceAll('url(/_astro/', 'url('));
    }
  }
  return pages;
}

const PRIVATE_NOTICE = `<div class="content">
  <div class="icon">ICON</div>
  <h1>You’ve gone Incognito</h1>
  <p id="subtitle">Others who use this device won’t see your activity, so you can browse more privately. This won’t change how data is collected by websites you visit and the services they use, including Kite.</p>
  <div id="bulletpoints-wrapper">
    <div class="bulletpoints">Kite <em>won’t save</em>:<ul><li>Your browsing history</li><li>Cookies and site data</li><li>Information entered in forms</li></ul></div>
    <div class="bulletpoints">Your activity <em>might still be visible</em> to:<ul><li>Websites you visit</li><li>Your employer or school</li><li>Your internet service provider</li></ul></div>
  </div>
  <div id="cookie-controls"><em>Third-party cookies are blocked</em><br>Sites can’t use cookies that follow you across the web.</div>
</div>`;

const PRIVATE_LAYOUT = `
  body { display: grid; font-family: var(--kite-font-family-ui); margin: 0; min-height: 100vh; place-items: center; }
  .content { box-sizing: border-box; padding: 32px 24px; width: 100%; }
  .icon { display: grid; margin: 0 auto 20px; place-items: center; }
  .icon svg { color: #f5f7ff; height: 52px; width: 52px; }
  h1 { margin: 0 0 10px; text-align: center; }
  #subtitle { margin: 0 0 22px; }
  #bulletpoints-wrapper { display: flex; flex-wrap: wrap; }
  ul { margin-bottom: 0; padding-inline-start: 18px; }
  html[data-theme='oled'] { --kite-top: #000; --kite-middle: #000; --kite-low: #080b18; --kite-glow: #6fb1ff1f; }
`;

function privatePage() {
  const theme = readdirSync(join(out, 'assets')).find((name) => /^theme-.*\.css$/.test(name));
  const icon = readFileSync(join(root, 'assets', 'icons', 'private.svg'), 'utf8');
  const look = readFileSync(join(root, 'engine', 'kite', 'pages', 'incognito.css'), 'utf8');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>New Incognito tab</title>
<link rel="stylesheet" href="./assets/${theme}">
<style>${look}${PRIVATE_LAYOUT}</style>
<script>try { if (parent.document.documentElement.dataset.theme === 'oled') document.documentElement.dataset.theme = 'oled'; } catch {}</script>
</head>
<body>${PRIVATE_NOTICE.replace('ICON', icon)}</body>
</html>
`;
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
writeFileSync(join(out, 'private.html'), privatePage());
const sitePages = embedSite();
console.log(`Prototype ready in prototype/ (${readdirSync(out).length} entries, ${sitePages} website pages). Open prototype/index.html through a local server or publish the folder.`);
