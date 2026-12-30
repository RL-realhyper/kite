import { readdir, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, basename, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import StyleDictionary from 'style-dictionary';

const here = dirname(fileURLToPath(import.meta.url));
export const PRIMITIVES_FILE = join(here, 'kite.tokens.json');
export const THEMES_DIR = join(here, 'themes');
export const DIST_DIR = join(here, 'dist');

export const THEME_ORDER = ['day', 'twilight', 'high-contrast', 'oled'];
const FIGMA_MODE_NAMES = { day: 'Day', twilight: 'Twilight', 'high-contrast': 'High contrast', oled: 'OLED' };

const SD_OPTS = { log: { verbosity: 'silent', warnings: 'disabled' } };

const asPattern = (path) => path.split(sep).join('/');

async function resolveTokens({ source, include = [] }) {
  const sd = new StyleDictionary({
    ...SD_OPTS,
    usesDtcg: true,
    include: include.map(asPattern),
    source: source.map(asPattern),
    platforms: { raw: { transforms: [] } },
  });
  await sd.hasInitialized;
  const { allTokens } = await sd.getPlatformTokens('raw');
  if (!allTokens.length) throw new Error(`No tokens found in ${source.join(', ')}`);
  return allTokens.map((t) => ({
    path: t.path,
    type: t.$type,
    value: t.$value,
    original: t.original.$value,
    description: t.$description ?? t.original.$description,
    isSource: t.isSource,
  }));
}

export async function loadTokens() {
  const primitives = await resolveTokens({ source: [PRIMITIVES_FILE] });
  const themeFiles = (await readdir(THEMES_DIR)).filter((f) => f.endsWith('.tokens.json'));
  const names = themeFiles.map((f) => basename(f, '.tokens.json'));
  for (const n of names) if (!THEME_ORDER.includes(n)) throw new Error(`Unknown theme "${n}": add it to THEME_ORDER`);
  const themes = {};
  for (const name of THEME_ORDER) {
    if (!names.includes(name)) throw new Error(`Missing theme file themes/${name}.tokens.json`);
    const file = join(THEMES_DIR, `${name}.tokens.json`);
    const all = await resolveTokens({ include: [PRIMITIVES_FILE], source: [file] });
    themes[name] = all.filter((t) => t.isSource);
  }
  return { primitives, themes };
}

export const isAlias = (v) => typeof v === 'string' && /^\{[^}]+\}$/.test(v);
export const aliasPath = (v) => v.slice(1, -1).split('.');

export function parseHex(hex) {
  const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(hex);
  if (!m) throw new Error(`Unsupported color "${hex}" (expected #RRGGBB or #RRGGBBAA)`);
  const n = parseInt(m[1], 16);
  return {
    r: ((n >> 16) & 255) / 255,
    g: ((n >> 8) & 255) / 255,
    b: (n & 255) / 255,
    a: m[2] ? parseInt(m[2], 16) / 255 : 1,
  };
}

const GENERIC_FONTS = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded', 'math', 'emoji']);
const fontStack = (list) => list.map((f) => (GENERIC_FONTS.has(f) || !/\s/.test(f) ? f : `"${f}"`)).join(', ');

function cssValue(t) {
  const v = t.value;
  switch (t.type) {
    case 'dimension':
    case 'duration':
      return `${v.value}${v.unit}`;
    case 'cubicBezier':
      return `cubic-bezier(${v.join(', ')})`;
    case 'fontFamily':
      return fontStack(Array.isArray(v) ? v : [v]);
    default:
      return String(v);
  }
}

function tsValue(t) {
  const v = t.value;
  switch (t.type) {
    case 'dimension':
    case 'duration':
      return v.value;
    default:
      return v;
  }
}

const cssName = (path) => `--kite-${path.join('-')}`;
const round = (x) => Math.round(x * 1e6) / 1e6;

function themeBlock(tokens, indent = '  ') {
  return tokens
    .map((t) => `${indent}${cssName(t.path)}: ${isAlias(t.original) ? `var(${cssName(aliasPath(t.original))})` : cssValue(t)};`)
    .join('\n');
}

function buildCss({ primitives, themes }) {
  const out = [':root {'];
  out.push(primitives.map((t) => `  ${cssName(t.path)}: ${cssValue(t)};`).join('\n'), '}', '');
  const [first] = THEME_ORDER;
  for (const name of THEME_ORDER) {
    const sel = name === first ? `:root,\n[data-theme="${name}"]` : `[data-theme="${name}"]`;
    out.push(`${sel} {`, themeBlock(themes[name]), '}', '');
  }
  out.push('@media (prefers-color-scheme: dark) {', '  :root:not([data-theme]) {', themeBlock(themes.twilight, '    '), '  }', '}', '');
  out.push('@media (prefers-contrast: more) {', '  :root:not([data-theme]) {', themeBlock(themes['high-contrast'], '    '), '  }', '}', '');
  return out.join('\n');
}

function nest(tokens, stripFirst = false) {
  const root = {};
  for (const t of tokens) {
    const path = stripFirst ? t.path.slice(1) : t.path;
    let node = root;
    for (const key of path.slice(0, -1)) node = node[key] ??= {};
    node[path.at(-1)] = tsValue(t);
  }
  return root;
}

