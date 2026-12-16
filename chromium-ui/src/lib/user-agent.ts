export const USER_AGENTS_KEY = 'kite.userAgents.v1';
const CHROME = '159.0.0.0';
const MAX_LENGTH = 400;

export interface UserAgentPreset { id: string; label: string; value: string }

export const USER_AGENT_PRESETS: UserAgentPreset[] = [
  { id: 'default', label: 'Kite (recommended)', value: '' },
  { id: 'chrome-windows', label: 'Chrome on Windows', value: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME} Safari/537.36` },
  { id: 'firefox-windows', label: 'Firefox on Windows', value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0' },
  { id: 'safari-mac', label: 'Safari on Mac', value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15' },
  { id: 'safari-iphone', label: 'Safari on iPhone', value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1' },
  { id: 'chrome-android', label: 'Chrome on Android', value: `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME} Mobile Safari/537.36` },
];

export interface UserAgentChoice { preset: string; value: string }

export function cleanUserAgent(value: string): string {
  return value.replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_LENGTH);
}

export class UserAgentStore {
  private rules: Record<string, UserAgentChoice>;
  private storage: Pick<Storage, 'getItem' | 'setItem'>;

  constructor(storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage) {
    this.storage = storage;
    let saved: Record<string, UserAgentChoice> = {};
    try { saved = JSON.parse(storage.getItem(USER_AGENTS_KEY) ?? '{}') as Record<string, UserAgentChoice>; } catch { saved = {}; }
    this.rules = saved;
  }

  get(host: string): UserAgentChoice { return this.rules[host] ?? { preset: 'default', value: '' }; }
  list() { return Object.entries(this.rules).map(([host, choice]) => ({ host, ...choice })).sort((a, b) => a.host.localeCompare(b.host)); }

  set(host: string, preset: string, custom = '') {
    if (!host) return;
    const value = preset === 'custom' ? cleanUserAgent(custom) : USER_AGENT_PRESETS.find((item) => item.id === preset)?.value ?? '';
    if (preset === 'default' || (preset !== 'custom' && !value)) delete this.rules[host];
    else this.rules[host] = { preset, value };
    this.storage.setItem(USER_AGENTS_KEY, JSON.stringify(this.rules));
  }

  label(host: string): string {
    const { preset } = this.get(host);
    return preset === 'custom' ? 'Custom' : USER_AGENT_PRESETS.find((item) => item.id === preset)?.label ?? 'Kite (recommended)';
  }
}
