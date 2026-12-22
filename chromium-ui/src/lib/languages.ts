import { bridge } from './bridge';
import type { Language } from './language-list';
import { hasNativeSettings, sendWithPromise } from './native-prefs';

export interface SpellingLanguage extends Language { on: boolean; missing?: boolean }
export interface Languages {
  all: Language[];
  read: string[];
  running: string;
  chosen?: string;
  kite?: string[];
  spelling?: SpellingLanguage[];
  words: string[];
}

const SAMPLE_CODES = [
  'af', 'ar', 'bg', 'bn', 'ca', 'cs', 'cy', 'da', 'de', 'de-AT', 'de-CH', 'el', 'en', 'en-AU', 'en-CA', 'en-GB', 'en-IN', 'en-US', 'es', 'es-419', 'es-MX', 'et', 'eu', 'fa', 'fi', 'fil', 'fr', 'fr-CA', 'fr-CH',
  'ga', 'gl', 'gu', 'he', 'hi', 'hr', 'hu', 'hy', 'id', 'is', 'it', 'ja', 'ka', 'kk', 'kn', 'ko', 'lt', 'lv', 'mk', 'ml', 'mr', 'ms', 'nb', 'nl', 'nl-BE', 'pa', 'pl', 'pt-BR', 'pt-PT', 'ro', 'ru', 'sk', 'sl', 'sq', 'sr',
  'sv', 'sw', 'ta', 'te', 'th', 'tr', 'uk', 'ur', 'vi', 'zh-CN', 'zh-TW',
];
const SAMPLE_UI = ['ar', 'bg', 'ca', 'cs', 'da', 'de', 'el', 'en-GB', 'en-US', 'es', 'es-419', 'fi', 'fr', 'he', 'hi', 'hr', 'hu', 'id', 'it', 'ja', 'ko', 'lt', 'lv', 'nb', 'nl', 'pl', 'pt-BR', 'pt-PT', 'ro', 'ru', 'sk', 'sl', 'sr', 'sv', 'th', 'tr', 'uk', 'vi', 'zh-CN', 'zh-TW'];
const SPELLING_DELAY = 1200;

function nameIn(code: string, shownIn: string): string {
  try { return new Intl.DisplayNames([shownIn], { type: 'language' }).of(code) ?? code; } catch { return code; }
}

const describe = (code: string): Language => ({ code, name: nameIn(code, 'en'), own: nameIn(code, code) });

const startedWith: { language?: string } = {};

async function sample(): Promise<Languages> {
  const prefs = await bridge().getPrefs();
  const read = prefs['languages.preferred'] as string[];
  const checked = prefs['languages.spellcheckLanguages'] as string[];
  const chosen = String(prefs['languages.ui']);
  startedWith.language ??= chosen;
  return {
    words: prefs['languages.words'] as string[],
    all: SAMPLE_CODES.map(describe),
    read,
    running: startedWith.language,
    chosen,
    kite: SAMPLE_UI,
    spelling: read.filter((code) => code.includes('-') || !read.some((other) => other.startsWith(`${code}-`))).map((code) => ({ ...describe(code), on: checked.includes(code) })),
  };
}

let known: Languages | null = null;
const listeners = new Set<(languages: Languages) => void>();

function tell(languages: Languages): void {
  known = languages;
  for (const listener of listeners) listener(languages);
}

async function load(): Promise<void> {
  tell(hasNativeSettings() ? await sendWithPromise<Languages>('kiteGetLanguages') : await sample());
}

export function watchLanguages(listener: (languages: Languages) => void): () => void {
  listeners.add(listener);
  if (known) listener(known);
  else load().catch(() => undefined);
  return () => listeners.delete(listener);
}

async function change(message: string, args: unknown[], key: string, value: string | string[]): Promise<void> {
  if (hasNativeSettings()) {
    await sendWithPromise<Languages>(message, ...args).then(tell, load);
    return;
  }
  await bridge().setPref(key, value);
  await load();
}

export const setReadLanguages = (codes: string[]) => change('kiteSetReadLanguages', [codes], 'languages.preferred', codes);

export const setKiteLanguage = (code: string) => change('kiteSetKiteLanguage', [code], 'languages.ui', code);

export async function setSpelling(code: string, on: boolean): Promise<void> {
  const checked = (known?.spelling ?? []).filter((language) => language.on && language.code !== code).map((language) => language.code);
  await change('kiteSetSpelling', [code, on], 'languages.spellcheckLanguages', on ? [...checked, code] : checked);
  if (on && hasNativeSettings()) setTimeout(() => load().catch(() => undefined), SPELLING_DELAY);
}

export const setWord = (word: string, keep: boolean) => change(
  'kiteSetSpellingWord',
  [word, keep],
  'languages.words',
  keep ? [...new Set([...(known?.words ?? []), word])].sort((a, b) => a.localeCompare(b)) : (known?.words ?? []).filter((other) => other !== word),
);
