export type VaultKind = 'passwords' | 'passkeys' | 'cards' | 'addresses' | 'notes';
const KINDS: VaultKind[] = ['passwords', 'passkeys', 'cards', 'addresses', 'notes'];
export type VaultPlatform = 'windows' | 'mac' | 'linux' | 'other';
export type VaultKeyHolder = 'tpm' | 'secure-enclave' | 'keyring' | 'engine';

export interface VaultStatus {
  platform: VaultPlatform;
  keyHolder: VaultKeyHolder;
  plannedHolder: VaultKeyHolder;
  cipher: 'AES-256-GCM';
  counts: Record<VaultKind, number>;
  deviceAuthName: string;
}

export interface VaultRecord {
  id: string;
  [field: string]: unknown;
}

interface Sealed {
  id: string;
  iv: string;
  data: string;
}

const DB_NAME = 'kite-vault';
const STORE = 'keys';
const KEY_ID = 'device-key-v1';
const RECORDS_PREFIX = 'kite.vault.v1.';
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (const b of view) s += String.fromCharCode(b);
  return btoa(s);
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const raw = atob(text);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idb<T>(db: IDBDatabase, mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const req = run(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function detectPlatform(): VaultPlatform {
  const ua = navigator.userAgent;
  if (/Windows/i.test(ua)) return 'windows';
  if (/Mac OS X|Macintosh/i.test(ua)) return 'mac';
  if (/Linux|X11/i.test(ua)) return 'linux';
  return 'other';
}

export const PLANNED_HOLDER: Record<VaultPlatform, VaultKeyHolder> = { windows: 'tpm', mac: 'secure-enclave', linux: 'tpm', other: 'keyring' };
export const DEVICE_AUTH: Record<VaultPlatform, string> = { windows: 'Windows Hello', mac: 'Touch ID', linux: 'your system password', other: 'your system password' };

export class Vault {
  private keyPromise?: Promise<CryptoKey>;

  private key(): Promise<CryptoKey> {
    this.keyPromise ??= (async () => {
      const db = await openDb();
      const existing = await idb<CryptoKey | undefined>(db, 'readonly', (s) => s.get(KEY_ID) as IDBRequest<CryptoKey | undefined>);
      if (existing) return existing;
      const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      await idb(db, 'readwrite', (s) => s.put(key, KEY_ID));
      return key;
    })();
    return this.keyPromise;
  }

  private aad(kind: VaultKind, id: string) { return encoder.encode(`kite-vault:${kind}:${id}`); }

  async seal(kind: VaultKind, records: VaultRecord[]): Promise<void> {
    const key = await this.key();
    const sealed: Sealed[] = [];
    for (const record of records) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: this.aad(kind, record.id) }, key, encoder.encode(JSON.stringify(record)));
      sealed.push({ id: record.id, iv: toBase64(iv), data: toBase64(data) });
    }
    localStorage.setItem(RECORDS_PREFIX + kind, JSON.stringify(sealed));
  }

  async open<T extends VaultRecord>(kind: VaultKind): Promise<T[] | null> {
    const raw = localStorage.getItem(RECORDS_PREFIX + kind);
    if (raw === null) return null;
    const key = await this.key();
    const out: T[] = [];
    for (const item of JSON.parse(raw) as Sealed[]) {
      try {
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(item.iv), additionalData: this.aad(kind, item.id) }, key, fromBase64(item.data));
        out.push(JSON.parse(decoder.decode(plain)) as T);
      } catch {
        continue;
      }
    }
    return out;
  }

  async openOrSeed<T extends VaultRecord>(kind: VaultKind, seed: () => T[]): Promise<T[]> {
    const existing = await this.open<T>(kind);
    if (existing) return existing;
    const records = seed();
    await this.seal(kind, records);
    return records;
  }

  count(kind: VaultKind): number {
    try { return (JSON.parse(localStorage.getItem(RECORDS_PREFIX + kind) ?? '[]') as unknown[]).length; } catch { return 0; }
  }

  status(): VaultStatus {
    const platform = detectPlatform();
    return {
      platform,
      keyHolder: 'engine',
      plannedHolder: PLANNED_HOLDER[platform],
      cipher: 'AES-256-GCM',
      counts: { passwords: this.count('passwords'), passkeys: this.count('passkeys'), cards: this.count('cards'), addresses: this.count('addresses'), notes: this.count('notes') },
      deviceAuthName: DEVICE_AUTH[platform],
    };
  }

  async wipe(): Promise<void> {
    for (const kind of KINDS) localStorage.removeItem(RECORDS_PREFIX + kind);
    const db = await openDb();
    await idb(db, 'readwrite', (s) => s.delete(KEY_ID));
    this.keyPromise = undefined;
  }
}
