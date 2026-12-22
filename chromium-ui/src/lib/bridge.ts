import { writeSetup } from './setup';
import { parentOrigin } from './embed';
import { demo, insideKite } from './runtime';
import { ExtensionStore, type Extension, type UnpackedResult } from './extensions';
import { Vault, type VaultRecord, type VaultStatus } from './vault';
import { DEFAULT_PREFS, PREF_STORAGE_KEY, type PrefValue, type Prefs } from './prefs';
import { bookmarksIn, readAny, type CarriedNode } from './bookmark-files';
import { checkForUpdate, type UpdateInfo } from './updates';
import { checkPassword, type BreachResult } from './breach';
import { t } from './words';
import { SiteShieldStore, sampleBlocked, type BlockedItem, type SiteShield } from './site-shield';
import {
  DNS_ADDRESS, DNS_MODE, NATIVE_PREFS, addNativeListener, engineName, hasNativeSettings, secureDnsAddress, secureDnsChoice,
  sendMessage, sendWithPromise, type NativeEntry, type NativeSnapshot, type SearchEngine,
} from './native-prefs';

export type ImportItem = 'bookmarks' | 'history' | 'searchEngines' | 'passwords';

export interface ImportSource {
  id: string;
  browser: 'chrome' | 'edge' | 'brave' | 'firefox' | 'file' | 'folder';
  name: string;
  profile?: string;
  path?: string;
  available: ImportItem[];
}

export interface ImportProgress {
  item: ImportItem;
  done: number;
  total: number;
}

export interface ImportResult {
  importId: string;
  bookmarks: number;
  folders: number;
  history: number;
  searchEngines: number;
  skippedDuplicates: number;
  others?: ImportItem[];
}

export type ClearRange = 'hour' | 'day' | 'week' | 'month' | 'all';
export type ClearType = 'history' | 'downloads' | 'cookies' | 'cache' | 'passwords' | 'autofill' | 'siteSettings' | 'hostedApps';

export interface ClearResult {
  cacheBytes: number;
  sites: number;
  historyItems: number;
}

export type DownloadState = 'in_progress' | 'paused' | 'complete' | 'cancelled' | 'failed' | 'blocked';

export interface DownloadItem {
  id: string;
  fileName: string;
  url: string;
  host: string;
  totalBytes: number;
  receivedBytes: number;
  state: DownloadState;
  startTime: number;
  endTime?: number;
  bytesPerSecond: number;
  reason?: string;
  missing?: boolean;
  openWhenDone?: boolean;
}

export interface SyncDevice {
  id: string;
  name: string;
  lastSeen: number;
  thisDevice: boolean;
}

export interface SyncState {
  inChain: boolean;
  code?: string;
  devices: SyncDevice[];
  lastSync?: number;
}

export interface SavedPassword {
  id: string;
  site: string;
  username: string;
  updated: number;
  reused: boolean;
}

export interface Shortcut {
  id: string;
  title: string;
  url: string;
  iconUrl?: string;
}

