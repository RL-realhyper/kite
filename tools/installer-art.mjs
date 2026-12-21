import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'packaging/installers');
const font = join(root, 'engine/kite/android/res/font/kite_display.ttf');

const defs = `<defs>
  <linearGradient id="sky" x1="0.3" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="#bfddff"/><stop offset="0.4" stop-color="#dcecff"/><stop offset="0.72" stop-color="#fbfdff"/><stop offset="1" stop-color="#ffe3ec"/></linearGradient>
  <linearGradient id="left" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9ccbff"/><stop offset="1" stop-color="#4a8bff"/></linearGradient>
  <linearGradient id="right" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a8bff"/><stop offset="1" stop-color="#2f6bff"/></linearGradient>
</defs>`;

const cloud = (x, y, scale, opacity = 0.9) => `<path transform="translate(${x} ${y}) scale(${scale})" fill="#fff" opacity="${opacity}" d="M24 44C8 44 0 36 0 27s8-15 17-15C21 4 30 0 40 0c13 0 22 7 25 16 2-1 5-1 8-1 11 0 19 6 19 15s-8 14-19 14z"/>`;

const kite = (x, y, scale, turn) => `<g transform="translate(${x} ${y}) scale(${scale}) rotate(${turn} 80 96)">
  <path fill="none" stroke="#0e1a33" stroke-opacity="0.4" stroke-width="1.6" stroke-linecap="round" d="M80 170c16 66-40 130-2 230"/>
  <path fill="none" stroke="#f3a6c8" stroke-width="4" stroke-linecap="round" d="M80 172c6 24-26 28-18 50 6 16 26 16 26 38"/>
  <path fill="#ffd98a" d="m51 200 16 8-16 8zm32 0-16 8 16 8zm-17 33 16 8-16 8zm32 0-16 8 16 8z"/>
  <path fill="url(#left)" d="M76 0 8 64l68 110z"/><path fill="url(#right)" d="m84 0 68 64-68 110z"/>
</g>`;

const picture = (width, height, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${defs}${body}</svg>`;

const disk = picture(660, 440, `
  <rect width="660" height="440" fill="url(#sky)"/>
  ${cloud(36, 344, 1.15)}${cloud(520, 52, 0.7, 0.75)}${cloud(470, 366, 0.85)}${cloud(92, 40, 0.5, 0.6)}
  <text x="330" y="86" text-anchor="middle" font-family="Instrument Serif" font-size="44" fill="#0e1a33">Let it fly</text>
  <text x="330" y="118" text-anchor="middle" font-family="Instrument Serif" font-size="21" fill="#3f4a66">Drag the kite into Applications</text>
  <path fill="none" stroke="#2f6bff" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="1 10" d="M262 236c34-26 92-26 130-4"/>
  <path fill="none" stroke="#2f6bff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" d="m382 217 13 16-20 6"/>`);

const dialog = picture(493, 312, `
  <rect width="493" height="312" fill="#fff"/>
  <svg width="164" height="312" viewBox="0 0 164 312"><rect width="164" height="312" fill="url(#sky)"/>${cloud(-26, 214, 0.9)}${cloud(108, 36, 0.62, 0.8)}${kite(34, 46, 0.6, 9)}</svg>`);

const banner = picture(493, 58, `
  <rect width="493" height="58" fill="#fff"/>
  <svg x="393" width="100" height="58" viewBox="0 0 100 58"><rect width="100" height="58" fill="url(#sky)"/>${cloud(-8, 34, 0.5)}${kite(38, 9, 0.2, 9)}</svg>`);

const render = (svg, scale) => new Resvg(svg, {
  fitTo: { mode: 'zoom', value: scale },
  font: { fontFiles: [font], loadSystemFonts: false, defaultFontFamily: 'Instrument Serif' },
}).render().asPng();

mkdirSync(out, { recursive: true });
for (const [name, svg, scale] of [['disk.png', disk, 1], ['disk@2x.png', disk, 2], ['msi-dialog.png', dialog, 1], ['msi-banner.png', banner, 1]]) {
  writeFileSync(join(out, name), render(svg, scale));
}
