import { globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LANGUAGES, PROTECTED } from './languages.mjs';
import { collect, readMemory } from './site.mjs';
import { escapeText, uiStrings, unescapeText } from './ui.mjs';
import { HINTS } from './hints.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MEMORY = join(ROOT, 'i18n');
const UI = join(ROOT, 'chromium-ui', 'src', 'i18n');
const SERVER = 'http://127.0.0.1:11434/api/chat';
const MODEL = process.env.KITE_TRANSLATION_MODEL ?? 'translategemma:12b';
const TAG = /<[^>]+>/g;
const HOLE = /\{\w+\}/g;

const list = (text, pattern) => (text.match(pattern) ?? []).slice().sort().join('');
const names = (text) => PROTECTED.filter((name) => new RegExp(`(?<![\\p{L}])${name}(?![\\p{L}])`, 'u').test(text));
const letters = (text) => [...text.replace(TAG, '')].length;

export function prompt(text, { english, code }, short) {
  const hint = HINTS[unescapeText(text)] ?? (/12-word/.test(text) ? 'A “12-word code” is a code made of 12 words, not of 12 digits or characters.' : '');
  return `You are a professional English (en) to ${english} (${code}) translator. Your goal is to accurately convey the meaning and nuances of the original English text while adhering to ${english} grammar, vocabulary, and cultural sensitivities. The text is ${short ? 'a button, menu entry or label' : 'a text'} from the website and settings of Kite, a web browser. Address the reader informally. Keep product names such as ${PROTECTED.slice(2, 7).join(', ')} and all HTML tags unchanged.${/\{\d+\}/.test(text) ? ' Keep placeholders such as {0} and put them where they belong in the sentence.' : ''} Give exactly one translation, never several alternatives, and add no punctuation, quotation marks or formatting that the English text does not have.${hint ? ` ${hint}` : ''}\nProduce only the ${english} translation, without any additional explanations or commentary. Please translate the following English text into ${english}:\n\n\n${text}`;
}

export function problem(source, result, { script }) {
  if (!result.trim()) return 'empty';
  if (/\n/.test(result.trim())) return 'several lines';
  if (list(source, TAG) !== list(result, TAG)) return 'tags changed';
  if (list(source, HOLE) !== list(result, HOLE)) return 'placeholders changed';
  const lost = names(source).find((name) => !result.includes(name));
  if (lost) return `${lost} is missing`;
  const [before, after] = [letters(source), letters(result)];
  if (after > before * 2.6 + 24 || after < before * 0.18) return 'strange length';
  if (!/`/.test(source) && /`/.test(result)) return 'code marks added';
  if (!/\*/.test(source) && /\*/.test(result)) return 'list marks added';
  if (before < 28 && !/[/|]| or /.test(source) && (/ \/ /.test(result) || after > before * 2 + 14)) return 'several alternatives';
  if (script && before > 14 && !new RegExp(`\\p{Script=${script}}`, 'u').test(result)) return 'wrong alphabet';
  if (before > 45 && source.replace(TAG, '') === result.replace(TAG, '')) return 'not translated';
  return '';
}

export function tidy(source, result) {
  let text = result.trim().replace(/\s*\n\s*/g, ' ');
  if (!/^["“„«]/.test(source) && /^["“„«].*["”“»]$/.test(text) && !/["“”„«»]/.test(text.slice(1, -1))) text = text.slice(1, -1);
  if (!/[.!?…:]$/.test(source)) text = text.replace(/(?<![.…])[.:!！。：]$/u, '');
  if (!/^(?:\.\.\.|…)/.test(source)) text = text.replace(/^(?:\.{3}|…)\s*/, '');
  if (/…$/.test(source)) text = text.replace(/\s?\.{3}$/, '…');
  return text.replace(/(<a id="\d+">[^<]*\s)<\/a>\s+/g, '$1</a>');
}

async function ask(content, temperature) {
  const reply = await fetch(SERVER, { method: 'POST', body: JSON.stringify({ model: MODEL, stream: false, keep_alive: '6h', messages: [{ role: 'user', content }], options: { temperature, num_ctx: 2048, num_predict: 900, seed: 7 } }) });
  if (!reply.ok) throw new Error(`The translation model answered ${reply.status}`);
  return (await reply.json()).message.content;
}