export interface BrowserBridge {
  getShortcuts(): Promise<Shortcut[]>;
  addShortcut(title: string, url: string): Promise<Shortcut[]>;
  removeShortcut(id: string): Promise<Shortcut[]>;
  getBlockedThisWeek(): Promise<number | null>;
  navigate(input: string): Promise<string>;
  getPrefs(): Promise<Prefs>;
  setPref(key: string, value: PrefValue): Promise<void>;
  resetPrefs(prefix?: string): Promise<void>;
  onPrefsChanged(listener: (prefs: Prefs) => void): () => void;
  detectImportSources(): Promise<ImportSource[]>;
  pickImportPath(kind: 'file' | 'folder'): Promise<ImportSource | null>;
  importData(sourceId: string, items: ImportItem[], onProgress: (p: ImportProgress) => void): Promise<ImportResult>;
  undoImport(importId: string): Promise<void>;
  clearBrowsingData(range: ClearRange, types: ClearType[]): Promise<ClearResult>;
  estimateCacheSize(): Promise<number>;
  getSyncState(): Promise<SyncState>;
  startSyncChain(): Promise<SyncState>;
  joinSyncChain(code: string): Promise<SyncState>;
  leaveSyncChain(): Promise<SyncState>;
  removeSyncDevice(id: string): Promise<SyncState>;
  getPasswords(): Promise<SavedPassword[]>;
  revealPassword(id: string): Promise<string | null>;
  checkPasswordBreaches(): Promise<Record<string, BreachResult>>;
  getVaultStatus(): Promise<VaultStatus>;
  confirmDeviceOwner(reason: string): Promise<boolean>;
  exportSettings(passphrase?: string): Promise<Blob>;
  getDownloads(): Promise<DownloadItem[]>;
  onDownloadsChanged(listener: (items: DownloadItem[]) => void): () => void;
  pauseDownload(id: string): Promise<void>;
  resumeDownload(id: string): Promise<void>;
  cancelDownload(id: string): Promise<void>;
  removeDownload(id: string): Promise<void>;
  retryDownload(id: string): Promise<void>;
  openDownload(id: string): Promise<void>;
  showDownloadInFolder(id: string): Promise<void>;
  clearDownloads(): Promise<void>;
  keepDownload(id: string): Promise<void>;
  openDownloadWhenDone(id: string, open: boolean): Promise<void>;
  openDownloadsFolder(): Promise<void>;
  getExtensions(): Promise<Extension[]>;
  onExtensionsChanged(listener: (items: Extension[]) => void): () => void;
  updateExtension(id: string, patch: Partial<Extension>): Promise<void>;
  removeExtension(id: string): Promise<void>;
  loadUnpackedExtension(files: File[]): Promise<UnpackedResult>;
  checkExtensionUpdates(): Promise<number>;
  checkForUpdates(): Promise<UpdateInfo>;
  getSiteShield(host: string): Promise<{ settings: SiteShield; custom: boolean }>;
  setSiteShield(host: string, patch: Partial<SiteShield>): Promise<SiteShield>;
  resetSiteShield(host: string): Promise<SiteShield>;
  getBlocked(host: string, count: number): Promise<BlockedItem[]>;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MB = 1024 * 1024;

function randomCode(): string {
  const words = ['amber', 'breeze', 'cirrus', 'dawn', 'ember', 'feather', 'glide', 'halo', 'iris', 'jade', 'kestrel', 'lumen', 'meadow', 'nimbus', 'orbit', 'pearl', 'quill', 'ripple', 'stratus', 'tide', 'updraft', 'velvet', 'willow', 'zephyr'];
  const pick = () => words[crypto.getRandomValues(new Uint32Array(1))[0] % words.length];
  return Array.from({ length: 12 }, pick).join(' ');
}

const SEARCH_URLS: Record<string, string> = {
  duckduckgo: 'https://duckduckgo.com/?q=',
  brave: 'https://search.brave.com/search?q=',
  startpage: 'https://www.startpage.com/do/search?q=',
  mojeek: 'https://www.mojeek.com/search?q=',
  google: 'https://www.google.com/search?q=',
};

export function resolveInput(input: string, engine: string): string {
  const text = input.trim();
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) return text;
  if (/^[^\s]+\.[a-z]{2,}(\/\S*)?$/i.test(text) && !text.includes(' ')) return `https://${text}`;
  return (SEARCH_URLS[engine] ?? SEARCH_URLS.duckduckgo) + encodeURIComponent(text);
}

const SHORTCUT_KEY = 'kite.shortcuts.v1';
const DEFAULT_SHORTCUTS: Shortcut[] = [
  { id: 's1', title: 'Wiki', url: 'https://wikipedia.org' },
  { id: 's2', title: 'Maps', url: 'https://www.openstreetmap.org' },
  { id: 's3', title: 'News', url: 'https://news.example' },
  { id: 's4', title: 'Mail', url: 'https://mail.example' },
  { id: 's5', title: 'Code', url: 'https://codeberg.org' },
].filter((s) => !(insideKite || demo) || !s.url.endsWith('.example'));

class LocalBridge implements BrowserBridge {
  private shortcuts: Shortcut[] = (() => { try { return JSON.parse(localStorage.getItem(SHORTCUT_KEY) ?? '') as Shortcut[]; } catch { return DEFAULT_SHORTCUTS; } })();

