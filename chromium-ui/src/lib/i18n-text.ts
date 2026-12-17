export const TEXT_ATTRIBUTES = ['label', 'aria-label', 'title', 'placeholder', 'description', 'heading', 'alt', 'note', 'hint'];

const ATTRIBUTE = new RegExp(`(\\s(?:${TEXT_ATTRIBUTES.join('|')})=)(["'])([^"']*)\\2`, 'g');
const OPEN_ATTRIBUTE = /\s([.@?]?[\w-]+)=(["']?)[^"'>]*$/;

export type Spot = 'text' | 'attribute' | 'other';
export type Translate = (text: string) => string;

export const translatable = (text: string) => /\p{L}{2,}/u.test(text);

function swap(text: string, translate: Translate): string {
  const trimmed = text.trim().replace(/\s+/g, ' ');
  if (!translatable(trimmed)) return text;
  const translated = translate(trimmed);
  if (translated === trimmed) return text;
  return `${/^\s*/.exec(text)![0]}${translated.replace(/&(?![a-z#0-9]+;)/gi, '&amp;').replaceAll('<', '&lt;')}${/\s*$/.exec(text)![0]}`;
}

export function readTemplate(strings: readonly string[], translate: Translate): { strings: string[]; spots: Spot[] } {
  let inTag = false;
  let skipping = '';
  let attribute = '';
  const output: string[] = [];
  const spots: Spot[] = [];
  for (const piece of strings) {
    let result = '';
    let rest = piece;
    while (rest) {
      if (inTag) {
        const end = rest.indexOf('>');
        const tag = end < 0 ? rest : rest.slice(0, end + 1);
        result += tag.replace(ATTRIBUTE, (_whole, start: string, quote: string, value: string) => `${start}${quote}${swap(value, translate).replaceAll('"', '&quot;')}${quote}`);
        rest = end < 0 ? '' : rest.slice(end + 1);
        attribute = end < 0 ? OPEN_ATTRIBUTE.exec(tag)?.[1] ?? '' : '';
        if (end >= 0) inTag = false;
      } else {
        const start = rest.search(/<[a-zA-Z/!]/);
        const text = start < 0 ? rest : rest.slice(0, start);
        result += skipping ? text : swap(text, translate);
        rest = start < 0 ? '' : rest.slice(start);
        if (rest) {
          inTag = true;
          const opened = /^<(style|script|code|pre)\b/.exec(rest)?.[1];
          if (opened) skipping = opened;
          else if (skipping && rest.startsWith(`</${skipping}`)) skipping = '';
        }
      }
    }
    output.push(result);
    if (!inTag) spots.push(skipping ? 'other' : 'text');
    else spots.push(TEXT_ATTRIBUTES.includes(attribute.replace(/^\./, '')) ? 'attribute' : 'other');
  }
  return { strings: output, spots: spots.slice(0, -1) };
}
