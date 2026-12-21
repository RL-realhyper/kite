import type { PrefValue } from './prefs';

export type NativeValue = boolean | number | string;

export interface NativeEntry {
  value: NativeValue;
  editable: boolean;
}

export interface NativeSnapshot {
  native: Record<string, NativeEntry>;
  kite: Record<string, PrefValue>;
}

export interface SearchEngine {
  id: string;
  name: string;
  keyword: string;
  isDefault: boolean;
  canMakeDefault: boolean;
}

export interface NativeMapping {
  pref: string;
  choices?: string[];
  toNative(value: PrefValue): NativeValue | undefined;
  fromNative(value: NativeValue): PrefValue | undefined;
}

const flag = (pref: string): NativeMapping => ({
  pref,
  toNative: (value) => Boolean(value),
  fromNative: (value) => (typeof value === 'boolean' ? value : undefined),
});

const table = (pref: string, values: Record<string, NativeValue>): NativeMapping => ({
  pref,
  choices: Object.keys(values),
  toNative: (value) => values[String(value)],
  fromNative: (value) => Object.keys(values).find((key) => values[key] === value),
});

const switchOf = (pref: string, on: number, off: number): NativeMapping => ({
  pref,
  toNative: (value) => (value ? on : off),
  fromNative: (value) => value !== off,
});

const number = (pref: string, min: number, max: number): NativeMapping => ({
  pref,
  toNative: (value) => Math.min(max, Math.max(min, Math.round(Number(value)))),
  fromNative: (value) => (typeof value === 'number' ? value : undefined),
});

const OPAQUE = 0xff000000;

export function accentToNative(hex: string): number | undefined {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  return match ? (OPAQUE | parseInt(match[1], 16)) | 0 : undefined;
}

export function nativeToAccent(value: number): string | undefined {
  if (value === 0) return undefined;
  return `#${((value >>> 0) & 0xffffff).toString(16).padStart(6, '0').toUpperCase()}`;
}

const accent: NativeMapping = {
  pref: 'browser.theme.user_color2',
  toNative: (value) => accentToNative(String(value)),
  fromNative: (value) => (typeof value === 'number' ? nativeToAccent(value) : undefined),
};

export const NATIVE_PREFS: Record<string, NativeMapping> = {
  'startup.mode': table('session.restore_on_startup', { restore: 1, pages: 4, ntp: 5 }),
  'appearance.theme': table('browser.theme.color_scheme2', { auto: 0, day: 1, twilight: 2 }),
  'appearance.accent': accent,
  'profile.color': accent,
  'appearance.showHomeButton': flag('browser.show_home_button'),
  'appearance.showBookmarksBar': table('bookmark_bar.show_on_all_tabs', { always: true, ntp: false }),
  'appearance.fontSize': number('webkit.webprefs.default_font_size', 9, 72),
  'tabs.layout': table('vertical_tabs.enabled', { horizontal: false, vertical: true }),
  'tabs.openOnHover': flag('vertical_tabs.expand_on_hover'),
  'tabs.autohide': flag('kite.hide_tab_sidebar'),
  'tabs.groups.autoGroup': flag('kite.group_tabs'),
  'system.updatesCheck': flag('kite.updates.tell'),
  'system.updatesAuto': flag('kite.updates.install'),
  'shield.httpsMode': table('https_only_mode_enabled', { only: true, upgrade: false }),
  'shield.cookies': table('profile.cookie_controls_mode', { 'block-third-party': 1, allow: 0 }),
  'shield.fingerprinting': table('kite.fingerprinting_protection', { randomize: true, off: false }),
  'shield.stripTrackingParams': flag('kite.clean_links'),
  'privacy.doNotTrack': flag('enable_do_not_track'),
  'privacy.preload': switchOf('net.network_prediction_options', 0, 2),
  'privacy.webrtcPolicy': table('webrtc.ip_handling_policy', {
    disable_non_proxied_udp: 'disable_non_proxied_udp',
    default_public_interface_only: 'default_public_interface_only',
    default_public_and_private_interfaces: 'default_public_and_private_interfaces',
    default: 'default',
  }),
  'passwords.offerToSave': flag('credentials_enable_service'),
  'passwords.autoSignIn': flag('credentials_enable_autosignin'),
  'autofill.addresses': flag('autofill.profile_enabled'),
  'autofill.cards': flag('autofill.credit_card_enabled'),
  'search.suggestions': flag('search.suggest_enabled'),
  'languages.translate': flag('translate.enabled'),
  'languages.translateAuto': flag('kite.translate_automatically'),
  'languages.spellcheck': flag('browser.enable_spellchecking'),
  'downloads.askWhere': flag('download.prompt_for_download'),
  'a11y.focusHighlight': flag('settings.a11y.focus_highlight'),
  'a11y.caretBrowsing': flag('settings.a11y.caretbrowsing.enabled'),
  'performance.memorySaver': switchOf('performance_tuning.high_efficiency_mode.state', 2, 0),
};

