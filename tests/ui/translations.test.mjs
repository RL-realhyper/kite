import assert from 'node:assert/strict';
import test from 'node:test';
import { readTemplate } from '../../chromium-ui/src/lib/i18n-text.ts';
import { eachSegment, parse, serialize } from '../../tools/i18n/html.mjs';
import { LANGUAGES, needsTranslation, protect, unprotect } from '../../tools/i18n/languages.mjs';
import { collect, localize, ready, translatePage } from '../../tools/i18n/site.mjs';
import { endpoint, explain, plan, translateBatch } from '../../tools/i18n/translate.mjs';
import { escapeText, stringsIn, unescapeText } from '../../tools/i18n/ui.mjs';

const page = '<!DOCTYPE html><html lang="en"><head><title>Help</title><link rel="canonical" href="https://kite.example/help/"><meta name="description" content="About help"><meta property="og:url" content="https://kite.example/help/"></head><body><nav><a class="x" href="/vpn/"><svg><path d="M0 0"/></svg>Read more</a></nav><p>Open the <a href="/docs/?a=1#b" data-x="1">guide</a> or run <code>npm test</code>.</p><a href="/kite.svg" aria-label="Get the logo"></a><script>const a = "<p>Not text</p>";</script><details class="l" data-language-menu hidden><summary><span data-language-name translate="no">English</span></summary><div class="c" data-language-list></div></details></body></html>';
const german = { Help: 'Hilfe', 'About help': 'Über Hilfe', 'Read more': 'Mehr lesen', 'Open the <a id="0">guide</a> or run <i id="1" translate="no">npm test</i>.': 'Führe <i id="1" translate="no">npm test</i> aus oder öffne die <a id="0">Anleitung</a>.', 'Get the logo': 'Logo "holen"' };

test('sentences are found whole, with links inside them', () => {
  assert.deepEqual([...collect(page)].sort(), Object.keys(german).sort());
  assert.equal(serialize(parse(page)), page);
});

test('a translated page keeps its links, code and scripts', () => {
  const languages = [{ id: 'en', name: 'English' }, { id: 'de', name: 'Deutsch' }];
  const result = translatePage(page, '/help/', languages[1], german, languages, 'https://kite.example');
  assert.match(result, /<p>Führe <code>npm test<\/code> aus oder öffne die <a href="\/de\/docs\/\?a=1#b" data-x="1">Anleitung<\/a>\.<\/p>/);
  assert.match(result, /<html data-languages="en de" lang="de"/);
  assert.match(result, /href="\/de\/vpn\/"><svg><path d="M0 0"\/><\/svg>Mehr lesen/);
  assert.match(result, /aria-label="Logo &quot;holen&quot;"/);
  assert.match(result, /rel="canonical" href="https:\/\/kite\.example\/de\/help\/"/);
  assert.match(result, /hreflang="x-default" href="https:\/\/kite\.example\/help\/"/);
  assert.match(result, /const a = "<p>Not text<\/p>";/);
  assert.match(result, /data-language-menu><summary><span data-language-name translate="no">Deutsch/);
  assert.match(result, /<a href="\/help\/" lang="en"[^>]*>English<\/a><a href="\/de\/help\/" lang="de"[^>]*aria-current="true">Deutsch/);
});

test('a translation that loses a link is not used', () => {
  const root = parse('<body><p>Open the <a href="/x/">guide</a> now</p></body>');
  eachSegment(root, () => 'Öffne jetzt');
  assert.equal(serialize(root), '<body><p>Open the <a href="/x/">guide</a> now</p></body>');
});

test('files and other sites keep their address', () => {
  for (const href of ['/favicon.svg', '/_astro/a.js', 'https://mullvad.net/', '#main', '/source/files/a']) assert.equal(localize(href, 'de'), href);
  assert.equal(localize('/', 'pt-br'), '/pt-br/');
});

test('a language appears only when it is nearly complete', () => {
  const sources = Array.from({ length: 100 }, (_, i) => `t${i}`);
  const some = (n) => Object.fromEntries(sources.slice(0, n).map((source) => [source, 'x']));
  assert.equal(ready(sources, some(96)), false);
  assert.equal(ready(sources, some(97)), true);
  assert.equal(ready([], {}), false);
});

test('names are protected and never translated alone', () => {
  assert.equal(unprotect(protect('Kite and <a id="0">Mullvad VPN</a>')), 'Kite and <a id="0">Mullvad VPN</a>');
  assert.match(protect('Open Kite'), /Open <b translate="no">Kite<\/b>/);
  assert.equal(protect('Kitesurfing'), 'Kitesurfing');
  for (const text of ['Kite', 'Chrome', '42', 'npm/test', '—']) assert.equal(needsTranslation(text), false, text);
});

test('the free allowance is never overrun, and started languages come first in line', () => {
  const sources = ['a'.repeat(50_000)];
  const jobs = plan(sources, new Map([['es', { old: 'viejo' }]]), 190_000, LANGUAGES.slice(0, 5));
  assert.deepEqual(jobs.map(({ language }) => language.id), ['de', 'es']);
  assert.equal(plan(sources, new Map([['de', { [sources[0]]: 'x' }]]), 0, LANGUAGES.slice(0, 1)).length, 0);
});

test('requests keep the key in the header and problems are explained', async () => {
  let seen;
  const send = async (url, options) => { seen = { url, ...options }; return { ok: true, status: 200, json: async () => ({ translations: [{ text: 'Öffne <b translate="no">Kite</b>' }] }) }; };
  assert.deepEqual(await translateBatch(['Open Kite'], LANGUAGES[0], 'abc:fx', send), ['Öffne Kite']);
  assert.equal(seen.url, 'https://api-free.deepl.com/v2/translate');
  assert.ok(!seen.url.includes('abc') && !seen.body.includes('abc') && seen.headers.Authorization.endsWith('abc:fx'));
  assert.equal(endpoint('abc'), 'https://api.deepl.com');
  await assert.rejects(translateBatch(['x'], LANGUAGES[0], 'k', async () => ({ ok: false, status: 456 })), /used up/);
  assert.match(explain(403), /DEEPL_API_KEY/);
});

test('browser texts are found in templates, choices and settings', () => {
  const source = "const a = html`<p class=\"x\">Hello there ${name} and <b>more words</b></p><kite-button label=\"Close it\" tone=\"Ghost\">${open ? 'Hide this' : 'Show this'}</kite-button>`; const row = { key: 'a.b', label: 'Dark mode', kind: 'toggle' }; t('Saved {0} files');";
  assert.deepEqual([...stringsIn(source)].sort(), ['Close it', 'Dark mode', 'Hello there', 'Hide this', 'Saved {0} files', 'Show this', 'and', 'more words'].sort());
});

test('templates keep their holes and only text places are translated', () => {
  const { strings, spots } = readTemplate(['<a class="', '" title="Open" aria-label=', '>Open ', '</a><style>', '</style>'], (text) => ({ Open: 'Öffnen & <los>' })[text] ?? text);
  assert.deepEqual(spots, ['other', 'attribute', 'text', 'other']);
  assert.equal(strings[1], '" title="Öffnen &amp; &lt;los>" aria-label=');
  assert.equal(strings[2], '>Öffnen &amp; &lt;los> ');
  assert.equal(unescapeText(escapeText('a & b < c')), 'a & b < c');
});
