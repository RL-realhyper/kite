import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { ingest } from '../../tools/assets/ingest-figma-export.mjs';
import { writeIco, readIcoDirectory, writeIcns, readIcns, ICNS_TYPES, pngSize } from '../../tools/assets/containers.mjs';
import { renderPng, buildAppIcons } from '../../tools/assets/app-icons.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const fixture = JSON.parse(readFileSync(join(here, 'fixtures', 'export.json'), 'utf8'));

function svgFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.svg') && f !== 'sprite.svg').map((f) => join(dir, f));
}

function checkIcon(file, svg) {
  assert.match(svg, /viewBox="0 0 24 24"/, `${file}: viewBox must be 0 0 24 24`);
  assert.match(svg, /currentColor/, `${file}: must use currentColor`);
  const widths = [...svg.matchAll(/stroke-width="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(widths.length > 0, `${file}: must have a stroke-width`);
  for (const w of widths) assert.equal(w, '1.75', `${file}: stroke-width must be 1.75`);
  assert.doesNotMatch(svg, /#[0-9a-f]{3,8}\b|\b(?:black|white)\b/i, `${file}: no hard-coded colours`);
  for (const bad of [/<style[\s>]/i, /<script[\s>]/i, /<image[\s>]/i, /<foreignObject[\s>]/i, /href\s*=\s*["']https?:/i]) {
    assert.doesNotMatch(svg, bad, `${file}: forbidden content ${bad}`);
  }
}

function checkArt(file, svg) {
  assert.doesNotMatch(svg, /<script[\s>]/i, `${file}: no script`);
  assert.doesNotMatch(svg, /<foreignObject[\s>]/i, `${file}: no foreignObject`);
  assert.doesNotMatch(svg, /(?:href|src)\s*=\s*["']https?:/i, `${file}: no external references`);
  assert.doesNotMatch(svg, /data:image\/(?:png|jpe?g|webp|gif)/i, `${file}: no embedded raster`);
}

test('(a) checked-in icons follow the icon rules', (t) => {
  const files = svgFiles(join(root, 'assets', 'icons'));
  if (files.length === 0) return t.skip('no icons exported yet');
  for (const f of files) checkIcon(f, readFileSync(f, 'utf8'));
});

test('(b) checked-in art is self-contained and script-free', (t) => {
  const files = svgFiles(join(root, 'assets', 'art'));
  if (files.length === 0) return t.skip('no art exported yet');
  for (const f of files) checkArt(f, readFileSync(f, 'utf8'));
});

test('(c) ICO writer: header, entry count, sizes, offsets', () => {
  const sizes = [16, 32, 48, 256];
  const pngs = sizes.map((s) => renderPng(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="#2F6BFF"/></svg>`, s));
  const ico = writeIco(pngs);
  const dir = readIcoDirectory(ico);
  assert.equal(dir.reserved, 0);
  assert.equal(dir.type, 1);
  assert.equal(dir.count, sizes.length);
  assert.deepEqual(dir.entries.map((e) => e.width), sizes);
  for (const e of dir.entries) {
    const data = ico.subarray(e.offset, e.offset + e.size);
    assert.equal(pngSize(data).width, e.width, 'entry data is the PNG of the declared size');
  }
  assert.equal(ico[6], 16, '16px entry first');
  assert.equal(ico[6 + 3 * 16], 0, '256 stored as 0');
});

test('(c) ICNS writer: magic, total length, all entry types', () => {
  const entries = Object.fromEntries(
    Object.entries(ICNS_TYPES).map(([type, size]) => [type, renderPng(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><circle cx="4" cy="4" r="3" fill="#6FB1FF"/></svg>`, size)]),
  );
  const icns = writeIcns(entries);
  const parsed = readIcns(icns);
  assert.equal(parsed.magic, 'icns');
  assert.equal(parsed.total, icns.length);
  assert.deepEqual(parsed.entries.map((e) => e.type), Object.keys(ICNS_TYPES).sort());
  assert.throws(() => writeIcns({ ic07: entries.ic08 }), /needs 128px/);
});

test('(d) ingest is deterministic and applies the icon/art rules', () => {
  const a = mkdtempSync(join(tmpdir(), 'kite-ingest-a-'));
  const b = mkdtempSync(join(tmpdir(), 'kite-ingest-b-'));
  try {
    ingest(fixture, a);
    ingest(fixture, b);
    for (const rel of ['assets/icons/test-ring.svg', 'assets/icons/test-plus.svg', 'assets/icons/index.json', 'assets/icons/sprite.svg', 'assets/art/test-sky.svg']) {
      const x = readFileSync(join(a, rel));
      const y = readFileSync(join(b, rel));
      assert.ok(x.equals(y), `${rel} differs between runs`);
    }
    for (const id of ['test-ring', 'test-plus']) {
      const svg = readFileSync(join(a, 'assets', 'icons', `${id}.svg`), 'utf8');
      checkIcon(id, svg);
      assert.match(svg, /width="24"/, 'icons keep width');
      assert.doesNotMatch(svg, /<rect/, 'frame background removed');
    }
    const art = readFileSync(join(a, 'assets', 'art', 'test-sky.svg'), 'utf8');
    checkArt('test-sky', art);
    assert.doesNotMatch(art, /\swidth="64"/, 'art drops width');
    assert.match(art, /viewBox="0 0 64 32"/, 'art keeps viewBox');
    assert.match(art, /id="kite-art-test-sky-/, 'art ids prefixed');
    const sprite = readFileSync(join(a, 'assets', 'icons', 'sprite.svg'), 'utf8');
    assert.match(sprite, /<symbol id="kite-icon-test-plus"/);
    assert.match(sprite, /<symbol id="kite-icon-test-ring"/);
    const index = JSON.parse(readFileSync(join(a, 'assets', 'icons', 'index.json'), 'utf8'));
    assert.deepEqual(index.icons.map((i) => i.id), ['test-plus', 'test-ring']);
  } finally {
    rmSync(a, { recursive: true, force: true });
    rmSync(b, { recursive: true, force: true });
  }
});

test('(e) app-icons builds every OS output from a fixture icon', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kite-appicons-'));
  try {
    const art = join(dir, 'assets', 'art');
    mkdirSync(art, { recursive: true });
    writeFileSync(join(dir, 'brand.json'), JSON.stringify({ shortId: 'testapp' }));
    writeFileSync(join(art, 'app-icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" rx="224" fill="#BFDDFF"/><path d="M512 200 L700 512 L512 824 L324 512 Z" fill="#2F6BFF"/></svg>');
    writeFileSync(join(art, 'kite-mark-color.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M16 4 L24 16 L16 28 L8 16 Z" fill="#2F6BFF"/></svg>');
    const files = buildAppIcons(dir);
    for (const rel of ['png/testapp-16.png', 'png/testapp-1024.png', 'testapp.ico', 'testapp.icns', 'linux/hicolor/512x512/apps/testapp.png', 'linux/hicolor/scalable/apps/testapp.svg', 'web/favicon.svg', 'web/favicon.ico', 'web/apple-touch-icon.png']) {
      assert.ok(files.includes(rel), `missing ${rel}`);
    }
    const out = join(dir, 'packaging', 'icons');
    assert.equal(readIcoDirectory(readFileSync(join(out, 'testapp.ico'))).count, 8);
    assert.equal(readIcns(readFileSync(join(out, 'testapp.icns'))).entries.length, 8);
    assert.equal(pngSize(readFileSync(join(out, 'web', 'apple-touch-icon.png'))).width, 180);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('ingest rejects unsafe input', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kite-ingest-bad-'));
  try {
    assert.throws(() => ingest({ icons: { 'Bad Name': fixture.icons['test-plus'] } }, dir), /must match/);
    assert.throws(() => ingest({ art: { evil: '<svg><script>alert(1)</script></svg>' } }, dir), /script/);
    assert.throws(() => ingest({ art: { ext: '<svg><image href="https://example.com/x.png"/></svg>' } }, dir), /external/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