  private saveShortcuts() { localStorage.setItem(SHORTCUT_KEY, JSON.stringify(this.shortcuts)); return [...this.shortcuts]; }
  async getShortcuts() { return [...this.shortcuts]; }
  async addShortcut(title: string, url: string) {
    this.shortcuts.push({ id: `s${Date.now()}`, title: title.trim() || new URL(resolveInput(url, 'duckduckgo')).hostname, url: resolveInput(url, 'duckduckgo') });
    return this.saveShortcuts();
  }
  async removeShortcut(id: string) { this.shortcuts = this.shortcuts.filter((s) => s.id !== id); return this.saveShortcuts(); }
  async getBlockedThisWeek(): Promise<number | null> { return insideKite || demo ? null : 2481; }
  async navigate(input: string) {
    const url = resolveInput(input, String(this.prefs['search.engine']));
    if (window.parent !== window) window.parent.postMessage({ type: 'kite-navigate', url }, parentOrigin());
    else if (insideKite) location.assign(url);
    return url;
  }
  protected prefs: Prefs;
  protected prefListeners = new Set<(p: Prefs) => void>();
  protected downloadListeners = new Set<(d: DownloadItem[]) => void>();
  private downloads: DownloadItem[];
  private sync: SyncState = { inChain: false, devices: [] };
  private ticker?: number;

  constructor() {
    let stored: Prefs = {};
    try { stored = JSON.parse(localStorage.getItem(PREF_STORAGE_KEY) ?? '{}'); } catch { stored = {}; }
    this.prefs = { ...DEFAULT_PREFS, ...stored };
    addEventListener('storage', (e) => {
      if (e.key !== PREF_STORAGE_KEY) return;
      let next: Prefs = {};
      try { next = JSON.parse(e.newValue ?? '{}'); } catch { next = {}; }
      this.prefs = { ...DEFAULT_PREFS, ...next };
      for (const l of this.prefListeners) l({ ...this.prefs });
    });
    const now = Date.now();
    this.downloads = [
      { id: 'd1', fileName: 'cloud-atlas.pdf', url: 'https://example.org/files/cloud-atlas.pdf', host: 'example.org', totalBytes: 48 * MB, receivedBytes: 11 * MB, state: 'in_progress', startTime: now - 9_000, bytesPerSecond: 0 },
      { id: 'd2', fileName: 'kite-wallpapers.zip', url: 'https://example.com/wallpapers.zip', host: 'example.com', totalBytes: 812 * MB, receivedBytes: 96 * MB, state: 'in_progress', startTime: now - 20_000, bytesPerSecond: 0 },
      { id: 'd3', fileName: 'sky-photos.zip', url: 'https://example.com/sky-photos.zip', host: 'example.com', totalBytes: 182 * MB, receivedBytes: 182 * MB, state: 'complete', startTime: now - 3_600_000, endTime: now - 3_540_000, bytesPerSecond: 0 },
      { id: 'd4', fileName: 'weather-data.csv', url: 'https://example.net/weather.csv', host: 'example.net', totalBytes: 640 * 1024, receivedBytes: 640 * 1024, state: 'complete', startTime: now - 90_000_000, endTime: now - 89_990_000, bytesPerSecond: 0 },
      { id: 'd5', fileName: 'setup-unknown.exe', url: 'http://example.biz/setup.exe', host: 'example.biz', totalBytes: 12 * MB, receivedBytes: 0, state: 'blocked', startTime: now - 92_000_000, bytesPerSecond: 0, reason: 'Blocked because it was served over an insecure connection (HTTP).' },
    ];
  }

  private savePrefs() {
    const changed = Object.fromEntries(Object.entries(this.prefs).filter(([k, v]) => JSON.stringify(DEFAULT_PREFS[k]) !== JSON.stringify(v)));
    localStorage.setItem(PREF_STORAGE_KEY, JSON.stringify(changed));
    for (const l of this.prefListeners) l({ ...this.prefs });
  }

  async getPrefs() { return { ...this.prefs }; }
  async setPref(key: string, value: PrefValue) { this.prefs[key] = value; this.savePrefs(); }
  async resetPrefs(prefix?: string) {
    for (const key of Object.keys(DEFAULT_PREFS)) if (!prefix || key.startsWith(prefix)) this.prefs[key] = DEFAULT_PREFS[key];
    this.savePrefs();
  }
  onPrefsChanged(listener: (p: Prefs) => void) { this.prefListeners.add(listener); return () => this.prefListeners.delete(listener); }

