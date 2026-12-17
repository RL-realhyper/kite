import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync, zstdDecompressSync } from 'node:zlib';

const RECORDS = 'https://firefox.settings.services.mozilla.com/v1/buckets/main/collections';
const FILES = 'https://firefox-settings-attachments.cdn.mozilla.net';
const GLUE = 'https://raw.githubusercontent.com/mozilla-firefox/firefox/main/toolkit/components/translations/bergamot-translator/bergamot-translator.js';
const ENGINE_VERSION = 'v0.6.0';
const SIZES = ['base-memory', 'tiny'];
const NEEDED = { model: ['model'], lex: ['lex'], vocab: ['vocab', 'srcvocab', 'trgvocab'] };
const TRIES = 5;
const AT_ONCE = 6;

const [out, places, only] = process.argv.slice(2);
const sha256 = (data) => createHash('sha256').update(data).digest('hex');

async function read(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const answer = await fetch(url, { signal: AbortSignal.timeout(120000) });
      if (!answer.ok) throw new Error(`${answer.status}`);
      return Buffer.from(await answer.arrayBuffer());
    } catch (error) {
      if (attempt === TRIES) throw new Error(`${url}: ${error.message}`);
      await new Promise((done) => setTimeout(done, attempt * 4000));
    }
  }
}

async function unpacked({ attachment, decompressedHash }) {
  const packed = await read(`${FILES}/${attachment.location}`);
  if (sha256(packed) !== attachment.hash) throw new Error(`${attachment.filename} is not the expected file`);
  const data = zstdDecompressSync(packed);
  if (sha256(data) !== decompressedHash) throw new Error(`${attachment.filename} did not unpack correctly`);
  return data;
}

const records = async (name) => JSON.parse(await read(`${RECORDS}/${name}/records`)).data;
const newer = (a, b) => b.localeCompare(a, 'en', { numeric: true });

function bestPerPair(all) {
  const pairs = new Map();
  for (const record of all) {
    if (!SIZES.includes(record.architecture) || /[a-z]/.test(record.version) || record.filter_expression.includes('channel')) continue;
    const pair = `${record.sourceLanguage}-${record.targetLanguage}`;
    const choice = `${record.architecture} ${record.version}`;
    const choices = pairs.get(pair) ?? pairs.set(pair, new Map()).get(pair);
    (choices.get(choice) ?? choices.set(choice, new Map()).get(choice)).set(record.fileType, record);
  }
  const isComplete = (files) => files.has('model') && files.has('lex') && (files.has('vocab') || (files.has('srcvocab') && files.has('trgvocab')));
  const best = new Map();
  for (const [pair, choices] of pairs) {
    const complete = [...choices].filter(([, files]) => isComplete(files));
    complete.sort(([a], [b]) => { const [sizeA, versionA] = a.split(' '), [sizeB, versionB] = b.split(' '); return SIZES.indexOf(sizeA) - SIZES.indexOf(sizeB) || newer(versionA, versionB); });
    if (complete.length) best.set(pair, complete[0]);
  }
  return best;
}

async function packPair([pair, [choice, files]]) {
  const wanted = Object.values(NEEDED).flat().filter((type) => files.has(type));
  const data = await Promise.all(wanted.map((type) => unpacked(files.get(type))));
  const header = Buffer.from(JSON.stringify({ files: wanted.map((type, at) => ({ type, size: data[at].length })) }));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(header.length);
  const pack = gzipSync(Buffer.concat([length, header, ...data]), { level: 9 });
  const name = `${pair}.bin`;
  writeFileSync(join(out, name), pack);
  const [from, to] = [files.get('model').sourceLanguage, files.get('model').targetLanguage];
  return { from, to, name, size: pack.length, sha256: Buffer.from(sha256(pack), 'hex').toString('base64'), model: choice };
}

mkdirSync(out, { recursive: true });
mkdirSync(places, { recursive: true });
const engine = (await records('translations-wasm-v2')).find(({ release }) => release === ENGINE_VERSION);
writeFileSync(join(places, 'engine.wasm.gz'), gzipSync(await unpacked(engine), { level: 9 }));
writeFileSync(join(places, 'engine.js'), await read(GLUE));

const waiting = [...bestPerPair(await records('translations-models-v2'))].filter(([pair]) => !only || only.split(',').includes(pair)).sort(([a], [b]) => a.localeCompare(b));
const packs = [];
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let next = waiting.shift(); next; next = waiting.shift()) {
    packs.push(await packPair(next));
    console.log(`${packs.length} ${next[0]} ${packs.at(-1).size}`);
  }
}));
packs.sort((a, b) => a.name.localeCompare(b.name));
writeFileSync(join(places, 'models.json'), `${JSON.stringify(packs, null, 1)}\n`);
console.log(`${packs.length} pairs, ${Math.round(packs.reduce((sum, { size }) => sum + size, 0) / 1e6)} MB`);
