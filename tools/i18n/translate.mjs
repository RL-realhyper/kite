import { existsSync, globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LANGUAGES, plainLength, protect, unprotect } from './languages.mjs';
import { collect, readMemory } from './site.mjs';
import { escapeText, uiStrings, unescapeText } from './ui.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const MEMORY = join(ROOT, 'i18n');
const UI = join(ROOT, 'chromium-ui', 'src', 'i18n');
const CONTEXT = 'Interface and website of Kite, a calm, privacy-first web browser. Friendly and short. “Kite” is the name of the product.';
const SPARE = 80_000;
const BATCH = 40;

export const endpoint = (key) => (key.endsWith(':fx') ? 'https://api-free.deepl.com' : 'https://api.deepl.com');

export function plan(sources, memories, left, languages = LANGUAGES) {
  const jobs = [];
  let budget = left;
  for (const language of languages) {
    const memory = memories.get(language.id) ?? {};
    const missing = sources.filter((source) => !(source in memory));
    const cost = missing.reduce((sum, source) => sum + plainLength(source), 0);
    if (!missing.length) continue;
    const started = Object.keys(memory).length > 0;
    if (cost > budget - (started ? 0 : SPARE)) { if (started) continue; break; }
    budget -= cost;
    jobs.push({ language, missing, cost });
  }
  return jobs;
}

export async function translateBatch(texts, language, key, send = fetch) {
  for (let attempt = 0; ; attempt++) {
    const reply = await send(`${endpoint(key)}/v2/translate`, {
      method: 'POST',
      headers: { Authorization: `DeepL-Auth-Key ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: texts.map(protect), source_lang: 'EN', target_lang: language.deepl, tag_handling: 'html', formality: 'prefer_less', context: CONTEXT }),
    });
    if (reply.ok) {
      const { translations } = await reply.json();
      if (translations?.length !== texts.length) throw new Error('DeepL returned a different number of texts');
      return translations.map(({ text }) => unprotect(text));
    }
    if (![429, 500, 503, 504, 529].includes(reply.status) || attempt >= 5) throw new Error(explain(reply.status));
    await new Promise((done) => setTimeout(done, 2000 * 2 ** attempt));
  }
}

export function explain(status) {
  if (status === 403) return 'DeepL does not accept the key. Copy the API key again from the “API Keys” tab of your DeepL account and save it as DEEPL_API_KEY.';
  if (status === 456) return 'The free DeepL allowance is used up.';
  return `DeepL answered ${status}.`;
}

const save = (path, data) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, `${JSON.stringify(Object.fromEntries(Object.entries(data).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1)}\n`); };

function writeUi(strings) {
  for (const { id } of LANGUAGES) {
    const memory = readMemory(id);
    const entries = strings.filter((text) => escapeText(text) in memory).map((text) => [text, unescapeText(memory[escapeText(text)])]);
    if (entries.length >= strings.length * 0.95) save(join(UI, `${id}.json`), Object.fromEntries(entries));
  }
}

async function main() {
  const stop = (text) => { console.log(`::error title=Nothing was translated::${text}`); process.exit(1); };
  const pages = globSync('website/dist/**/*.html', { cwd: ROOT }).filter((file) => !/dist[\\/](?:404\.html|[a-z]{2}(?:-[a-z]+)?[\\/])/.test(file));
  if (!pages.length) stop('Build the website first.');
  const strings = uiStrings();
  const sources = [...new Set([...pages.flatMap((file) => [...collect(readFileSync(join(ROOT, file), 'utf8'))]), ...strings.map(escapeText)])];
  const total = sources.reduce((sum, source) => sum + plainLength(source), 0);
  const memories = new Map(LANGUAGES.map(({ id }) => [id, readMemory(id)]));
  if (process.argv.includes('--count')) { console.log(`${sources.length} texts, ${total} characters for each language (${strings.length} of them in the browser)`); return; }
  const key = (process.env.DEEPL_API_KEY ?? '').trim();
  if (!key) stop('The secret DEEPL_API_KEY is not set.');
  const usage = await fetch(`${endpoint(key)}/v2/usage`, { headers: { Authorization: `DeepL-Auth-Key ${key}` } });
  if (!usage.ok) stop(explain(usage.status));
  const { character_count: used, character_limit: limit } = await usage.json();
  const jobs = plan(sources, memories, limit - used);
  for (const { language, missing } of jobs) {
    const memory = memories.get(language.id);
    for (let i = 0; i < missing.length; i += BATCH) {
      const batch = missing.slice(i, i + BATCH);
      try {
        const done = await translateBatch(batch, language, key);
        batch.forEach((source, n) => { memory[source] = done[n]; });
        save(join(MEMORY, `${language.id}.json`), memory);
      } catch (error) { writeUi(strings); stop(`${language.name}: ${error.message}`); }
    }
    console.log(`${language.name}: ${missing.length} texts`);
  }
  writeUi(strings);
  const finished = LANGUAGES.filter(({ id }) => existsSync(join(MEMORY, `${id}.json`))).map(({ name }) => name);
  console.log(`::notice title=Translations::${jobs.length ? `Translated ${jobs.map(({ language }) => language.name).join(', ')}.` : 'Everything was already translated.'} ${finished.length} languages in total. ${(limit - used - jobs.reduce((sum, { cost }) => sum + cost, 0)).toLocaleString('en')} characters left.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
