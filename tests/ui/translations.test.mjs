import assert from 'node:assert/strict';
import test from 'node:test';
import { readTemplate } from '../../chromium-ui/src/lib/i18n-text.ts';
import { eachSegment, parse, serialize } from '../../tools/i18n/html.mjs';
import { LANGUAGES, needsTranslation } from '../../tools/i18n/languages.mjs';
import { collect, finder, localize, ready, translatePage } from '../../tools/i18n/site.mjs';
import { problem, prompt, tidy, translate } from '../../tools/i18n/translate.mjs';
import { allSplitSentences, splitSentences } from '../../tools/i18n/split.mjs';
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

const de = LANGUAGES[0];
const ja = LANGUAGES.find(({ id }) => id === 'ja');

test('names, numbers and addresses are never translated alone', () => {
  for (const text of ['Kite', 'Chrome', '42', 'npm/test', '—', '@vanekite', 'security.txt']) assert.equal(needsTranslation(text), false, text);
});

test('bad translations are caught', () => {
  const source = 'Open the <a id="0">guide</a> in Kite';
  assert.equal(problem(source, 'Öffne die <a id="0">Anleitung</a> in Kite', de), '');
  assert.equal(problem(source, 'Öffne die Anleitung in Kite', de), 'tags changed');
  assert.equal(problem(source, 'Öffne die <a id="0">Anleitung</a> im Drachen', de), 'Kite is missing');
  assert.equal(problem('You have {0} files', 'Du hast Dateien', de), 'placeholders changed');
  assert.equal(problem('Save', 'Hier ist die Übersetzung, die du wolltest: Speichern, oder auch Sichern', de), 'strange length');
  assert.equal(problem('Choose your language', 'Choose your language', ja), 'wrong alphabet');
  assert.equal(problem('Save', 'Speichern\n\nHinweis', de), 'several lines');
});

test('small habits of the model are cleaned up', () => {
  assert.equal(tidy('Save', ' "Speichern." '), 'Speichern');
  assert.equal(tidy('Done.', 'Fertig.'), 'Fertig.');
  assert.equal(tidy('“Soon” marks it', '„Bald“ markiert es'), '„Bald“ markiert es');
});

test('a failed answer is asked again, then translated in pieces, then left in English', async () => {
  const answers = ['Öffne die Anleitung', 'Öffne', 'Öffne', 'Öffne die', 'Anleitung'];
  const asked = [];
  const result = await translate('Open the <a id="0">guide</a>', de, async (text) => { asked.push(text); return answers.shift(); });
  assert.deepEqual(result, { text: 'Öffne die <a id="0">Anleitung</a>', pieced: true });
  assert.equal(asked.length, 5);
  assert.deepEqual(await translate('Choose a place', de, async () => ''), { reason: 'empty' });
  assert.match(prompt('Save', de, true), /English \(en\) to German \(de\)[\s\S]*\n\n\nSave$/);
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

test('no sentence in Kite is cut in two by a value', () => {
  assert.deepEqual(splitSentences('html`<p>You have ${n} files</p>`'), ['You have {n} files']);
  assert.deepEqual(allSplitSentences(), []);
});

test('a text that only differs in its numbers reuses the translation', () => {
  const find = finder({ '17 changes': '17 Änderungen', '1 change': '1 Änderung', '17 December 2026': '17. Dezember 2026', 'Save {0}': 'Speichern' });
  assert.equal(find('18 changes'), '18 Änderungen');
  assert.equal(find('18 December 2026'), '18. Dezember 2026');
  assert.equal(find('18 files'), undefined);
  assert.equal(find('1 changes'), undefined);
});

test('the model gets context, and its habits are caught', () => {
  assert.match(prompt('Mist', de, true), /name of a colour/);
  assert.match(prompt('With a 12-word code', de, true), /made of 12 words/);
  assert.equal(problem('Features', 'Funktionen oder Eigenschaften oder Merkmale', de), 'several alternatives');
  assert.equal(problem('Run npm', 'Führe `npm` aus', de), 'code marks added');
  assert.equal(tidy('Greet me as', 'Begrüße mich als:'), 'Begrüße mich als');
  assert.equal(tidy('Loading…', 'Lädt...'), 'Lädt…');
});
