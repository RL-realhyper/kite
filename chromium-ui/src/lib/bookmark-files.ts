export interface CarriedLink { title: string; url: string }
export interface CarriedFolder { title: string; children: CarriedNode[] }
export type CarriedNode = CarriedLink | CarriedFolder;

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const textOf = (value: unknown): string => (typeof value === 'string' ? value : '');

function fromChromium(value: unknown): CarriedNode[] {
  if (!isObject(value)) return [];
  const title = textOf(value.name);
  if (value.type === 'url') return textOf(value.url) ? [{ title, url: textOf(value.url) }] : [];
  return [{ title, children: listOf(value.children).flatMap(fromChromium) }];
}

export function readChromium(text: string): CarriedNode[] {
  const file: unknown = JSON.parse(text);
  if (!isObject(file) || !isObject(file.roots)) return [];
  const { bookmark_bar: bar, other, synced } = file.roots;
  const inBar = isObject(bar) ? listOf(bar.children).flatMap(fromChromium) : [];
  return withoutEmpty([...inBar, ...[other, synced].flatMap(fromChromium)]);
}

const FIREFOX_NAMES: Record<string, string> = { menu________: 'Bookmarks menu', unfiled_____: 'Other bookmarks', mobile______: 'Mobile bookmarks' };

function fromFirefox(value: unknown): CarriedNode[] {
  if (!isObject(value)) return [];
  const title = textOf(value.title);
  const url = textOf(value.uri);
  if (url) return url.startsWith('place:') ? [] : [{ title: title || url, url }];
  if (!Array.isArray(value.children)) return [];
  const children = value.children.flatMap(fromFirefox);
  return children.length ? [{ title: FIREFOX_NAMES[textOf(value.guid)] ?? title, children }] : [];
}

export function readFirefox(text: string): CarriedNode[] {
  const file: unknown = JSON.parse(text);
  if (!isObject(file)) return [];
  const roots = listOf(file.children).filter(isObject);
  const bar = roots.find((root) => root.guid === 'toolbar_____');
  const inBar = bar ? listOf(bar.children).flatMap(fromFirefox) : [];
  return [...inBar, ...roots.filter((root) => root !== bar).flatMap(fromFirefox)];
}

const PACKED_MARK = 'mozLz40\0';
const MOST_BYTES = 256 * 1024 * 1024;

export function unpackFirefox(packed: Uint8Array): string {
  const mark = String.fromCharCode(...packed.subarray(0, 8));
  if (mark !== PACKED_MARK) throw new Error('Not a Firefox bookmarks backup');
  const size = new DataView(packed.buffer, packed.byteOffset).getUint32(8, true);
  if (size > MOST_BYTES) throw new Error('The backup is too large');
  const output = new Uint8Array(size);
  let from = 12;
  let to = 0;
  const lengthFrom = (start: number): number => {
    let length = start;
    if (start !== 15) return length;
    for (let more = 255; more === 255; length += more) {
      if (from >= packed.length) throw new Error('The backup ends too early');
      more = packed[from++];
    }
    return length;
  };
  while (from < packed.length) {
    const token = packed[from++];
    const plain = lengthFrom(token >> 4);
    if (from + plain > packed.length || to + plain > size) throw new Error('The backup is damaged');
    output.set(packed.subarray(from, from + plain), to);
    from += plain;
    to += plain;
    if (from >= packed.length) break;
    const back = packed[from] | (packed[from + 1] << 8);
    from += 2;
    const repeated = lengthFrom(token & 15) + 4;
    if (!back || back > to || to + repeated > size) throw new Error('The backup is damaged');
    for (let i = 0; i < repeated; i++, to++) output[to] = output[to - back];
  }
  return new TextDecoder().decode(output.subarray(0, to));
}

const withoutEmpty = (nodes: CarriedNode[]): CarriedNode[] => nodes.flatMap((node): CarriedNode[] => {
  if (!('children' in node)) return [node];
  const children = withoutEmpty(node.children);
  return children.length ? [{ ...node, children }] : [];
});

const TOKENS = /<h3\b([^>]*)>([\s\S]*?)<\/h3>|<a\b([^>]*)>([\s\S]*?)<\/a>|<dl\b[^>]*>|<\/dl>/gi;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function plainText(markup: string): string {
  return markup.replace(/<[^>]*>/g, '').replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, name: string) => {
    if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? whole;
    const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  }).trim();
}

export function readHtml(text: string): CarriedNode[] {
  const top: CarriedNode[] = [];
  const open: CarriedNode[][] = [];
  let named: CarriedFolder | null = null;
  let bar: CarriedFolder | null = null;
  for (const [token, folderTraits, folderName, linkTraits, linkName] of text.matchAll(TOKENS)) {
    const here = open.at(-1) ?? top;
    if (folderName !== undefined) {
      named = { title: plainText(folderName), children: [] };
      if (/personal_toolbar_folder\s*=\s*"?true/i.test(folderTraits)) bar = named;
      here.push(named);
    } else if (linkName !== undefined) {
      const url = plainText(/href\s*=\s*"([^"]*)"/i.exec(linkTraits)?.[1] ?? '');
      if (url) here.push({ title: plainText(linkName) || url, url });
    } else if (token[1] === '/') {
      open.pop();
    } else {
      open.push(named ? named.children : here);
      named = null;
    }
  }
  return withoutEmpty(bar ? [...bar.children, ...top.filter((node) => node !== bar)] : top);
}

export function readAny(name: string, bytes: Uint8Array): CarriedNode[] {
  if (/\.jsonlz4$/i.test(name)) return readFirefox(unpackFirefox(bytes));
  const text = new TextDecoder().decode(bytes);
  if (!text.trimStart().startsWith('{')) return readHtml(text);
  const file: unknown = JSON.parse(text);
  return isObject(file) && 'roots' in file ? readChromium(text) : readFirefox(text);
}

export function bookmarksIn<T extends { name: string }>(files: T[]): T | undefined {
  const backups = files.filter((file) => /^bookmarks-.*\.jsonlz4$/i.test(file.name)).sort((a, b) => a.name.localeCompare(b.name));
  return files.find((file) => file.name === 'Bookmarks') ?? backups.at(-1) ?? files.find((file) => /^bookmarks.*\.html?$/i.test(file.name));
}
