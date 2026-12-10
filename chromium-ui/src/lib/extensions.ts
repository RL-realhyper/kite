export type SiteAccess = 'click' | 'specific' | 'all';

export interface ExtensionCommand {
  id: string;
  description: string;
  shortcut: string;
  global: boolean;
}

export interface Extension {
  id: string;
  name: string;
  version: string;
  description: string;
  iconUrl?: string;
  glyph: string;
  color: string;
  enabled: boolean;
  pinned: boolean;
  source: 'store' | 'unpacked';
  folder?: string;
  permissions: string[];
  hosts: string[];
  siteAccess: SiteAccess;
  sites: string[];
  allowPrivate: boolean;
  allowFileUrls: boolean;
  sizeBytes: number;
  worker: 'active' | 'inactive' | null;
  commands: ExtensionCommand[];
  installed: number;
}

export interface UnpackedResult {
  extension?: Extension;
  error?: string;
}

const STORE_KEY = 'kite.extensions.v1';
const COLORS = ['#6FB1FF', '#B9A8FF', '#F3A6C8', '#FFD98A', '#7FD8B6', '#2F6BFF'];
const day = 86_400_000;

function extensionId(seed: string): string {
  let h = 2166136261;
  let out = '';
  for (let round = 0; out.length < 32; round++) {
    for (const ch of seed + round) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    out += ((h >>> 0) % 16).toString(16);
    h = Math.imul(h, 2654435761);
  }
  return [...out].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
}

function sample(name: string, version: string, description: string, extra: Partial<Extension>): Extension {
  return {
    id: extensionId(name), name, version, description, glyph: name[0], color: COLORS[name.length % COLORS.length],
    enabled: true, pinned: false, source: 'store', permissions: ['storage'], hosts: [], siteAccess: 'click', sites: [],
    allowPrivate: false, allowFileUrls: false, sizeBytes: 600_000, worker: 'active', commands: [], installed: Date.now() - 30 * day, ...extra,
  };
}

function seed(): Extension[] {
  return [
    sample('Cloud Notes', '2.4.1', 'Jot notes on any page. They stay on this device.', {
      pinned: true, permissions: ['storage', 'activeTab', 'contextMenus'], sizeBytes: 1_400_000, color: '#6FB1FF',
      commands: [{ id: '_execute_action', description: 'Open Cloud Notes', shortcut: 'Alt+N', global: false }, { id: 'new-note', description: 'New note from selection', shortcut: '', global: false }],
    }),
    sample('Tab Tidy', '1.8.0', 'Sort, group and clean up your tabs with one click.', {
      permissions: ['tabs', 'tabGroups', 'storage'], sizeBytes: 420_000, worker: 'inactive', color: '#B9A8FF',
      commands: [{ id: 'tidy', description: 'Tidy this window', shortcut: 'Alt+T', global: false }],
    }),
    sample('Quiet Reader', '3.1.2', 'Strips clutter from articles for calm, focused reading.', {
      enabled: false, permissions: ['activeTab', 'scripting'], hosts: ['<all_urls>'], siteAccess: 'all', sizeBytes: 2_100_000, color: '#F3A6C8',
    }),
    sample('Word Hover', '5.0.0', 'Double-click any word to see what it means.', {
      permissions: ['storage'], hosts: ['<all_urls>'], siteAccess: 'specific', sites: ['wikipedia.org', 'example.com'], sizeBytes: 3_800_000, color: '#7FD8B6',
    }),
    sample('Hex Picker', '0.9.4', 'Pick any colour on a page and copy its hex code.', {
      source: 'unpacked', folder: 'dev/hex-picker', permissions: ['activeTab', 'clipboardWrite'], sizeBytes: 96_000, color: '#FFD98A', installed: Date.now() - 2 * day,
    }),
  ];
}

export class ExtensionStore {
  private items: Extension[];
  private listeners = new Set<(items: Extension[]) => void>();

