#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SOURCE = {
  url: 'https://raw.githubusercontent.com/danielmiessler/SecLists/913b327317496d062bcc7cace524aaad8a693be2/Passwords/Common-Credentials/Pwdb_top-100000.txt',
  sha256: '07f876a616f08fb2cc5c3e0ce04e4a6d1123380580472b0997baebc4e8226977',
};
export const OUTPUT = join(root, 'chromium-ui', 'public', 'breached-passwords.bloom');
export const BITS_PER_ITEM = 15;
export const HASHES = 10;
const MAGIC = 0x3146424b;

export function indexes(sha1, bits, hashes) {
  const h1 = sha1.readUInt32BE(0);
  const h2 = (sha1.readUInt32BE(4) | 1) >>> 0;
  const out = [];
  for (let i = 0; i < hashes; i++) out.push(Number((BigInt(h1) + BigInt(i) * BigInt(h2)) % BigInt(bits)));
  return out;
}

export function buildBloom(passwords) {
  const unique = [...new Set(passwords.filter((p) => p.length > 0))];
  const bits = unique.length * BITS_PER_ITEM;
  const bytes = Math.ceil(bits / 8);
  const out = Buffer.alloc(16 + bytes);
  out.writeUInt32LE(MAGIC, 0);
  out.writeUInt32LE(bits, 4);
  out.writeUInt32LE(HASHES, 8);
  out.writeUInt32LE(unique.length, 12);
  for (const password of unique) {
    const sha1 = createHash('sha1').update(password, 'utf8').digest();
    for (const i of indexes(sha1, bits, HASHES)) out[16 + (i >> 3)] |= 1 << (i & 7);
  }
  return out;
}

async function main() {
  const local = process.argv[2];
  const text = local ? readFileSync(local) : Buffer.from(await (await fetch(SOURCE.url)).arrayBuffer());
  const digest = createHash('sha256').update(text).digest('hex');
  if (digest !== SOURCE.sha256) throw new Error(`password list checksum mismatch: ${digest}`);
  const passwords = text.toString('utf8').split(/\r?\n/);
  const bloom = buildBloom(passwords);
  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, bloom);
  console.log(`wrote ${OUTPUT} (${bloom.length} bytes, ${bloom.readUInt32LE(12)} passwords)`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(1); });
