import { needsTranslation } from './languages.mjs';

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'textarea', 'title']);
const INLINE = new Set(['a', 'b', 'strong', 'em', 'i', 'small', 'span', 'code', 'br', 'sup', 'kbd', 'svg', 'astro-slot']);
const SKIP = new Set(['script', 'style', 'svg', 'code', 'pre', 'canvas', 'textarea']);
const TEXT_ATTRIBUTE = /\s(aria-label|title|alt|placeholder|data-text-[a-z-]+)="([^"]*)"/g;
const META = /\b(?:name="description"|property="og:(?:title|description)")/;
const TAG = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:\s+[^\s=>/"']+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>/gi;

export function parse(source) {
  const root = { tag: '#root', open: '', close: '', children: [] };
  const stack = [root];
  let at = 0;
  const top = () => stack[stack.length - 1];
  const text = (value) => { if (value) top().children.push({ text: value }); };
  TAG.lastIndex = 0;
  for (let found = TAG.exec(source); found; found = TAG.exec(source)) {
    text(source.slice(at, found.index));
    at = TAG.lastIndex;
    const [whole, closing, opening, , selfClosing] = found;
    if (closing) {
      if (top().tag !== closing.toLowerCase()) throw new Error(`</${closing}> does not close <${top().tag}>`);
      stack.pop().close = whole;
    } else if (opening) {
      const node = { tag: opening.toLowerCase(), open: whole, close: '', children: [] };
      top().children.push(node);
      if (selfClosing || VOID.has(node.tag)) continue;
      stack.push(node);
      if (RAW.has(node.tag)) {
        const end = source.toLowerCase().indexOf(`</${node.tag}`, at);
        if (end < 0) throw new Error(`<${node.tag}> is never closed`);
        text(source.slice(at, end));
        at = end;
        TAG.lastIndex = end;
      }
    } else top().children.push({ text: whole, comment: true });
  }
  text(source.slice(at));
  if (stack.length !== 1) throw new Error(`<${top().tag}> is never closed`);
  return root;
}

export const serialize = (node) => (node.text !== undefined ? node.text : `${node.open}${node.children.map(serialize).join('')}${node.close}`);

const untranslatable = (node) => SKIP.has(node.tag) || /\stranslate="no"/.test(node.open);
const letters = (node) => (node.text !== undefined ? !node.comment && /\p{L}/u.test(node.text) : !untranslatable(node) && node.children.some(letters));
const directText = (node) => node.text !== undefined && !node.comment && /\p{L}/u.test(node.text);
const partOfSentence = (node) => (node.text !== undefined ? !node.comment && /\S/.test(node.text) : node.tag === 'code' || letters(node));
const inline = (node) => node.text !== undefined || INLINE.has(node.tag);

function simplify(nodes, kept) {
  return nodes.map((node) => {
    if (node.text !== undefined) return node.comment ? '' : node.text.replace(/[ \t\r\n]+/g, ' ');
    const index = kept.push(node) - 1;
    if (untranslatable(node) || !letters(node)) return `<i id="${index}" translate="no">${node.tag === 'code' ? serialize({ open: '', close: '', children: node.children }) : ''}</i>`;
    return `<a id="${index}">${simplify(node.children, kept)}</a>`;
  }).join('');
}

function restore(translated, kept) {
  const seen = new Set();
  const build = (nodes) => nodes.map((node) => {
    if (node.text !== undefined) return node;
    const index = Number(/\sid="(\d+)"/.exec(node.open)?.[1] ?? -1);
    const original = kept[index];
    if (!original || seen.has(index)) throw new Error('markup changed');
    seen.add(index);
    return node.tag === 'i' ? original : { ...original, children: build(node.children) };
  });
  const nodes = build(parse(translated).children);
  if (seen.size !== kept.length) throw new Error('markup is missing');
  return nodes;
}

export function eachSegment(root, visit) {
  const walk = (node) => {
    if (node.text !== undefined || untranslatable(node)) return;
    const result = [];
    let run = [];
    const finish = () => {
      if (!run.some(directText)) { run.forEach(walk); result.push(...run); run = []; return; }
      const first = run.findIndex(partOfSentence);
      const last = run.findLastIndex(partOfSentence);
      const kept = [];
      const raw = simplify(run.slice(first, last + 1), kept);
      const source = raw.trim();
      const translated = needsTranslation(source) ? visit(source) : undefined;
      let middle = run.slice(first, last + 1);
      if (translated !== undefined) {
        try {
          middle = [{ text: raw.startsWith(' ') ? ' ' : '' }, ...restore(translated, kept), { text: raw.endsWith(' ') ? ' ' : '' }];
        } catch { middle = run.slice(first, last + 1); }
      }
      result.push(...run.slice(0, first), ...middle, ...run.slice(last + 1));
      run = [];
    };
    for (const child of node.children) {
      if (inline(child)) run.push(child);
      else { finish(); walk(child); result.push(child); }
    }
    finish();
    node.children = result;
  };
  const attributes = (node) => {
    if (node.text !== undefined) return;
    const replace = (whole, name, value) => {
      const translated = needsTranslation(value) ? visit(value) : undefined;
      return translated === undefined ? whole : ` ${name}="${translated.replaceAll('"', '&quot;')}"`;
    };
    if (!/\stranslate="no"/.test(node.open)) node.open = node.open.replace(TEXT_ATTRIBUTE, replace);
    if (node.tag === 'meta' && META.test(node.open)) node.open = node.open.replace(/\s(content)="([^"]*)"/, replace);
    if (node.tag === 'title' && node.children[0]) {
      const value = node.children[0].text;
      const translated = needsTranslation(value) ? visit(value) : undefined;
      if (translated !== undefined) node.children = [{ text: translated }];
      return;
    }
    if (!SKIP.has(node.tag)) node.children.forEach(attributes);
  };
  attributes(root);
  const body = findTag(root, 'body');
  if (body) walk(body);
}

export function findTag(node, tag) {
  if (node.text !== undefined) return undefined;
  if (node.tag === tag) return node;
  for (const child of node.children) { const found = findTag(child, tag); if (found) return found; }
  return undefined;
}
