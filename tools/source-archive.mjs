#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { readFileSync, writeFileSync, mkdirSync, rmSync, statSync, existsSync } from 'node:fs';
import { dirname, join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'website', 'public', 'source');
const EXCLUDE = [/^website\/public\/source\//, /^website\/dist\//, /(^|\/)node_modules\//];
const TEXT_EXT = new Set(['.ts', '.mts', '.mjs', '.js', '.json', '.astro', '.css', '.html', '.md', '.svg', '.yml', '.yaml', '.txt', '.gitignore', '.gitattributes', '']);
const BINARY_EXT = new Set(['.png', '.ico', '.icns', '.woff2', '.gz', '.zip']);

function listFiles() {
  const out = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return out.split('\0').filter(Boolean).filter((f) => !EXCLUDE.some((re) => re.test(f)) && existsSync(join(root, f))).sort();
}

function tarHeader(name, size, mtime) {
  const h = Buffer.alloc(512);
  const put = (value, offset, length) => h.write(value, offset, length, 'utf8');
  let prefix = '';
  let path = name;
  if (Buffer.byteLength(name) > 100) {
    const cut = name.lastIndexOf('/', 154);
    prefix = name.slice(0, cut);
    path = name.slice(cut + 1);
  }
  put(path, 0, 100);
  put('0000644\0', 100, 8);
  put('0000000\0', 108, 8);
  put('0000000\0', 116, 8);
  put(size.toString(8).padStart(11, '0') + '\0', 124, 12);
  put(Math.floor(mtime / 1000).toString(8).padStart(11, '0') + '\0', 136, 12);
  put('        ', 148, 8);
  put('0', 156, 1);
  put('ustar\0', 257, 6);
  put('00', 263, 2);
  put(prefix, 345, 155);
  let sum = 0;
  for (const byte of h) sum += byte;
  put(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8);
  return h;
}

export function buildTar(files, base, mtime) {
  const parts = [];
  for (const f of files) {
    const data = readFileSync(join(root, f));
    parts.push(tarHeader(`${base}/${f}`, data.length, mtime), data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  parts.push(Buffer.alloc(1024));
  return Buffer.concat(parts);
}

function isText(file, data) {
  const ext = extname(file);
  if (BINARY_EXT.has(ext)) return false;
  if (!TEXT_EXT.has(ext) && ext) return false;
  return !data.subarray(0, 8000).includes(0);
}

const version = JSON.parse(readFileSync(join(root, 'website', 'package.json'), 'utf8')).version;
const base = `kite-source-${version}`;
const files = listFiles();
const mtime = Date.UTC(2026, 11, 9);
const archive = gzipSync(buildTar(files, base, mtime), { level: 9 });
const sha256 = createHash('sha256').update(archive).digest('hex');

rmSync(outDir, { recursive: true, force: true });
mkdirSync(join(outDir, 'files'), { recursive: true });
writeFileSync(join(outDir, `${base}.tar.gz`), archive);
writeFileSync(join(outDir, `${base}.tar.gz.sha256`), `${sha256}  ${base}.tar.gz\n`);

const manifest = files.map((f) => {
  const data = readFileSync(join(root, f));
  const text = isText(f, data);
  if (text) {
    const target = join(outDir, 'files', `${f}.txt`);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, data);
  }
  return { path: f, size: statSync(join(root, f)).size, text, lines: text ? data.toString('utf8').split('\n').length : 0 };
});

writeFileSync(join(outDir, 'manifest.json'), JSON.stringify({ version, archive: `${base}.tar.gz`, archiveSize: archive.length, sha256, files: manifest }));
console.log(`${base}.tar.gz: ${files.length} files, ${(archive.length / 1024).toFixed(0)} KB, sha256 ${sha256.slice(0, 12)}…`);
