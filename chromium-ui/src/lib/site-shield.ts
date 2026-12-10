import type { Prefs } from './prefs';

export type TrackerLevel = 'strict' | 'standard' | 'off';
export type FingerprintMode = 'randomize' | 'strict' | 'off';
export type CookieMode = 'block-third-party' | 'block-all' | 'allow';
export type HttpsMode = 'upgrade' | 'only' | 'off';

export interface SiteShield {
  on: boolean;
  trackers: TrackerLevel;
  scripts: boolean;
  fingerprinting: FingerprintMode;
  cookies: CookieMode;
  https: HttpsMode;
  forget: boolean;
}

export interface BlockedItem {
  host: string;
  kind: 'Tracker' | 'Ad' | 'Fingerprinting' | 'Cross-site cookie';
}

export const SITE_SHIELD_KEY = 'kite.shield.sites.v1';

export function shieldDefaults(prefs: Prefs): SiteShield {
  const level = prefs['shield.level'] === 'strict' ? 'strict' : 'standard';
  return {
    on: true,
    trackers: prefs['shield.trackersAds'] === false ? 'off' : level,
    scripts: false,
    fingerprinting: (prefs['shield.fingerprinting'] as FingerprintMode) ?? 'randomize',
    cookies: (prefs['shield.cookies'] as CookieMode) ?? 'block-third-party',
    https: (prefs['shield.httpsMode'] as HttpsMode) ?? 'upgrade',
    forget: false,
  };
}

export class SiteShieldStore {
  private sites: Record<string, Partial<SiteShield>>;

  constructor(private storage: Storage | null = typeof localStorage === 'undefined' ? null : localStorage) {
    try { this.sites = JSON.parse(this.storage?.getItem(SITE_SHIELD_KEY) ?? '{}'); } catch { this.sites = {}; }
  }

  get(host: string, prefs: Prefs): SiteShield {
    return { ...shieldDefaults(prefs), ...(this.sites[host] ?? {}) };
  }

  isCustom(host: string): boolean {
    return Object.keys(this.sites[host] ?? {}).length > 0;
  }

  set(host: string, patch: Partial<SiteShield>, prefs: Prefs): SiteShield {
    const defaults = shieldDefaults(prefs);
    const next: Partial<SiteShield> = { ...(this.sites[host] ?? {}), ...patch };
    for (const key of Object.keys(next) as (keyof SiteShield)[]) if (next[key] === defaults[key]) delete next[key];
    if (Object.keys(next).length) this.sites[host] = next;
    else delete this.sites[host];
    this.save();
    return this.get(host, prefs);
  }

  reset(host: string, prefs: Prefs): SiteShield {
    delete this.sites[host];
    this.save();
    return this.get(host, prefs);
  }

  private save() {
    try { this.storage?.setItem(SITE_SHIELD_KEY, JSON.stringify(this.sites)); } catch { return; }
  }
}

const SAMPLE: BlockedItem[] = [
  { host: 'pixel.adnet.example', kind: 'Ad' },
  { host: 'metrics.tracker.example', kind: 'Tracker' },
  { host: 'tags.analytics.example', kind: 'Tracker' },
  { host: 'cdn.adserver.example', kind: 'Ad' },
  { host: 'fp.collector.example', kind: 'Fingerprinting' },
  { host: 'sync.cookiematch.example', kind: 'Cross-site cookie' },
  { host: 'beacon.stats.example', kind: 'Tracker' },
  { host: 'static.ads.example', kind: 'Ad' },
];

export function sampleBlocked(count: number): BlockedItem[] {
  return Array.from({ length: Math.min(count, 40) }, (_, i) => SAMPLE[i % SAMPLE.length]);
}