  async detectImportSources(): Promise<ImportSource[]> {
    await wait(250);
    const all: ImportItem[] = ['bookmarks', 'history', 'searchEngines', 'passwords'];
    return [
      { id: 'chrome:Default', browser: 'chrome', name: 'Google Chrome', profile: 'Person 1', available: all },
      { id: 'edge:Default', browser: 'edge', name: 'Microsoft Edge', profile: 'Work', available: all },
      { id: 'brave:Default', browser: 'brave', name: 'Brave', profile: 'Personal', available: all },
      { id: 'firefox:default-release', browser: 'firefox', name: 'Mozilla Firefox', profile: 'default-release', available: ['bookmarks', 'history', 'searchEngines'] },
    ];
  }

  async pickImportPath(kind: 'file' | 'folder'): Promise<ImportSource | null> {
    await wait(150);
    return kind === 'file'
      ? { id: 'file:bookmarks.html', browser: 'file', name: 'bookmarks.html', path: '~/Documents/bookmarks.html', available: ['bookmarks'] }
      : { id: 'folder:portable', browser: 'folder', name: 'Profile folder', path: 'D:/PortableApps/Browser/Profile', available: ['bookmarks', 'history'] };
  }

  async importData(_sourceId: string, items: ImportItem[], onProgress: (p: ImportProgress) => void): Promise<ImportResult> {
    const totals: Record<ImportItem, number> = { bookmarks: 312, history: 4820, searchEngines: 6, passwords: 41 };
    for (const item of items) {
      for (let done = 0; done <= totals[item]; done += Math.ceil(totals[item] / 12)) {
        onProgress({ item, done: Math.min(done, totals[item]), total: totals[item] });
        await wait(70);
      }
    }
    return {
      importId: `imp-${Date.now()}`,
      bookmarks: items.includes('bookmarks') ? totals.bookmarks : 0,
      folders: items.includes('bookmarks') ? 24 : 0,
      history: items.includes('history') ? totals.history : 0,
      searchEngines: items.includes('searchEngines') ? totals.searchEngines : 0,
      skippedDuplicates: items.includes('bookmarks') ? 9 : 0,
    };
  }

  async undoImport(_importId: string) { await wait(300); }

  async estimateCacheSize() { return 734 * MB; }

  async clearBrowsingData(range: ClearRange, types: ClearType[]): Promise<ClearResult> {
    await wait(900);
    const factor = { hour: 0.05, day: 0.2, week: 0.45, month: 0.8, all: 1 }[range];
    return {
      cacheBytes: types.includes('cache') ? Math.round(734 * MB * factor) : 0,
      sites: types.includes('cookies') ? Math.round(186 * factor) : 0,
      historyItems: types.includes('history') ? Math.round(12_480 * factor) : 0,
    };
  }

  async getSyncState() { return structuredClone(this.sync); }
  async startSyncChain() {
    await wait(400);
    this.sync = { inChain: true, code: randomCode(), devices: [{ id: 'self', name: this.deviceName(), lastSeen: Date.now(), thisDevice: true }], lastSync: Date.now() };
    return this.getSyncState();
  }
  async joinSyncChain(code: string) {
    await wait(600);
    if (code.trim().split(/\s+/).length !== 12) throw new Error('A sync code has 12 words. Check the code on your other device.');
    this.sync = {
      inChain: true,
      code: code.trim(),
      devices: [
        { id: 'self', name: this.deviceName(), lastSeen: Date.now(), thisDevice: true },
        { id: 'laptop', name: 'Laptop', lastSeen: Date.now() - 3_600_000, thisDevice: false },
      ],
      lastSync: Date.now(),
    };
    return this.getSyncState();
  }
  async leaveSyncChain() { await wait(300); this.sync = { inChain: false, devices: [] }; return this.getSyncState(); }
  async removeSyncDevice(id: string) { this.sync.devices = this.sync.devices.filter((d) => d.id !== id); return this.getSyncState(); }

  private deviceName() {
    const ua = navigator.userAgent;
    if (ua.includes('Windows')) return 'Windows PC';
    if (ua.includes('Mac')) return 'Mac';
    return 'Linux PC';
  }

  private vault = new Vault();

