import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { convertPage } from './shield-page.mjs';

const BLOCK = 1;
const ALLOW = 2;
const PARTY = { any: 1, third: 2, first: 3 };
const PATTERN = { substring: 1, wildcard: 2 };
const ANCHOR = { none: 1, edge: 2, domain: 3 };
const TYPES = { other: 1, script: 2, image: 4, stylesheet: 8, css: 8, object: 16, xmlhttprequest: 32, xhr: 32, 'object-subrequest': 64, subdocument: 128, frame: 128, ping: 256, beacon: 256, media: 512, font: 1024, popup: 2048, websocket: 4096 };
const ACTIVATIONS = { document: 1, elemhide: 2, ehide: 2, generichide: 4, ghide: 4, genericblock: 8 };
const ALL_TYPES = 32767;
const DEFAULT_TYPES = ALL_TYPES & ~TYPES.popup;
const RULES_PER_CHUNK = 64;
const ASCII = /^[\x21-\x7e]+$/;
const DOMAIN = /^[a-z0-9_.-]+$/;

export const LISTS = [
  { name: 'EasyList', url: 'https://easylist.to/easylist/easylist.txt' },
  { name: 'EasyPrivacy', url: 'https://easylist.to/easylist/easyprivacy.txt' },
];

function parseDomains(text, allow) {
  const domains = [];
  for (const raw of text.toLowerCase().split('|').filter(Boolean)) {
    const exclude = raw.startsWith('~');
    const domain = exclude ? raw.slice(1) : raw;
    if (DOMAIN.test(domain)) domains.push({ domain, exclude });
    else if (exclude || allow) return null;
  }
  return domains.length ? domains : null;
}

