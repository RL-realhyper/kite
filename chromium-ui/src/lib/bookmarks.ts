export interface BookmarkLink { id: string; kind: 'link'; title: string; url: string }
export interface BookmarkFolder { id: string; kind: 'folder'; title: string; children: BookmarkNode[] }
export type BookmarkNode = BookmarkLink | BookmarkFolder;

export const BOOKMARKS_KEY = 'kite.bookmarks.v1';
export const ROOT_ID = 'bar';
const SAFE_URL = /^(https?|kite|file):/i;

const makeId = () => `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
const link = (title: string, url: string): BookmarkLink => ({ id: makeId(), kind: 'link', title, url });
const folder = (title: string, children: BookmarkNode[] = []): BookmarkFolder => ({ id: makeId(), kind: 'folder', title, children });

function starterTree(): BookmarkFolder {
  return {
    id: ROOT_ID, kind: 'folder', title: 'Bookmarks bar',
    children: [
      link('Wikipedia', 'https://wikipedia.org'),
      folder('Weather', [
        link('Clouds explained', 'https://example.com/clouds-explained'),
        folder('Maps', [link('Radar', 'https://example.org/weather-radar'), folder('Europe', [link('Storm season', 'https://weather.example/storm-season')])]),
      ]),
      folder('Reading', [link('Morning briefing', 'https://news.example/morning-briefing')]),
      link('OpenStreetMap', 'https://www.openstreetmap.org'),
    ],
  };
}

function isNode(value: unknown): value is BookmarkNode {
  if (typeof value !== 'object' || value === null) return false;
  const node = value as Partial<BookmarkFolder> & Partial<BookmarkLink>;
  if (typeof node.id !== 'string' || typeof node.title !== 'string') return false;
  if (node.kind === 'link') return typeof node.url === 'string' && SAFE_URL.test(node.url);
  return node.kind === 'folder' && Array.isArray(node.children) && node.children.every(isNode);
}

export interface BookmarkStorage { getItem(key: string): string | null; setItem(key: string, value: string): void }

export class BookmarkStore {
  root: BookmarkFolder;
  private listeners = new Set<() => void>();
  private storage: BookmarkStorage;

  constructor(storage: BookmarkStorage = localStorage) {
    this.storage = storage;
    this.root = this.read();
  }

  private read(): BookmarkFolder {
    try {
      const saved: unknown = JSON.parse(this.storage.getItem(BOOKMARKS_KEY) ?? 'null');
      if (isNode(saved) && saved.kind === 'folder') return saved;
    } catch {
      return starterTree();
    }
    return starterTree();
  }

  reload() { this.root = this.read(); this.announce(); }
  subscribe(listener: () => void) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  private announce() { for (const listener of this.listeners) listener(); }
  private save() { this.storage.setItem(BOOKMARKS_KEY, JSON.stringify(this.root)); this.announce(); }

  find(id: string, within: BookmarkFolder = this.root): { node: BookmarkNode; parent: BookmarkFolder | null } | null {
    if (within.id === id) return { node: within, parent: null };
    for (const node of within.children) {
      if (node.id === id) return { node, parent: within };
      if (node.kind === 'folder') {
        const found = this.find(id, node);
        if (found) return found;
      }
    }
    return null;
  }

  pathTo(id: string): string[] {
    const parent = this.find(id)?.parent;
    return !parent || parent.id === ROOT_ID ? [] : [...this.pathTo(parent.id), parent.id];
  }

  links(within: BookmarkFolder = this.root): BookmarkLink[] {
    return within.children.flatMap((node) => (node.kind === 'link' ? [node] : this.links(node)));
  }

  has(url: string) { return this.links().some((item) => item.url === url); }

  add(url: string, title: string, folderId = ROOT_ID): BookmarkLink | null {
    const target = this.find(folderId)?.node;
    if (!SAFE_URL.test(url) || target?.kind !== 'folder') return null;
    const item = link(title.trim() || url, url);
    target.children.push(item);
    this.save();
    return item;
  }

  addFolder(title: string, folderId = ROOT_ID): BookmarkFolder | null {
    const target = this.find(folderId)?.node;
    if (target?.kind !== 'folder') return null;
    const item = folder(title.trim() || 'New folder');
    target.children.push(item);
    this.save();
    return item;
  }

  rename(id: string, title: string) {
    const found = this.find(id);
    if (!found || !title.trim()) return;
    found.node.title = title.trim();
    this.save();
  }

  remove(id: string) {
    const found = this.find(id);
    if (!found?.parent) return;
    found.parent.children = found.parent.children.filter((node) => node.id !== id);
    this.save();
  }

  removeUrl(url: string) {
    for (const item of this.links()) if (item.url === url) this.remove(item.id);
  }

  move(id: string, folderId: string, beforeId?: string): boolean {
    const found = this.find(id);
    const target = this.find(folderId)?.node;
    if (!found?.parent || target?.kind !== 'folder' || id === beforeId) return false;
    if (found.node.kind === 'folder' && (found.node.id === folderId || this.find(folderId, found.node))) return false;
    found.parent.children = found.parent.children.filter((node) => node.id !== id);
    const index = beforeId ? target.children.findIndex((node) => node.id === beforeId) : -1;
    target.children.splice(index < 0 ? target.children.length : index, 0, found.node);
    this.save();
    return true;
  }
}