  private seedVault() {
    const day = 86_400_000;
    const secret = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 55]).join('');
    return Promise.all([
      this.vault.openOrSeed<VaultRecord>('passwords', () => [
        { id: 'p1', site: 'example.com', username: 'sky.walker', password: secret(), updated: Date.now() - day * 3 },
        { id: 'p2', site: 'example.org', username: 'sky.walker', password: secret(), updated: Date.now() - day * 40 },
        { id: 'p3', site: 'mail.example.net', username: 'me@example.net', password: secret(), updated: Date.now() - day * 200 },
        { id: 'p4', site: 'old-forum.example', username: 'skyfan', password: 'sunshine1', updated: Date.now() - day * 900 },
      ]),
      this.vault.openOrSeed<VaultRecord>('passkeys', () => [{ id: 'k1', site: 'example.com', username: 'sky.walker' }, { id: 'k2', site: 'docs.example', username: 'sky.walker' }]),
      this.vault.openOrSeed<VaultRecord>('cards', () => [{ id: 'c1', name: 'Sky Walker', brand: 'Card', last4: '0000', expires: '08/29' }]),
      this.vault.openOrSeed<VaultRecord>('addresses', () => [{ id: 'a1', name: 'Sky Walker', street: '1 Cloud Lane', city: 'Example City' }]),
    ]);
  }

  async getPasswords(): Promise<SavedPassword[]> {
    const [records] = await this.seedVault();
    const counts = new Map<string, number>();
    for (const r of records) counts.set(String(r.password), (counts.get(String(r.password)) ?? 0) + 1);
    return records.map((r) => ({ id: r.id, site: String(r.site), username: String(r.username), updated: Number(r.updated), reused: (counts.get(String(r.password)) ?? 0) > 1 }));
  }

  async checkPasswordBreaches(): Promise<Record<string, BreachResult>> {
    const records = (await this.seedVault())[0];
    const online = this.prefs['passwords.breachOnline'] === true;
    const results: Record<string, BreachResult> = {};
    for (const r of records) results[r.id] = await checkPassword(String(r.password), online);
    return results;
  }

  async revealPassword(id: string): Promise<string | null> {
    const records = (await this.vault.open<VaultRecord>('passwords')) ?? [];
    const hit = records.find((r) => r.id === id);
    return hit ? String(hit.password) : null;
  }

  async getVaultStatus(): Promise<VaultStatus> {
    await this.seedVault();
    return this.vault.status();
  }

  async confirmDeviceOwner(): Promise<boolean> {
    return true;
  }


  async exportSettings(): Promise<Blob> {
    return new Blob([writeSetup(this.prefs)], { type: 'application/json' });
  }

  async getDownloads() { this.startTicker(); return this.snapshot(); }
  onDownloadsChanged(listener: (d: DownloadItem[]) => void) { this.downloadListeners.add(listener); this.startTicker(); return () => this.downloadListeners.delete(listener); }

  private snapshot() { return this.downloads.map((d) => ({ ...d })); }
  private emit() { const s = this.snapshot(); for (const l of this.downloadListeners) l(s); }

  private startTicker() {
    if (this.ticker) return;
    const base: Record<string, number> = { d1: 6.5 * MB, d2: 38 * MB };
    this.ticker = window.setInterval(() => {
      let active = false;
      for (const d of this.downloads) {
        if (d.state !== 'in_progress') { d.bytesPerSecond = 0; continue; }
        active = true;
        const target = base[d.id] ?? 12 * MB;
        const jitter = 0.75 + Math.random() * 0.5;
        const bytes = Math.round((target * jitter) / 4);
        d.receivedBytes = Math.min(d.totalBytes, d.receivedBytes + bytes);
        d.bytesPerSecond = target * jitter;
        if (d.receivedBytes >= d.totalBytes) { d.state = 'complete'; d.endTime = Date.now(); d.bytesPerSecond = 0; }
      }
      this.emit();
      if (!active && this.ticker) { clearInterval(this.ticker); this.ticker = undefined; }
    }, 250);
  }

  private find(id: string) { return this.downloads.find((d) => d.id === id); }
  async pauseDownload(id: string) { const d = this.find(id); if (d) { d.state = 'paused'; d.bytesPerSecond = 0; } this.emit(); }
  async resumeDownload(id: string) { const d = this.find(id); if (d) d.state = 'in_progress'; this.startTicker(); this.emit(); }
  async cancelDownload(id: string) { const d = this.find(id); if (d) { d.state = 'cancelled'; d.bytesPerSecond = 0; } this.emit(); }
  async removeDownload(id: string) { this.downloads = this.downloads.filter((d) => d.id !== id); this.emit(); }
  async retryDownload(id: string) { const d = this.find(id); if (d) { d.state = 'in_progress'; d.receivedBytes = 0; d.startTime = Date.now(); } this.startTicker(); this.emit(); }
  async openDownload(_id?: string) {}
  async showDownloadInFolder(_id?: string) {}
  async clearDownloads() { this.downloads = this.downloads.filter((d) => d.state === 'in_progress' || d.state === 'paused'); this.emit(); }

  async keepDownload(id: string) { const d = this.find(id); if (d) { d.state = 'in_progress'; d.reason = undefined; } this.startTicker(); this.emit(); }
  async openDownloadWhenDone(id: string, open: boolean) { const d = this.find(id); if (d) d.openWhenDone = open; this.emit(); }
  async openDownloadsFolder() {}

  private extensionStore = new ExtensionStore();
  async getExtensions() { return this.extensionStore.list(); }
  onExtensionsChanged(listener: (items: Extension[]) => void) { return this.extensionStore.subscribe(listener); }
  async updateExtension(id: string, patch: Partial<Extension>) { this.extensionStore.update(id, patch); }
  async removeExtension(id: string) { this.extensionStore.remove(id); }
  async loadUnpackedExtension(files: File[]) { return this.extensionStore.loadUnpacked(files, this.prefs['extensions.pinNew'] !== false); }
  async checkExtensionUpdates() { await wait(900); return 0; }
  private siteShields = new SiteShieldStore();
  async getSiteShield(host: string) { return { settings: this.siteShields.get(host, this.prefs), custom: this.siteShields.isCustom(host) }; }
  async setSiteShield(host: string, patch: Partial<SiteShield>) { return this.siteShields.set(host, patch, this.prefs); }
  async resetSiteShield(host: string) { return this.siteShields.reset(host, this.prefs); }
  async getBlocked(_host: string, count: number) { return sampleBlocked(count); }
  async checkForUpdates() { return checkForUpdate(this.prefs['system.updatesCheck'] !== false); }
}