export function parseRule(line) {
  let text = line.trim();
  if (!text || text.startsWith('!') || text.startsWith('[') || /#@?[?$%]?#/.test(text)) return null;
  const allow = text.startsWith('@@');
  if (allow) text = text.slice(2);
  const rule = { semantics: allow ? ALLOW : BLOCK, party: PARTY.any, types: 0, activations: 0, domains: [], matchCase: false };
  const cut = /\$(?=[~a-z0-9_-]+(?:=|,|$))[^$/]*$/i.exec(text);
  if (cut) {
    let excluded = 0;
    for (const option of text.slice(cut.index + 1).split(',')) {
      const negated = option.startsWith('~');
      const [name, value] = (negated ? option.slice(1) : option).split(/=(.*)/s);
      const key = name.toLowerCase();
      if (key === 'third-party' || key === '3p') rule.party = negated ? PARTY.first : PARTY.third;
      else if (key === 'first-party' || key === '1p') rule.party = negated ? PARTY.third : PARTY.first;
      else if (key === 'match-case' && !negated) rule.matchCase = true;
      else if (key === 'domain' && value) {
        const domains = parseDomains(value, allow);
        if (!domains) return null;
        rule.domains = domains;
      } else if (TYPES[key] && value === undefined) {
        if (negated) excluded |= TYPES[key];
        else rule.types |= TYPES[key];
      } else if (ACTIVATIONS[key] && allow && !negated && value === undefined) rule.activations |= ACTIVATIONS[key];
      else return null;
    }
    text = text.slice(0, cut.index);
    if (!rule.types && !rule.activations) rule.types = DEFAULT_TYPES & ~excluded;
    else rule.types &= ~excluded;
  } else rule.types = DEFAULT_TYPES;
  if (!rule.types && !rule.activations) return null;
  if (text.length > 1 && text.startsWith('/') && text.endsWith('/')) return null;
  rule.left = ANCHOR.none;
  rule.right = ANCHOR.none;
  if (text.startsWith('||')) { rule.left = ANCHOR.domain; text = text.slice(2); }
  else if (text.startsWith('|')) { rule.left = ANCHOR.edge; text = text.slice(1); }
  if (text.endsWith('|')) { rule.right = ANCHOR.edge; text = text.slice(0, -1); }
  if (text.startsWith('*')) { text = text.replace(/^\*+/, ''); rule.left = ANCHOR.none; }
  if (text.endsWith('*')) { text = text.replace(/\*+$/, ''); rule.right = ANCHOR.none; }
  if (text && !ASCII.test(text)) return null;
  if (!text && !rule.domains.some((item) => !item.exclude)) return null;
  rule.pattern = rule.matchCase ? text : text.toLowerCase();
  rule.patternType = /[*^]/.test(text) ? PATTERN.wildcard : PATTERN.substring;
  return rule;
}

function varint(value) {
  const bytes = [];
  let rest = value;
  while (rest > 127) { bytes.push((rest & 127) | 128); rest >>>= 7; }
  bytes.push(rest);
  return Buffer.from(bytes);
}
const number = (field, value) => Buffer.concat([varint(field << 3), varint(value)]);
const bytes = (field, value) => Buffer.concat([varint((field << 3) | 2), varint(value.length), value]);

export function encodeRule(rule) {
  return Buffer.concat([
    number(1, rule.semantics), number(2, rule.party), number(3, rule.types), number(4, rule.activations),
    ...rule.domains.map(({ domain, exclude }) => bytes(5, Buffer.concat([bytes(1, Buffer.from(domain)), number(2, exclude ? 1 : 0)]))),
    number(6, rule.patternType), number(7, rule.left), number(8, rule.right), number(9, rule.matchCase ? 1 : 0),
    bytes(10, Buffer.from(rule.pattern)),
  ]);
}

export function encodeRules(rules) {
  const chunks = [];
  for (let i = 0; i < rules.length; i += RULES_PER_CHUNK) {
    const chunk = Buffer.concat(rules.slice(i, i + RULES_PER_CHUNK).map((rule) => bytes(1, encodeRule(rule))));
    chunks.push(varint(chunk.length), chunk);
  }
  return Buffer.concat(chunks);
}

export function convert(texts) {
  const rules = new Map();
  let skipped = 0;
  for (const text of texts) {
    for (const line of text.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('!') || trimmed.startsWith('[') || /#@?[?$%]?#/.test(trimmed)) continue;
      const rule = parseRule(trimmed);
      if (rule) rules.set(JSON.stringify(rule), rule);
      else skipped++;
    }
  }
  return { rules: [...rules.values()], skipped };
}

async function update(folder) {
  const texts = [];
  const lists = [];
  for (const list of LISTS) {
    const response = await fetch(list.url);
    const text = await response.text();
    const version = /^! Version: (\S+)/m.exec(text)?.[1];
    if (!response.ok || !version || text.length < 500_000) throw new Error(`${list.name} did not download correctly`);
    texts.push(text);
    lists.push({ ...list, version, sha256: createHash('sha256').update(text).digest('hex') });
  }
  const { rules, skipped } = convert(texts);
  if (rules.length < 40_000) throw new Error(`only ${rules.length} rules were understood`);
  const data = encodeRules(rules);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'rules.bin.gz'), gzipSync(data, { level: 9 }));
  const page = convertPage(texts, JSON.parse(readFileSync(join(folder, 'page-rules.json'), 'utf8')));
  if (page.counts.generic < 8_000 || page.counts.sites < 8_000) throw new Error('too few page rules were understood');
  writeFileSync(join(folder, 'page-generic.txt'), page.generic);
  writeFileSync(join(folder, 'page-sites.txt'), page.sites);
  const version = lists.map((list) => list.version).sort().at(-1);
  writeFileSync(join(folder, 'rules.json'), `${JSON.stringify({ version, rules: rules.length, skipped, sha256: createHash('sha256').update(data).digest('hex'), page: page.counts, lists }, null, 2)}\n`);
  return { version, rules: rules.length, skipped, size: data.length, page: page.counts };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const folder = join(dirname(fileURLToPath(import.meta.url)), '..', 'engine', 'shield');
  const result = await update(folder);
  console.log(`Shield rules ${result.version}: ${result.rules} rules, ${result.skipped} not supported, ${(result.size / 1e6).toFixed(1)} MB (${(readFileSync(join(folder, 'rules.bin.gz')).length / 1e6).toFixed(1)} MB packed); ${result.page.generic} hiding rules for every site, ${result.page.sites} for single sites, ${result.page.skipped} not supported`);
}