export async function translate(source, language, send = ask) {
  const short = letters(source) < 28;
  let reason = '';
  for (const temperature of [0, 0.3, 0.6]) {
    const result = tidy(source, await send(prompt(source, language, short), temperature));
    reason = problem(source, result, language);
    if (!reason) return { text: result };
  }
  if (/^<a id="\d+">/.test(source) || (source.match(/<a id/g) ?? []).length) {
    const pieces = [];
    for (const piece of source.split(/(<[^>]+>)/)) {
      if (piece.startsWith('<') || !/\p{L}{2,}/u.test(piece) || PROTECTED.includes(piece.trim())) { pieces.push(piece); continue; }
      const result = tidy(piece.trim(), await send(prompt(piece.trim(), language, letters(piece) < 28), 0));
      if (problem(piece.trim(), result, language)) return { reason };
      pieces.push(`${/^\s*/.exec(piece)[0]}${result}${/\s*$/.exec(piece)[0]}`);
    }
    const joined = pieces.join('');
    if (!problem(source, joined, language)) return { text: joined, pieced: true };
  }
  return { reason };
}

const save = (path, data) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, `${JSON.stringify(Object.fromEntries(Object.entries(data).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1)}\n`); };

export function writeUi(strings = uiStrings()) {
  for (const { id } of LANGUAGES) {
    const memory = readMemory(id);
    const entries = strings.filter((text) => escapeText(text) in memory).map((text) => [text, unescapeText(memory[escapeText(text)])]);
    if (entries.length >= strings.length * 0.95) save(join(UI, `${id}.json`), Object.fromEntries(entries));
  }
}

export function mergeMemories(folders) {
  for (const { id } of LANGUAGES) {
    const merged = Object.assign({}, ...folders.map((folder) => readMemory(id, folder)), readMemory(id));
    if (Object.keys(merged).length) save(join(MEMORY, `${id}.json`), merged);
  }
}

export function sourcesOf(strings) {
  const pages = globSync('website/dist/**/*.html', { cwd: ROOT }).filter((file) => !/dist[\\/](?:404\.html|demo[\\/]app[\\/]|[a-z]{2}(?:-[a-z]+)?[\\/])/.test(file));
  if (!pages.length) throw new Error('Build the website first.');
  return [...new Set([...pages.flatMap((file) => [...collect(readFileSync(join(ROOT, file), 'utf8'))]), ...strings.map(escapeText)])];
}

async function main() {
  const [id, minutes = '300', scope = 'all'] = process.argv.slice(2);
  const strings = uiStrings();
  if (id === 'merge') { mergeMemories(process.argv.slice(3)); return; }
  if (id === 'ui') { writeUi(strings); return; }
  const sources = sourcesOf(scope === 'website' ? [] : strings);
  if (id === 'count') { console.log(`${sources.length} texts, ${sources.reduce((sum, source) => sum + letters(source), 0)} characters`); return; }
  const language = LANGUAGES.find((item) => item.id === id);
  if (!language) throw new Error(`Unknown language ${id}`);
  const memory = readMemory(id);
  const missing = sources.filter((source) => !(source in memory));
  const end = Date.now() + Number(minutes) * 60_000;
  const failed = [];
  let pieced = 0;
  let done = 0;
  for (const source of missing) {
    if (Date.now() > end) break;
    const result = await translate(source, language);
    if (result.text === undefined) failed.push(`${result.reason}: ${source.slice(0, 70)}`);
    else { memory[source] = result.text; pieced += result.pieced ? 1 : 0; }
    done += 1;
    if (done % 25 === 0) { save(join(MEMORY, `${id}.json`), memory); console.log(`${done} of ${missing.length}`); }
  }
  save(join(MEMORY, `${id}.json`), memory);
  const left = missing.length - done;
  console.log(`::notice title=${language.name}::${done - failed.length} translated (${pieced} in pieces), ${failed.length} kept in English, ${left} left for the next run.%0A${failed.slice(0, 20).join('%0A').replaceAll('\n', ' ')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
