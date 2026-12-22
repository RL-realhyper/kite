import { html as litHtml, type TemplateResult } from 'lit';
import { readTemplate, type Spot } from './i18n-text';
import { demo } from './runtime';
import { currentDictionary, useDictionary, type Dictionary } from './words';

export { phrase, t, texts } from './words';

const files = import.meta.glob<{ default: Dictionary }>('../i18n/*.json');
const ids = new Map(Object.keys(files).map((path) => [/([\w-]+)\.json$/.exec(path)![1], path]));

export function pickLanguage(wanted: readonly string[], available: Iterable<string>): string {
  const have = new Set(available);
  for (const tag of wanted) {
    const lower = tag.toLowerCase();
    const base = lower.split('-')[0];
    if (base === 'en') return 'en';
    if (have.has(lower)) return lower;
    if (/^zh-(hk|mo|hant)/.test(lower) && have.has('zh-tw')) return 'zh-tw';
    if (have.has(base)) return base;
    const near = [...have].find((id) => id.startsWith(`${base}-`));
    if (near) return near;
    if (['no', 'nn'].includes(base) && have.has('nb')) return 'nb';
  }
  return 'en';
}

export const language = typeof navigator === 'undefined' ? 'en' : pickLanguage([(demo && new URLSearchParams(location.search).get('lang')) || navigator.language], ids.keys());

if (language !== 'en') {
  try {
    const dictionary = (await files[ids.get(language)!]()).default;
    useDictionary(dictionary);
    document.documentElement.lang = language;
    document.title = dictionary[document.title] ?? document.title;
  } catch {
    useDictionary(null);
  }
}

export const translatedInto = (): Iterable<string> => ids.keys();

const templates = new WeakMap<TemplateStringsArray, { strings: TemplateStringsArray; spots: Spot[] }>();

export function html(strings: TemplateStringsArray, ...values: unknown[]): TemplateResult<1> {
  const dictionary = currentDictionary();
  if (!dictionary) return litHtml(strings, ...values);
  let known = templates.get(strings);
  if (!known) {
    const { strings: translated, spots } = readTemplate(strings, (text) => dictionary[text] ?? text);
    known = { strings: Object.assign([...translated], { raw: [...translated] }) as unknown as TemplateStringsArray, spots };
    templates.set(strings, known);
  }
  const { spots } = known;
  return litHtml(known.strings, ...values.map((value, index) => (typeof value === 'string' && spots[index] !== 'other' ? dictionary[value.trim()] ?? value : value)));
}