const KITE_ONLY_THEMES = new Set(['oled', 'high-contrast']);

interface NativeDownload extends DownloadItem { held?: 'insecure' | 'risky' }

const HELD_REASONS = {
  insecure: 'Came over an insecure connection',
  risky: 'This kind of file can harm your computer',
};

const fromNative = ({ held, ...item }: NativeDownload): DownloadItem => (held ? { ...item, reason: HELD_REASONS[held] } : item);

export interface StartState { name: string; isDefault: boolean; canBeDefault: boolean }

interface FoundSource { id: number; name: string; profile: string; items: ImportItem[] }
interface BroughtItems { items: ImportItem[]; bookmarks: number }
interface AddedBookmarks { id?: string; bookmarks: number; folders: number; skipped: number }

function chooseFiles(folder: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file' });
    if (folder) input.webkitdirectory = true;
    else input.accept = '.html,.htm,.json,.jsonlz4,*';
    input.onchange = () => resolve([...(input.files ?? [])]);
    input.oncancel = () => resolve([]);
    input.click();
  });
}

class NativeBridge extends LocalBridge {
  private native: Record<string, NativeEntry> = {};
  private kite: Record<string, PrefValue> = {};
  private engines: SearchEngine[] = [];
  private ready: Promise<void>;
  private profileName = '';
  private carried = new Map<string, CarriedNode[]>();
  private sourceNames = new Map<string, string>();

  constructor() {
    super();
    this.ready = this.refresh();
    addNativeListener('kite-prefs-changed', (snapshot) => {
      this.apply(snapshot as NativeSnapshot);
      this.emitPrefs();
    });
  }

  private async refresh() {
    const [snapshot, engines] = await Promise.all([
      sendWithPromise<NativeSnapshot>('kiteGetPrefs'),
      sendWithPromise<SearchEngine[]>('kiteGetSearchEngines').catch(() => []),
    ]);
    this.engines = engines;
    this.apply(snapshot);
  }