  constructor() {
    let stored: Extension[] | null = null;
    try { stored = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null'); } catch { stored = null; }
    this.items = Array.isArray(stored) ? stored : seed();
    addEventListener('storage', (e) => {
      if (e.key !== STORE_KEY) return;
      try { this.items = JSON.parse(e.newValue ?? '[]'); } catch { return; }
      this.notify();
    });
  }

  list(): Extension[] { return this.items.map((x) => ({ ...x })); }

  subscribe(listener: (items: Extension[]) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  update(id: string, patch: Partial<Extension>) {
    this.items = this.items.map((x) => (x.id === id ? { ...x, ...patch } : x));
    this.commit();
  }

  remove(id: string) {
    this.items = this.items.filter((x) => x.id !== id);
    this.commit();
  }

  async loadUnpacked(files: File[], pinNew: boolean): Promise<UnpackedResult> {
    const manifestFile = files.filter((f) => /(^|\/)manifest\.json$/.test(f.webkitRelativePath || f.name))
      .sort((a, b) => (a.webkitRelativePath || a.name).length - (b.webkitRelativePath || b.name).length)[0];
    if (!manifestFile) return { error: 'This folder has no manifest.json. Pick the folder that contains it.' };
    const root = (manifestFile.webkitRelativePath || manifestFile.name).replace(/manifest\.json$/, '');
    let manifest: Record<string, unknown>;
    try { manifest = JSON.parse(await manifestFile.text()); } catch { return { error: 'manifest.json isn’t valid JSON.' }; }
    if (manifest.manifest_version !== 3) return { error: 'Kite runs Manifest V3 extensions. This one uses an older manifest version.' };
    const fileAt = (path: string) => files.find((f) => (f.webkitRelativePath || f.name) === root + path.replace(/^\.?\//, ''));
    const messages = await this.readMessages(fileAt, String(manifest.default_locale ?? 'en'));
    const text = (value: unknown) => String(value ?? '').replace(/^__MSG_(\w+)__$/, (_, key: string) => messages[key.toLowerCase()] ?? key);
    const name = text(manifest.name).trim();
    if (!name) return { error: 'manifest.json needs a name.' };
    const commands = Object.entries((manifest.commands ?? {}) as Record<string, { description?: string; suggested_key?: { default?: string } }>)
      .map(([id, c]) => ({ id, description: text(c.description) || (id === '_execute_action' ? `Open ${name}` : id), shortcut: c.suggested_key?.default ?? '', global: false }));
    const folder = root.replace(/\/$/, '') || manifestFile.name;
    const existing = this.items.find((x) => x.source === 'unpacked' && x.folder === folder);
    const extension: Extension = {
      ...sample(name, String(manifest.version ?? '0.0.0'), text(manifest.description), {}),
      id: existing?.id ?? extensionId(`${folder}:${name}`),
      iconUrl: await this.readIcon(manifest, fileAt),
      source: 'unpacked',
      folder,
      pinned: existing?.pinned ?? pinNew,
      permissions: (manifest.permissions as string[] | undefined) ?? [],
      hosts: (manifest.host_permissions as string[] | undefined) ?? [],
      siteAccess: existing?.siteAccess ?? 'click',
      sizeBytes: files.reduce((n, f) => n + f.size, 0),
      worker: (manifest.background as { service_worker?: string } | undefined)?.service_worker ? 'active' : null,
      commands,
      installed: Date.now(),
    };
    this.items = existing ? this.items.map((x) => (x.id === existing.id ? extension : x)) : [...this.items, extension];
    this.commit();
    return { extension };
  }

  private async readMessages(fileAt: (p: string) => File | undefined, locale: string): Promise<Record<string, string>> {
    const file = fileAt(`_locales/${locale}/messages.json`) ?? fileAt('_locales/en/messages.json');
    if (!file) return {};
    try {
      const raw = JSON.parse(await file.text()) as Record<string, { message?: string }>;
      return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.toLowerCase(), v.message ?? '']));
    } catch {
      return {};
    }
  }

  private async readIcon(manifest: Record<string, unknown>, fileAt: (p: string) => File | undefined): Promise<string | undefined> {
    const icons = (manifest.icons ?? {}) as Record<string, string>;
    const best = Object.keys(icons).map(Number).filter((n) => n <= 128).sort((a, b) => b - a)[0];
    const file = best ? fileAt(icons[String(best)]) : undefined;
    if (!file || file.size > 256_000 || !/\.(png|jpe?g|gif|webp)$/i.test(file.name)) return undefined;
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => resolve(undefined);
      reader.readAsDataURL(file);
    });
  }

  private commit() {
    localStorage.setItem(STORE_KEY, JSON.stringify(this.items));
    this.notify();
  }

  private notify() {
    const snapshot = this.list();
    for (const l of this.listeners) l(snapshot);
  }
}
