#!/usr/bin/env node
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, basename } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (dir) => Object.fromEntries(
  readdirSync(dir).filter((f) => f.endsWith('.svg')).map((f) => [basename(f, '.svg'), readFileSync(join(dir, f), 'utf8')]),
);
const icons = read(join(root, 'assets', 'icons', 'src'));
const art = read(join(root, 'assets', 'art', 'src'));
delete art['kite-mark'];
process.stdout.write(JSON.stringify({ icons, art }, null, 0));