  private apply(snapshot: NativeSnapshot) {
    this.native = snapshot.native ?? {};
    this.kite = snapshot.kite ?? {};
    const prefs: Prefs = { ...DEFAULT_PREFS, ...this.kite };
    for (const [key, mapping] of Object.entries(NATIVE_PREFS)) {
      const entry = this.native[mapping.pref];
      if (!entry) continue;
      if (key === 'appearance.theme' && KITE_ONLY_THEMES.has(String(this.kite[key]))) continue;
      const value = mapping.fromNative(entry.value);
      if (value !== undefined) prefs[key] = value;
    }
    if (this.native[DNS_MODE]) {
      prefs['privacy.secureDns'] = secureDnsChoice(this.native[DNS_MODE].value, this.native[DNS_ADDRESS]?.value, this.kite['privacy.secureDns']);
    }
    const engine = this.engines.find((e) => e.isDefault);
    if (engine) prefs['search.engine'] = engineName(engine);
    if (this.profileName) prefs['profile.name'] = this.profileName;
    this.prefs = prefs;
  }

  private emitPrefs() {
    for (const listener of this.prefListeners) listener({ ...this.prefs });
  }

  isAvailable(key: string): boolean {
    if (key === 'search.engine') return this.engines.length > 0;
    const mapping = NATIVE_PREFS[key];
    return !mapping || this.native[mapping.pref] !== undefined;
  }

  isEditable(key: string): boolean {
    const mapping = NATIVE_PREFS[key];
    return !mapping || this.native[mapping.pref]?.editable !== false;
  }

  searchEngines(): SearchEngine[] {
    return this.engines.filter((e) => e.canMakeDefault || e.isDefault);
  }

  override async getPrefs() {
    await this.ready.catch(() => undefined);
    return { ...this.prefs };
  }

  override async setPref(key: string, value: PrefValue) {
    await this.ready.catch(() => undefined);
    this.prefs = { ...this.prefs, [key]: value };
    this.emitPrefs();
    if (key === 'profile.name') {
      this.profileName = String(value);
      sendMessage('kiteStartName', this.profileName);
      return;
    }
    if (key === 'search.engine') {
      const engine = this.engines.find((e) => engineName(e) === value && e.canMakeDefault);
      if (engine) this.engines = await sendWithPromise<SearchEngine[]>('kiteSetSearchEngine', engine.id);
      return;
    }
    const secureDns = key.startsWith('privacy.secureDns') ? this.prefs : undefined;
    const mapping = key === 'privacy.secureDns' ? undefined : NATIVE_PREFS[key];
    if (mapping) {
      const nativeValue = key === 'appearance.theme' && value === 'oled' ? 2 : mapping.toNative(value);
      if (nativeValue !== undefined && this.native[mapping.pref]?.editable) {
        await sendWithPromise('kiteSetPref', mapping.pref, nativeValue).catch(() => undefined);
      }
      if (key !== 'appearance.theme') return;
    }
    this.kite = { ...this.kite, [key]: value };
    await sendWithPromise('kiteSetKitePrefs', this.kite).catch(() => undefined);
    if (secureDns) await this.applySecureDns(secureDns);
  }

  private async setNative(pref: string, value: boolean | number | string) {
    if (!this.native[pref]?.editable) return false;
    return sendWithPromise('kiteSetPref', pref, value).then(() => true, () => false);
  }

  private async applySecureDns({ 'privacy.secureDns': choice, 'privacy.secureDnsCustom': custom }: Prefs) {
    const address = secureDnsAddress(String(choice), custom);
    await this.setNative(DNS_MODE, 'automatic');
    if (address && await this.setNative(DNS_ADDRESS, address)) await this.setNative(DNS_MODE, 'secure');
  }

  restart() { sendMessage('kiteRestart'); }

  override async resetPrefs(prefix?: string) {
    await this.ready.catch(() => undefined);
    this.kite = Object.fromEntries(Object.entries(this.kite).filter(([key]) => prefix && !key.startsWith(prefix)));
    await sendWithPromise('kiteSetKitePrefs', this.kite).catch(() => undefined);
  }

  async loadProfile(): Promise<StartState> {
    await this.ready.catch(() => undefined);
    const state = await sendWithPromise<StartState>('kiteStartGet');
    this.profileName = state.name;
    this.prefs = { ...this.prefs, 'profile.name': state.name };
    this.emitPrefs();
    return state;
  }