function buildTs({ primitives, themes }) {
  const themeObj = Object.fromEntries(THEME_ORDER.map((n) => [n, nest(themes[n], true)]));
  return [
    `export const tokens = ${JSON.stringify(nest(primitives), null, 2)} as const;`,
    '',
    `export const themes = ${JSON.stringify(themeObj, null, 2)} as const;`,
    '',
    'export type Tokens = typeof tokens;',
    'export type ThemeName = keyof typeof themes;',
    'export type Theme = (typeof themes)[ThemeName];',
    `export const themeNames = ${JSON.stringify(THEME_ORDER)} as const satisfies readonly ThemeName[];`,
    '',
  ].join('\n');
}

function figmaSpec(t) {
  const [group, sub] = t.path;
  if (t.type === 'color') {
    if (group !== 'theme') return { type: 'COLOR', scopes: [] };
    const themeScopes = {
      bg: ['FRAME_FILL', 'SHAPE_FILL'],
      text: ['TEXT_FILL'],
      accent: ['FRAME_FILL', 'SHAPE_FILL', 'STROKE_COLOR', 'TEXT_FILL'],
      border: ['STROKE_COLOR'],
      focus: ['STROKE_COLOR'],
      shadow: ['EFFECT_COLOR'],
    };
    return { type: 'COLOR', scopes: themeScopes[sub] ?? ['FRAME_FILL', 'SHAPE_FILL'] };
  }
  if (t.type === 'fontFamily') return { type: 'STRING', scopes: ['FONT_FAMILY'] };
  if (t.type === 'fontWeight') return { type: 'FLOAT', scopes: ['FONT_WEIGHT'] };
  if (t.type === 'cubicBezier') return { type: 'STRING', scopes: [] };
  if (group === 'space') return { type: 'FLOAT', scopes: ['GAP', 'WIDTH_HEIGHT'] };
  if (group === 'radius') return { type: 'FLOAT', scopes: ['CORNER_RADIUS'] };
  if (group === 'blur') return { type: 'FLOAT', scopes: ['EFFECT_FLOAT'] };
  if (group === 'stroke') return { type: 'FLOAT', scopes: ['STROKE_FLOAT'] };
  if (group === 'font' && sub === 'size') return { type: 'FLOAT', scopes: ['FONT_SIZE'] };
  return { type: 'FLOAT', scopes: [] };
}

function figmaValue(t, type) {
  const v = t.value;
  if (type === 'COLOR') {
    const { r, g, b, a } = parseHex(v);
    return { r: round(r), g: round(g), b: round(b), a: round(a) };
  }
  if (t.type === 'fontFamily') return Array.isArray(v) ? v[0] : v;
  if (t.type === 'cubicBezier') return v.join(', ');
  if (t.type === 'dimension' || t.type === 'duration') return v.value;
  return v;
}

function buildFigma({ primitives, themes }) {
  const primVars = primitives.map((t) => {
    const { type, scopes } = figmaSpec(t);
    return {
      name: t.path.join('/'),
      type,
      scopes,
      codeSyntax: { WEB: `var(${cssName(t.path)})` },
      ...(t.description ? { description: t.description } : {}),
      values: { Value: figmaValue(t, type) },
    };
  });
  const [first] = THEME_ORDER;
  const themeVars = themes[first].map((ref) => {
    const key = ref.path.join('.');
    const { type, scopes } = figmaSpec(ref);
    const values = {};
    for (const name of THEME_ORDER) {
      const t = themes[name].find((x) => x.path.join('.') === key);
      if (!t) throw new Error(`Theme "${name}" is missing ${key}`);
      values[FIGMA_MODE_NAMES[name]] = isAlias(t.original)
        ? { alias: { collection: 'Primitives', name: aliasPath(t.original).join('/') } }
        : figmaValue(t, type);
    }
    return {
      name: ref.path.slice(1).join('/'),
      type,
      scopes,
      codeSyntax: { WEB: `var(${cssName(ref.path)})` },
      ...(ref.description ? { description: ref.description } : {}),
      values,
    };
  });
  const doc = {
    $schema: 'kite-figma-variables/1',
    collections: [
      { name: 'Primitives', modes: ['Value'], variables: primVars },
      { name: 'Theme', modes: THEME_ORDER.map((n) => FIGMA_MODE_NAMES[n]), variables: themeVars },
    ],
  };
  return JSON.stringify(doc, null, 2) + '\n';
}

export async function buildAll() {
  const data = await loadTokens();
  return {
    'kite.css': buildCss(data),
    'kite.ts': buildTs(data),
    'kite.figma.json': buildFigma(data),
  };
}

async function main() {
  const outputs = await buildAll();
  await mkdir(DIST_DIR, { recursive: true });
  for (const [file, content] of Object.entries(outputs)) {
    await writeFile(join(DIST_DIR, file), content, 'utf8');
    console.log(`wrote tokens/dist/${file} (${Buffer.byteLength(content)} bytes)`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
