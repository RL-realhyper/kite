export type BreachResult = 'breached' | 'clear' | 'unknown';

const MAGIC = 0x3146424b;

async function sha1(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text)));
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();

export class BreachFilter {
  private constructor(private data: Uint8Array, private bits: number, private hashes: number) {}

  static fromBuffer(buffer: ArrayBuffer): BreachFilter | null {
    const view = new DataView(buffer);
    if (buffer.byteLength < 16 || view.getUint32(0, true) !== MAGIC) return null;
    return new BreachFilter(new Uint8Array(buffer, 16), view.getUint32(4, true), view.getUint32(8, true));
  }

  hasDigest(digest: Uint8Array): boolean {
    const view = new DataView(digest.buffer, digest.byteOffset);
    const h1 = BigInt(view.getUint32(0));
    const h2 = BigInt((view.getUint32(4) | 1) >>> 0);
    const bits = BigInt(this.bits);
    for (let i = 0; i < this.hashes; i++) {
      const index = Number((h1 + BigInt(i) * h2) % bits);
      if (!(this.data[index >> 3] & (1 << (index & 7)))) return false;
    }
    return true;
  }
}

let filter: Promise<BreachFilter | null> | null = null;

function loadFilter(): Promise<BreachFilter | null> {
  filter ??= fetch(new URL('breached-passwords.bloom', document.baseURI))
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .then((b) => (b ? BreachFilter.fromBuffer(b) : null))
    .catch(() => null);
  return filter;
}

async function onlineCheck(digest: Uint8Array, fetchImpl: typeof fetch): Promise<BreachResult> {
  const full = hex(digest);
  const prefix = full.slice(0, 5);
  const suffix = full.slice(5);
  try {
    const response = await fetchImpl(`https://api.pwnedpasswords.com/range/${prefix}`, { headers: { 'Add-Padding': 'true' }, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
    if (!response.ok) return 'unknown';
    const body = await response.text();
    for (const line of body.split('\n')) {
      const [hash, count] = line.trim().split(':');
      if (hash === suffix && Number(count) > 0) return 'breached';
    }
    return 'clear';
  } catch {
    return 'unknown';
  }
}

export async function checkPassword(password: string, online: boolean, fetchImpl: typeof fetch = fetch): Promise<BreachResult> {
  const digest = await sha1(password);
  const local = await loadFilter();
  if (local?.hasDigest(digest)) return 'breached';
  if (online) return onlineCheck(digest, fetchImpl);
  return local ? 'clear' : 'unknown';
}
