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

function shortId(root) {
  try {
    return JSON.parse(readFileSync(join(root, 'brand.json'), 'utf8')).shortId || 'kite';
  } catch {
    return 'kite';
  }
}

export const CHANNELS = { stable: 'app-icon.svg', beta: 'app-icon-beta.svg', nightly: 'app-icon-nightly.svg' };
export const TASKBAR = { stable: 'taskbar.svg', beta: 'taskbar-beta.svg', nightly: 'taskbar-nightly.svg' };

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
  put(join('win', 'Logo.png'), png(150));
  put(join('win', 'SmallLogo.png'), png(70));
  put(`${id}.icns`, writeIcns(Object.fromEntries(Object.entries(ICNS_TYPES).map(([t, s]) => [t, png(s)]))));
  for (const s of HICOLOR_SIZES) put(join('linux', 'hicolor', `${s}x${s}`, 'apps', `${id}.png`), png(s));
  put(join('linux', 'hicolor', 'scalable', 'apps', `${id}.svg`), appSvg);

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
