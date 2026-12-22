export interface KnownPage {
  title: string;
  url: string;
}

export interface Suggestion {
  kind: 'search' | 'page';
  start: string;
  rest: string;
  note: string;
  go: string;
}

export interface SuggestionSources {
  engine: string;
  asksEngine: boolean;
  pages: KnownPage[];
}

export const ENGINE_NAMES: Record<string, string> = {
  duckduckgo: 'DuckDuckGo', brave: 'Brave Search', startpage: 'Startpage', mojeek: 'Mojeek', google: 'Google',
};

const MOST_SEARCHES = 6;
const MOST_PAGES = 2;
const COMMON = [
  'coming soon', 'coming of age', 'coming to america', 'coming home', 'coming up roses', 'coming of age films',
  'weather today', 'weather tomorrow', 'weather radar', 'weather this weekend',
  'how clouds form', 'how to fly a kite', 'how to tie a tie', 'how to make pancakes',
  'kite flying near the sea', 'kite string knots', 'kite patterns to print',
];
const ENDINGS = ['meaning', 'today', 'near me', 'explained', 'pictures', 'online'];

const isAddress = (text: string) => /^[a-z]+:\/\//i.test(text) || (text.includes('.') && !text.includes(' '));

function searchesFor(typed: string): string[] {
  const lower = typed.toLowerCase();
  const known = COMMON.filter((phrase) => phrase.startsWith(lower) && phrase !== lower);
  const guesses = typed.endsWith(' ') || known.length ? [] : ENDINGS.map((ending) => `${lower} ${ending}`);
  return [...known, ...guesses].slice(0, MOST_SEARCHES);
}

function pagesFor(typed: string, pages: KnownPage[]): KnownPage[] {
  const lower = typed.trim().toLowerCase();
  const seen = new Set<string>();
  return pages.filter(({ title, url }) => {
    if (!/^https?:/.test(url) || seen.has(url) || !`${title} ${url}`.toLowerCase().includes(lower)) return false;
    seen.add(url);
    return true;
  }).slice(0, MOST_PAGES);
}

export function suggestionsFor(typed: string, { engine, asksEngine, pages }: SuggestionSources): Suggestion[] {
  const text = typed.trim();
  if (!text) return [];
  const address = isAddress(text);
  const first: Suggestion = address
    ? { kind: 'page', start: text, rest: '', note: 'Open this address', go: text }
    : { kind: 'search', start: text, rest: '', note: `${ENGINE_NAMES[engine] ?? 'Web'} Search`, go: text };
  const searches = asksEngine && !address
    ? searchesFor(typed).map((phrase): Suggestion => ({ kind: 'search', start: phrase.slice(0, text.length), rest: phrase.slice(text.length), note: '', go: phrase }))
    : [];
  const known = pagesFor(text, pages).map(({ title, url }): Suggestion => ({ kind: 'page', start: title, rest: '', note: url.replace(/^https?:\/\//, '').replace(/\/$/, ''), go: url }));
  return [first, ...searches, ...known];
}