  makeDefaultBrowser() { return sendWithPromise<StartState>('kiteStartDefault'); }

  override async detectImportSources(): Promise<ImportSource[]> {
    const found = await sendWithPromise<FoundSource[]>('kiteImportSources').catch(() => []);
    return found.map(({ id, name, profile, items }) => ({ id: String(id), browser: 'folder', name, profile, available: items }));
  }

  override async pickImportPath(kind: 'file' | 'folder'): Promise<ImportSource | null> {
    const files = await chooseFiles(kind === 'folder');
    const file = kind === 'folder' ? bookmarksIn(files) : files[0];
    if (!file) {
      if (files.length) throw new Error('No bookmarks in this folder');
      return null;
    }
    const id = `${kind}:${file.name}`;
    this.sourceNames.set(id, file.name);
    this.carried.set(id, readAny(file.name, new Uint8Array(await file.arrayBuffer())));
    return { id, browser: kind, name: file.name, available: ['bookmarks'] };
  }

  override async importData(sourceId: string, items: ImportItem[], onProgress: (p: ImportProgress) => void): Promise<ImportResult> {
    onProgress({ item: 'bookmarks', done: 0, total: 1 });
    const nodes = this.carried.get(sourceId);
    if (!nodes) {
      const brought = await sendWithPromise<BroughtItems>('kiteImportRun', Number(sourceId), items);
      return { importId: '', bookmarks: brought.bookmarks, folders: 0, history: 0, searchEngines: 0, skippedDuplicates: 0, others: brought.items.filter((item) => item !== 'bookmarks') };
    }
    const from = this.sourceNames.get(sourceId) ?? sourceId;
    const added = await sendWithPromise<AddedBookmarks>('kiteImportAdd', t('Imported from {0}', from), nodes);
    onProgress({ item: 'bookmarks', done: 1, total: 1 });
    return { importId: added.id ?? '', bookmarks: added.bookmarks, folders: added.folders, history: 0, searchEngines: 0, skippedDuplicates: added.skipped };
  }

  override async undoImport(importId: string) { if (importId) sendMessage('kiteImportUndo', importId); }

  override async getBlockedThisWeek(): Promise<number | null> {
    return sendWithPromise<number>('kiteGetBlockedWeek').catch(() => null);
  }

  private followingDownloads = false;

  private followDownloads() {
    if (this.followingDownloads) return;
    this.followingDownloads = true;
    addNativeListener('kite-downloads-changed', (items) => {
      const list = (items as NativeDownload[]).map(fromNative);
      for (const listener of this.downloadListeners) listener(list);
    });
  }

  private act(action: string, id: string) { sendMessage('kiteDownloadsAct', action, id); }

  override async getDownloads() {
    this.followDownloads();
    return (await sendWithPromise<NativeDownload[]>('kiteDownloadsGet').catch(() => [])).map(fromNative);
  }

  override onDownloadsChanged(listener: (items: DownloadItem[]) => void) {
    this.followDownloads();
    this.downloadListeners.add(listener);
    return () => this.downloadListeners.delete(listener);
  }

  override async pauseDownload(id: string) { this.act('pause', id); }
  override async resumeDownload(id: string) { this.act('resume', id); }
  override async cancelDownload(id: string) { this.act('cancel', id); }
  override async removeDownload(id: string) { this.act('remove', id); }
  override async retryDownload(id: string) { this.act('retry', id); }
  override async openDownload(id?: string) { if (id) this.act('open', id); }
  override async showDownloadInFolder(id?: string) { if (id) this.act('show', id); }
  override async keepDownload(id: string) { this.act('keep', id); }
  override async openDownloadWhenDone(id: string, open: boolean) { this.act(open ? 'open-when-done' : 'keep-closed', id); }
  override async clearDownloads() { sendMessage('kiteDownloadsClear'); }
  override async openDownloadsFolder() { sendMessage('kiteDownloadsFolder'); }
}

let instance: BrowserBridge | undefined;

export function bridge(): BrowserBridge {
  instance ??= insideKite && hasNativeSettings() ? new NativeBridge() : new LocalBridge();
  return instance;
}

export function nativeSettings(): NativeBridge | undefined {
  const current = bridge();
  return current instanceof NativeBridge ? current : undefined;
}
