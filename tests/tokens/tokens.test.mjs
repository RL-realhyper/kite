import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  PRIMITIVES_FILE, THEMES_DIR, DIST_DIR, THEME_ORDER,
  loadTokens, buildAll, isAlias, aliasPath, parseHex,
} from '../../tokens/build.mjs';

const readJson = async (f) => JSON.parse(await readFile(f, 'utf8'));
const get = (obj, path) => path.reduce((o, k) => (o == null ? undefined : o[k]), obj);

function tokenPaths(node, prefix = []) {
  if (node && typeof node === 'object' && '$value' in node) return [prefix.join('.')];
  return Object.entries(node ?? {})
    .filter(([k, v]) => !k.startsWith('$') && v && typeof v === 'object')
    .flatMap(([k, v]) => tokenPaths(v, [...prefix, k]));
}

const BRIEF = {
  day: ['#FBFDFF', '#EAF3FF', '#BFDDFF', '#6FB1FF', '#2F6BFF', '#FFD98A', '#FFE3EC', '#E6E0FF', '#0E1A33'],
  twilight: ['#070B1C', '#141B3D', '#3A3470', '#F3A6C8', '#F5F7FF', '#6FB1FF'],
};

test('every palette value from the brief is present exactly', async () => {
  const prims = await readJson(PRIMITIVES_FILE);
  for (const [mode, hexes] of Object.entries(BRIEF)) {
    const values = Object.entries(prims.color[mode])
      .filter(([k]) => !k.startsWith('$'))
      .map(([, t]) => t.$value);
    for (const hex of hexes) assert.ok(values.includes(hex), `color.${mode} is missing ${hex}`);
  }
});

test('all theme files define exactly the same token names', async () => {
  const files = (await readdir(THEMES_DIR)).filter((f) => f.endsWith('.tokens.json')).sort();
  assert.deepEqual(files, [...THEME_ORDER].map((n) => `${n}.tokens.json`).sort());
  const sets = await Promise.all(files.map(async (f) => tokenPaths(await readJson(join(THEMES_DIR, f))).sort()));
  for (let i = 1; i < sets.length; i++) assert.deepEqual(sets[i], sets[0], `${files[i]} differs from ${files[0]}`);
  assert.ok(sets[0].length > 0);
});

test('every {reference} points at an existing primitive token', async () => {
  const prims = await readJson(PRIMITIVES_FILE);
  for (const name of THEME_ORDER) {
    const theme = await readJson(join(THEMES_DIR, `${name}.tokens.json`));
    for (const p of tokenPaths(theme)) {
      const v = get(theme, p.split('.')).$value;
      if (isAlias(v)) {
        const target = get(prims, aliasPath(v));
        assert.ok(target && '$value' in target, `${name}: ${p} -> ${v} does not resolve`);
      }
    }
  }
  const { themes } = await loadTokens();
  for (const name of THEME_ORDER) {
    for (const t of themes[name]) assert.ok(!/\{.+\}/.test(String(t.value)), `${name}: ${t.path.join('.')} unresolved`);
  }
});

const channel = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = ({ r, g, b }) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
const over = (fg, bg) => ({
  r: fg.r * fg.a + bg.r * (1 - fg.a),
  g: fg.g * fg.a + bg.g * (1 - fg.a),
  b: fg.b * fg.a + bg.b * (1 - fg.a),
  a: 1,
});
export function contrast(fgHex, bgHex, canvasHex) {
  const canvas = parseHex(canvasHex);
  const bg = over(parseHex(bgHex), canvas);
  const fg = over(parseHex(fgHex), bg);
  const [l1, l2] = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
  return (l1 + 0.05) / (l2 + 0.05);
}

const PAIRS = [
  ['text.primary', 'bg.canvas', 4.5],
  ['text.primary', 'bg.surface-strong', 4.5],
  ['text.link', 'bg.canvas', 4.5],
  ['focus.ring', 'bg.canvas', 3],
  ['text.on-accent', 'accent.strong', 4.5],
  ['accent.strong', 'bg.canvas', 3],
];

for (const name of THEME_ORDER) {
  for (const [fg, bg, min] of PAIRS) {
    test(`contrast ${name}: theme.${fg} on theme.${bg} >= ${min}`, async () => {
      const { themes } = await loadTokens();
      const val = (p) => themes[name].find((t) => t.path.join('.') === `theme.${p}`)?.value;
      const ratio = contrast(val(fg), val(bg), val('bg.canvas'));
      assert.ok(ratio >= min, `${name}: ${fg} ${val(fg)} on ${bg} ${val(bg)} = ${ratio.toFixed(2)}:1 (< ${min}:1)`);
    });
  }
}

test('tokens/dist matches a fresh build (run `npm run tokens` if this fails)', async () => {
  const outputs = await buildAll();
  for (const [file, content] of Object.entries(outputs)) {
    const onDisk = (await readFile(join(DIST_DIR, file), 'utf8')).replace(/\r\n/g, '\n');
    assert.equal(onDisk, content, `tokens/dist/${file} is stale`);
  }
});