export const KITE_PAGE_PREFS = new Set([
  'ntp.greeting', 'ntp.name', 'ntp.clock', 'ntp.shortcuts', 'ntp.kite', 'ntp.searchPosition',
  'a11y.reduceTransparency', 'a11y.forceHighContrast', 'a11y.readableFont', 'a11y.underlineLinks',
  'system.whatsNew', 'profile.name',
]);

export const KITE_WIDGETS = new Set(['kite-import-card', 'kite-profile-color', 'kite-theme-picker', 'kite-accent-picker', 'kite-sky-picker', 'kite-about-card']);

const ENGINE_KEYWORDS: Record<string, string> = {
  'duckduckgo.com': 'duckduckgo',
  'search.brave.com': 'brave',
  'startpage.com': 'startpage',
  'mojeek.com': 'mojeek',
};

export function engineName(engine: SearchEngine): string {
  return ENGINE_KEYWORDS[engine.keyword] ?? engine.keyword;
}

interface Pending {
  resolve(value: unknown): void;
  reject(reason: unknown): void;
}

interface ChromeSend {
  send(message: string, args: unknown[]): void;
}

interface WebUIGlobals {
  webUIResponse?: (id: string, ok: boolean, value: unknown) => void;
  webUIListenerCallback?: (name: string, ...args: unknown[]) => void;
}

const pending = new Map<string, Pending>();
const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
let nextId = 0;

function chromeSend(): ChromeSend | undefined {
  const chrome = (globalThis as { chrome?: Partial<ChromeSend> }).chrome;
  return typeof chrome?.send === 'function' ? (chrome as ChromeSend) : undefined;
}

export const hasNativeSettings = (): boolean => chromeSend() !== undefined;

function installReceivers() {
  const scope = globalThis as { cr?: WebUIGlobals };
  scope.cr ??= {};
  scope.cr.webUIResponse ??= (id, ok, value) => {
    const request = pending.get(id);
    if (!request) return;
    pending.delete(id);
    if (ok) request.resolve(value);
    else request.reject(value);
  };
  scope.cr.webUIListenerCallback ??= (name, ...args) => {
    for (const listener of listeners.get(name) ?? []) listener(...args);
  };
}

export function sendWithPromise<T>(message: string, ...args: unknown[]): Promise<T> {
  const chrome = chromeSend();
  if (!chrome) return Promise.reject(new Error('Kite settings are not available on this page'));
  installReceivers();
  const id = `kite-${++nextId}`;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: (value) => resolve(value as T), reject });
    chrome.send(message, [id, ...args]);
  });
}

export function sendMessage(message: string, ...args: unknown[]): void {
  chromeSend()?.send(message, args);
}

export function addNativeListener(name: string, listener: (...args: unknown[]) => void): () => void {
  installReceivers();
  const set = listeners.get(name) ?? new Set();
  set.add(listener);
  listeners.set(name, set);
  return () => set.delete(listener);
}
