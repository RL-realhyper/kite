import { existsSync, globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LANGUAGES } from './languages.mjs';
import { eachSegment, parse, serialize } from './html.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = join(ROOT, 'website', 'dist');
const MEMORY = join(ROOT, 'i18n');
const ENOUGH = 0.97;
const ASSET = /\.[a-z0-9]{2,5}$/i;

export const pagePath = (file) => `/${file.replaceAll('\\', '/').replace(/index\.html$/, '')}`;

export function readMemory(id, folder = MEMORY) {
  const path = join(folder, `${id}.json`);
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
}

export function collect(html) {
  const found = new Set();
  eachSegment(parse(html), (source) => { found.add(source); return undefined; });
  return found;
}

export function localPath(path, id) {
  return id === 'en' ? path : `/${id}${path}`;
}

export function localize(href, id) {
  if (id === 'en' || !href.startsWith('/') || href.startsWith('//') || href.startsWith('/source/files')) return href;
  const [path] = href.split(/[?#]/);
  return ASSET.test(path) || path.startsWith('/_astro/') ? href : `/${id}${href}`;
}

export function menu(path, current, languages) {
  return languages.map(({ id, name }) => `<a href="${localPath(path, id)}" lang="${id}" hreflang="${id}" data-language="${id}" data-astro-reload translate="no"${id === current ? ' aria-current="true"' : ''}>${name}</a>`).join('');
}

export function translatePage(html, path, language, memory, languages, site) {
  let page = html;
  if (language.id !== 'en') {
    const root = parse(html);
    eachSegment(root, (source) => memory[source]);
    page = serialize(root)
      .replace(/(<a\s[^>]*?\bhref=")([^"]*)"/g, (whole, start, href) => `${start}${localize(href, language.id)}"`)
      .replace('<html lang="en"', `<html lang="${language.id}"`);
  }
  const address = (id) => new URL(localPath(path, id), site).href;
  const links = languages.length > 1 ? [...languages.map(({ id }) => `<link rel="alternate" hreflang="${id}" href="${address(id)}">`), `<link rel="alternate" hreflang="x-default" href="${address('en')}">`].join('') : '';
  return page
    .replace(/(<link rel="canonical" href=")[^"]*"/, `$1${address(language.id)}"`)
    .replace(/(<meta property="og:url" content=")[^"]*"/, `$1${address(language.id)}"`)
    .replace('</head>', `${links}</head>`)
    .replace(/<html /, `<html data-languages="${languages.map(({ id }) => id).join(' ')}" `)
    .replace(/(<div[^>]*\bdata-language-list\b[^>]*>)(<\/div>)/, (whole, open, close) => `${open}${menu(path, language.id, languages)}${close}`)
    .replace(/(<span[^>]*\bdata-language-name\b[^>]*>)[^<]*/, (whole, open) => `${open}${language.name}`)
    .replace(/(<details[^>]*\bdata-language-menu\b[^>]*?)\s+hidden(?:="[^"]*")?/, languages.length > 1 ? '$1' : '$&');
}

export function ready(sources, memory) {
  const wanted = [...sources];
  return wanted.length > 0 && wanted.filter((source) => source in memory).length / wanted.length >= ENOUGH;
}

function build() {
  const files = globSync('**/*.html', { cwd: DIST }).filter((file) => file !== '404.html');
  const pages = files.map((file) => ({ file, path: pagePath(file), html: readFileSync(join(DIST, file), 'utf8') }));
  const site = /<link rel="canonical" href="(https?:\/\/[^/"]+)/.exec(pages[0].html)[1];
  const sources = new Set(pages.flatMap(({ html }) => [...collect(html)]));
  const memories = new Map(LANGUAGES.map(({ id }) => [id, readMemory(id)]));
  const languages = [{ id: 'en', name: 'English' }, ...LANGUAGES.filter(({ id }) => ready(sources, memories.get(id)))];
  for (const language of languages) {
    for (const { path, html } of pages) {
      const target = join(DIST, localPath(path, language.id), 'index.html');
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, translatePage(html, path, language, memories.get(language.id) ?? {}, languages, site));
    }
  }
  const sitemap = join(DIST, 'sitemap.xml');
  if (languages.length > 1 && existsSync(sitemap)) {
    writeFileSync(sitemap, readFileSync(sitemap, 'utf8').replace(/<url><loc>([^<]*)<\/loc><\/url>/g, (whole, address) => languages.map(({ id }) => `<url><loc>${new URL(localPath(new URL(address).pathname, id), site).href}</loc></url>`).join('')));
  }
  console.log(`Website languages: ${languages.map(({ name }) => name).join(', ')} (${sources.size} texts, ${pages.length} pages each)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) build();
