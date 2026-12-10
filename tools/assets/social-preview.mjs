#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const kite = readFileSync(join(root, 'assets', 'art', 'taskbar.svg'), 'utf8');
const inner = kite.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const viewBox = /viewBox="([^"]+)"/.exec(kite)?.[1] ?? '0 0 64 64';
const [vx, vy, vw, vh] = viewBox.split(/\s+/).map(Number);

const width = 1280;
const height = 640;
const size = 480;
const scale = size / Math.max(vw, vh);
const x = (width - vw * scale) / 2 - vx * scale;
const y = (height - vh * scale) / 2 - vy * scale;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><g transform="translate(${x} ${y}) scale(${scale})">${inner}</g></svg>`;
const png = new Resvg(svg, { fitTo: { mode: 'width', value: width }, background: 'rgba(0,0,0,0)', font: { loadSystemFonts: false } }).render().asPng();
const out = join(root, 'assets', 'art', 'social-preview.png');
writeFileSync(out, png);
console.log(`wrote ${out} (${png.length} bytes)`);
