#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { writeIco, writeIcns, ICNS_TYPES } from './containers.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const PNG_SIZES = [16, 24, 32, 48, 64, 128, 256, 512, 1024];
export const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 256];
export const HICOLOR_SIZES = [16, 24, 32, 48, 64, 128, 256, 512];
export const FAVICON_ICO_SIZES = [16, 32, 48];

export function renderPng(svg, size) {
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: size }, font: { loadSystemFonts: false } });
  return r.render().asPng();
}

export const ANDROID_DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const ANDROID_MARK_SCALE = 0.75;

function splitTile(appSvg) {
  const rect = appSvg.match(/<rect\b[^>]*\/>/);
  if (!rect) throw new Error('app icon has no background tile');
  const open = appSvg.match(/^<svg\b[^>]*>/)[0];
  const defs = (appSvg.match(/<defs>[\s\S]*?<\/defs>/) ?? [''])[0];
  const body = appSvg.slice(open.length, appSvg.lastIndexOf('</svg>')).replace(defs, '').replace(rect[0], '');
  const fill = rect[0].match(/fill="([^"]+)"/)[1];
  const center = `translate(512 512) scale(${ANDROID_MARK_SCALE}) translate(-512 -512)`;
  return {
    background: `${open}${defs}<rect width="1024" height="1024" fill="${fill}"/></svg>`,
    foreground: `${open}${defs}<g transform="${center}">${body}</g></svg>`,
    center,
  };
}

export function androidIcons(appSvg, monoSvg) {
  const { background, foreground, center } = splitTile(appSvg);
  const files = [];
  for (const [density, d] of Object.entries(ANDROID_DENSITIES)) {
    const dir = join('android', 'res', `mipmap-${density}`);
    files.push([join(dir, 'app_icon.png'), renderPng(appSvg, Math.round(48 * d))]);
    files.push([join(dir, 'layered_app_icon.png'), renderPng(foreground, Math.round(108 * d))]);
    files.push([join(dir, 'layered_app_icon_background.png'), renderPng(background, Math.round(108 * d))]);
  }
  if (monoSvg) {
    const inner = monoSvg.replace(/^<svg\b[^>]*>/, '').replace(/<\/svg>\s*$/, '');
    const mono = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" color="#000"><g transform="${center}"><g transform="matrix(11 0 0 11 160 146)">${inner}</g></g></svg>`;
    files.push([join('android', 'res', 'drawable-nodpi', 'kite_themed_icon.png'), renderPng(mono, 432)]);
  }
  return files;
}

function shortId(root) {
  try {
    return JSON.parse(readFileSync(join(root, 'brand.json'), 'utf8')).shortId || 'kite';
  } catch {
    return 'kite';
  }
}

export const CHANNELS = { stable: 'app-icon.svg', beta: 'app-icon-beta.svg', nightly: 'app-icon-nightly.svg' };
export const TASKBAR = { stable: 'taskbar.svg', beta: 'taskbar-beta.svg', nightly: 'taskbar-nightly.svg' };

export const SETUP = { stable: 'setup.svg', beta: 'setup-beta.svg', nightly: 'setup-nightly.svg' };

export function buildAppIcons(root = repoRoot, channel = 'stable') {
  if (!CHANNELS[channel]) throw new Error(`unknown channel ${channel}`);
  const id = channel === 'stable' ? shortId(root) : `${shortId(root)}-${channel}`;
  const appSvgPath = join(root, 'assets', 'art', CHANNELS[channel]);
  const markSvgPath = join(root, 'assets', 'art', 'kite-mark-color.svg');
  if (!existsSync(appSvgPath)) throw new Error(`missing ${appSvgPath} (export it from Figma and run assets:ingest first)`);
  const appSvg = readFileSync(appSvgPath, 'utf8');
  const out = channel === 'stable' ? join(root, 'packaging', 'icons') : join(root, 'packaging', 'icons', channel);
  const written = [];
  const put = (rel, buf) => {
    const p = join(out, rel);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, buf);
    written.push(rel.replace(/\\/g, '/'));
  };

  const cache = new Map();
  const png = (size) => {
    if (!cache.has(size)) cache.set(size, renderPng(appSvg, size));
    return cache.get(size);
  };

  for (const s of PNG_SIZES) put(join('png', `${id}-${s}.png`), png(s));
  put(`${id}.ico`, writeIco(ICO_SIZES.map(png)));
  const taskbarSvgPath = join(root, 'assets', 'art', TASKBAR[channel]);
  if (existsSync(taskbarSvgPath)) {
    const taskbarSvg = readFileSync(taskbarSvgPath, 'utf8');
    put(`${id}-taskbar.ico`, writeIco(ICO_SIZES.map((s) => renderPng(taskbarSvg, s))));
    put(join('png', `${id}-taskbar-256.png`), renderPng(taskbarSvg, 256));
  }
  const setupSvgPath = join(root, 'assets', 'art', SETUP[channel]);
  if (existsSync(setupSvgPath)) {
    const setupSvg = readFileSync(setupSvgPath, 'utf8');
    put(`${id}-setup.ico`, writeIco(ICO_SIZES.map((s) => renderPng(setupSvg, s))));
    put(join('png', `${id}-setup-256.png`), renderPng(setupSvg, 256));
  }
  put(join('win', 'Logo.png'), png(150));
  put(join('win', 'SmallLogo.png'), png(70));
  put(`${id}.icns`, writeIcns(Object.fromEntries(Object.entries(ICNS_TYPES).map(([t, s]) => [t, png(s)]))));
  for (const s of HICOLOR_SIZES) put(join('linux', 'hicolor', `${s}x${s}`, 'apps', `${id}.png`), png(s));
  put(join('linux', 'hicolor', 'scalable', 'apps', `${id}.svg`), appSvg);

  const monoSvgPath = join(root, 'assets', 'art', 'kite-mark-mono.svg');
  for (const [rel, buf] of androidIcons(appSvg, existsSync(monoSvgPath) ? readFileSync(monoSvgPath, 'utf8') : null)) put(rel, buf);

  if (channel !== 'stable') return written;
  if (existsSync(markSvgPath)) {
    const markSvg = readFileSync(markSvgPath, 'utf8');
    mkdirSync(join(out, 'web'), { recursive: true });
    copyFileSync(markSvgPath, join(out, 'web', 'favicon.svg'));
    written.push('web/favicon.svg');
    put(join('web', 'favicon.ico'), writeIco(FAVICON_ICO_SIZES.map((s) => renderPng(markSvg, s))));
  } else {
    console.warn(`warning: ${markSvgPath} missing; skipped favicon.svg/favicon.ico`);
  }
  put(join('web', 'apple-touch-icon.png'), png(180));
  return written;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf('--out');
  const root = outIdx >= 0 ? resolve(args[outIdx + 1]) : repoRoot;
  try {
    for (const channel of Object.keys(CHANNELS)) {
      if (!existsSync(join(root, 'assets', 'art', CHANNELS[channel]))) { console.warn(`skipping ${channel}: no ${CHANNELS[channel]}`); continue; }
      const files = buildAppIcons(root, channel);
      console.log(`${channel}: wrote ${files.length} file(s) under packaging/icons/${channel === 'stable' ? '' : channel + '/'}`);
    }
  } catch (err) {
    console.error(`app-icons failed: ${err.message}`);
    process.exit(1);
  }
}
