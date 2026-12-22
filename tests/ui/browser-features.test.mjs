import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOOKMARKS_KEY, BookmarkStore, ROOT_ID } from '../../chromium-ui/src/lib/bookmarks.ts';
import { USER_AGENT_PRESETS, UserAgentStore, cleanUserAgent } from '../../chromium-ui/src/lib/user-agent.ts';
import { fileKind, fileNameOf, parseInline, parseMarkdown, parseTable } from '../../chromium-ui/src/lib/local-files.ts';
import { LOAD_ERRORS, errorFor, olderCopies } from '../../chromium-ui/src/lib/load-errors.ts';

const memory = (seed = {}) => {
  const data = new Map(Object.entries(seed));
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), data };
};
const emptyBar = () => memory({ [BOOKMARKS_KEY]: JSON.stringify({ id: ROOT_ID, kind: 'folder', title: 'Bookmarks bar', children: [] }) });

test('bookmarks nest, move between folders and survive a reload', () => {
  const storage = emptyBar();
  const store = new BookmarkStore(storage);
  const outer = store.addFolder('Outer');
  const inner = store.addFolder('Inner', outer.id);
  const page = store.add('https://example.com/', 'Example', inner.id);
  assert.deepEqual(store.pathTo(page.id), [outer.id, inner.id]);
  assert.equal(store.move(page.id, ROOT_ID, outer.id), true);
  assert.deepEqual(store.root.children.map((node) => node.title), ['Example', 'Outer']);
  assert.equal(new BookmarkStore(storage).has('https://example.com/'), true);
});

test('a folder cannot be moved into itself or its own children', () => {
  const store = new BookmarkStore(emptyBar());
  const outer = store.addFolder('Outer');
  const inner = store.addFolder('Inner', outer.id);
  assert.equal(store.move(outer.id, inner.id), false);
  assert.equal(store.move(outer.id, outer.id), false);
  assert.equal(store.find(inner.id).parent.id, outer.id);
});

test('bookmarks refuse script addresses, also from saved data', () => {
  const store = new BookmarkStore(emptyBar());
  assert.equal(store.add('javascript:alert(1)', 'Bad'), null);
  const tampered = memory({ [BOOKMARKS_KEY]: JSON.stringify({ id: ROOT_ID, kind: 'folder', title: 'x', children: [{ id: 'a', kind: 'link', title: 'Bad', url: 'javascript:alert(1)' }] }) });
  assert.equal(new BookmarkStore(tampered).has('javascript:alert(1)'), false);
});

test('a user agent applies to one site and resets cleanly', () => {
  const store = new UserAgentStore(memory());
  store.set('example.com', 'firefox-windows');
  assert.match(store.get('example.com').value, /Firefox/);
  assert.equal(store.get('example.org').preset, 'default');
  store.set('example.com', 'default');
  assert.deepEqual(store.list(), []);
  assert.equal(new Set(USER_AGENT_PRESETS.map((item) => item.id)).size, USER_AGENT_PRESETS.length);
});

test('a custom user agent cannot smuggle extra headers', () => {
  assert.equal(cleanUserAgent('Agent/1.0\r\nX-Evil: 1'), 'Agent/1.0X-Evil: 1');
  assert.equal(cleanUserAgent('a'.repeat(900)).length, 400);
});

test('files are recognised by type and name', () => {
  assert.equal(fileKind('photo.PNG'), 'image');
  assert.equal(fileKind('notes.md', 'text/plain'), 'markdown');
  assert.equal(fileKind('main.rs'), 'text');
  assert.equal(fileKind('setup.exe'), 'unknown');
  assert.equal(fileNameOf('kite://file/ab12/My%20file.txt'), 'My file.txt');
});

test('tables keep quoted commas, quotes and line breaks', () => {
  assert.deepEqual(parseTable('name,note\r\n"Smith, J","said ""hi""\nthen left"\r\n'), [['name', 'note'], ['Smith, J', 'said "hi"\nthen left']]);
});

test('markdown splits into safe blocks', () => {
  const blocks = parseMarkdown('# Title\n\nOne\ntwo\n\n- a\n- b\n\n```\n<script>\n```\n> quote\n\n---');
  assert.deepEqual(blocks.map((block) => block.kind), ['heading', 'paragraph', 'list', 'code', 'quote', 'rule']);
  assert.equal(blocks[1].text, 'One two');
  assert.equal(blocks[3].text, '<script>');
});

test('inline markdown shows link text but never an address', () => {
  assert.deepEqual(parseInline('a **b** `c` *d* [e](javascript:x)').map((part) => [part.kind, part.text]), [['text', 'a '], ['bold', 'b'], ['text', ' '], ['code', 'c'], ['text', ' '], ['italic', 'd'], ['text', ' '], ['text', 'e']]);
});

test('each load problem has its own page', () => {
  assert.equal(errorFor('https://nowhere.invalid/', true), 'dns');
  assert.equal(errorFor('https://expired.example/', true), 'certificate');
  assert.equal(errorFor('https://example.com/', false), 'offline');
  assert.equal(errorFor('https://example.com/', true), null);
  assert.equal(errorFor('kite://error/timeout', true), 'timeout');
  assert.deepEqual(olderCopies('https://me:secret@old.example/2019?page=2#top', 'dns'), {
    latest: 'https://web.archive.org/web/https://old.example/2019?page=2',
    all: 'https://web.archive.org/web/*/https://old.example/2019?page=2',
  });
  for (const [url, kind] of [['https://old.example/', 'certificate'], ['http://192.168.1.1/', 'dns'], ['http://printer/', 'dns'], ['kite://error/dns', 'dns']]) assert.equal(olderCopies(url, kind), null);
  for (const copy of Object.values(LOAD_ERRORS)) assert.ok(copy.title && copy.tips.length && copy.code);
});
