import { html as litHtml, type TemplateResult } from 'lit';
import { readTemplate, type Spot } from './i18n-text';

type Dictionary = Record<string, string>;

const files = import.meta.glob<{ default: Dictionary }>('../i18n/*.json');
const ids = new Map(Object.keys(files).map((path) => [/([\w-]+)\.json$/.exec(path)![1], path]));

export function pickLanguage(wanted: readonly string[], available: Iterable<string>): string {
  const have = new Set(available);
  for (const tag of wanted) {
    const lower = tag.toLowerCase();
    const base = lower.split('-')[0];
    if (base === 'en') return 'en';
    if (have.has(lower)) return lower;
    if (have.has(base)) return base;
    const near = [...have].find((id) => id.startsWith(`${base}-`));
    if (near) return near;
    if (['no', 'nn'].includes(base) && have.has('nb')) return 'nb';
  }
  return 'en';
}

export const language = typeof navigator === 'undefined' ? 'en' : pickLanguage([navigator.language], ids.keys());

let dictionary: Dictionary | null = null;
if (language !== 'en') {
  try {
    dictionary = (await files[ids.get(language)!]()).default;
    document.documentElement.lang = language;
    document.title = dictionary[document.title] ?? document.title;
  } catch {
    dictionary = null;
  }
}

export function t(text: string, ...values: (string | number)[]): string {
  const found = dictionary?.[text] ?? text;
  return values.length ? found.replace(/\{(\d+)\}/g, (whole, index: string) => String(values[Number(index)] ?? whole)) : found;
}

const templates = new WeakMap<TemplateStringsArray, { strings: TemplateStringsArray; spots: Spot[] }>();

export function html(strings: TemplateStringsArray, ...values: unknown[]): TemplateResult<1> {
  if (!dictionary) return litHtml(strings, ...values);
  let known = templates.get(strings);
  if (!known) {
    const { strings: translated, spots } = readTemplate(strings, (text) => dictionary![text] ?? text);
    known = { strings: Object.assign([...translated], { raw: [...translated] }) as unknown as TemplateStringsArray, spots };
    templates.set(strings, known);
  }
  const { spots } = known;
  return litHtml(known.strings, ...values.map((value, index) => (typeof value === 'string' && spots[index] !== 'other' ? dictionary![value.trim()] ?? value : value)));
}
