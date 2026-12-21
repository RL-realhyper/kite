import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookmarksIn, readAny, readChromium, readFirefox, readHtml, unpackFirefox } from '../../chromium-ui/src/lib/bookmark-files.ts';

const link = (name) => ({ type: 'url', name, url: `https://${name}.example/` });

test('a Chromium bookmarks file keeps its folders and order', () => {
  const file = JSON.stringify({ roots: {
    bookmark_bar: { type: 'folder', name: 'Bookmarks bar', children: [link('one'), { type: 'folder', name: 'Weather', children: [link('two')] }] },
    other: { type: 'folder', name: 'Other bookmarks', children: [link('three')] },
    synced: { type: 'folder', name: 'Mobile bookmarks', children: [] },
  } });
  assert.deepEqual(readChromium(file), [
    { title: 'one', url: 'https://one.example/' },
    { title: 'Weather', children: [{ title: 'two', url: 'https://two.example/' }] },
    { title: 'Other bookmarks', children: [{ title: 'three', url: 'https://three.example/' }] },
  ]);
});

const firefox = JSON.stringify({ guid: 'root________', children: [
  { guid: 'menu________', title: 'menu', children: [{ title: 'Recent', uri: 'place:sort=8' }, { title: 'one', uri: 'https://one.example/' }] },
  { guid: 'toolbar_____', title: 'toolbar', children: [{ title: 'two', uri: 'https://two.example/' }] },
  { guid: 'mobile______', title: 'mobile', children: [] },
] });
const carried = [{ title: 'two', url: 'https://two.example/' }, { title: 'Bookmarks menu', children: [{ title: 'one', url: 'https://one.example/' }] }];

test('a Firefox backup puts the toolbar first and drops smart folders', () => {
  assert.deepEqual(readFirefox(firefox), carried);
});

function pack(text, blocks) {
  const size = Buffer.alloc(4);
  size.writeUInt32LE(Buffer.byteLength(text));
  return new Uint8Array(Buffer.concat([Buffer.from('mozLz40\0', 'latin1'), size, ...blocks]));
}

function plainBlock(text) {
  const bytes = Buffer.from(text);
  const extra = [];
  for (let left = bytes.length - 15; ; left -= 255) {
    extra.push(Math.min(left, 255));
    if (left < 255) break;
  }
  return Buffer.concat([Buffer.from([0xf0, ...extra]), bytes]);
}

test('packed Firefox backups are opened', () => {
  assert.deepEqual(readAny('bookmarks-2026-12-21_9.jsonlz4', pack(firefox, [plainBlock(firefox)])), carried);
  assert.equal(unpackFirefox(pack('abcabcabcabcZ', [Buffer.from([0x35, 97, 98, 99, 3, 0, 0x10, 90])])), 'abcabcabcabcZ');
});

test('damaged backups are refused', () => {
  assert.throws(() => unpackFirefox(new Uint8Array(20)));
  assert.throws(() => unpackFirefox(pack('abc', [Buffer.from([0x10, 97, 9, 0])])));
  assert.throws(() => unpackFirefox(pack('a', [Buffer.from([0x50, 97, 98])])));
});

test('an exported page keeps folders, and the bar comes first', () => {
  const page = `<!DOCTYPE NETSCAPE-Bookmark-file-1><H1>Bookmarks</H1><DL><p>
    <DT><H3>Reading</H3><DL><p><DT><A HREF="https://one.example/?a=1&amp;b=2">One &amp; two &#39;x&#39;</A></DL><p>
    <DT><H3 PERSONAL_TOOLBAR_FOLDER="true">Bookmarks bar</H3><DL><p><DT><A HREF="https://two.example/">Two</A><DT><H3>Empty</H3><DL><p></DL><p></DL><p>
    <DT><A HREF="https://three.example/">Three</A></DL>`;
  assert.deepEqual(readHtml(page), [
    { title: 'Two', url: 'https://two.example/' },
    { title: 'Empty', children: [] },
    { title: 'Reading', children: [{ title: "One & two 'x'", url: 'https://one.example/?a=1&b=2' }] },
    { title: 'Three', url: 'https://three.example/' },
  ].filter((node) => node.title !== 'Empty'));
});

test('the newest bookmarks file in a profile folder is used', () => {
  const named = (...names) => names.map((name) => ({ name }));
  assert.equal(bookmarksIn(named('History', 'Bookmarks', 'bookmarks-2026-01-01.jsonlz4')).name, 'Bookmarks');
  assert.equal(bookmarksIn(named('bookmarks-2026-01-01.jsonlz4', 'bookmarks-2026-12-01.jsonlz4')).name, 'bookmarks-2026-12-01.jsonlz4');
  assert.equal(bookmarksIn(named('History')), undefined);
});
