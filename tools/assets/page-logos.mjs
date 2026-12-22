#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { unitsPerEm, words } = JSON.parse(readFileSync(join(root, 'assets/art/wordmarks.json'), 'utf8'));

const WIDTH = 180;
const HEIGHT = 44;
const TEXT_SIZE = 24;
const BASELINE = 28;
const WORD_GAP = 6;
const MARK_GAP = 9;
const MARK = { scale: 0.62, right: 47, top: 2 };

const LOOKS = {
  'logo': { mark: 'kite-mark-color.svg', name: '#0e1a33', channel: '#1f57e0' },
  'logo-white': { mark: 'kite-mark-dark.svg', name: '#f5f7ff', channel: '#6fb1ff' },
};
const CHANNELS = { stable: '', beta: 'beta', nightly: 'nightly' };

const letterScale = TEXT_SIZE / unitsPerEm;
const widthOf = (word) => words[word].width * letterScale;
const write = (word, x, color) => `<path transform="translate(${x} ${BASELINE}) scale(${letterScale})" fill="${color}" d="${words[word].path}"/>`;

function drawLogo(look, channel) {
  const mark = readFileSync(join(root, 'assets/art', look.mark), 'utf8').replace(/^<svg\b[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const channelX = WIDTH - (channel ? widthOf(channel) : 0);
  const nameX = channelX - (channel ? WORD_GAP : 0) - widthOf('kite');
  const markX = nameX - MARK_GAP - MARK.right * MARK.scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}">
    <g transform="translate(${markX} ${MARK.top}) scale(${MARK.scale})">${mark}</g>
    ${write('kite', nameX, look.name)}${channel ? write(channel, channelX, look.channel) : ''}
  </svg>`;
}

for (const channel of Object.values(CHANNELS)) {
  const folder = join(root, 'packaging/icons', channel, 'page');
  mkdirSync(folder, { recursive: true });
  for (const [name, look] of Object.entries(LOOKS)) {
    for (const scale of [1, 2]) {
      const picture = new Resvg(drawLogo(look, channel), { fitTo: { mode: 'width', value: WIDTH * scale }, font: { loadSystemFonts: false } });
      writeFileSync(join(folder, `${name}-${scale}x.png`), picture.render().asPng());
    }
  }
}
console.log(`wrote the page logos for ${Object.keys(CHANNELS).length} versions`);
