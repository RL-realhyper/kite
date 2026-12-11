import { LitElement, css, html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { keyed } from 'lit/directives/keyed.js';
import { bridge } from '../lib/bridge';
import type { Prefs } from '../lib/prefs';
import { applyAppearance } from '../lib/theme';
import { focusRing } from '../components/controls';
import { BrowserModel, hostOf, titleFor, type Tab } from './model';
import { extensionTile, tileStyles, type SidebarMode } from './panels';
import './screenshot';
import type { Extension } from '../lib/extensions';
import { CHANNEL_NAMES, currentChannel } from '../lib/channel';
import { installedVersion, type UpdateInfo } from '../lib/updates';
import { compareVersions } from '../lib/version-compare';
import { CONTAINERS_KEY, CONTAINER_COLORS, ContainerStore, type Container } from '../lib/containers';

const ZOOM_STEPS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const SOON: Record<string, string> = {
  find: 'Find in page', print: 'Print preview', save: 'Save page', install: 'Install as app', reader: 'Reader view',
  split: 'Split view', 'name-window': 'Name window', 'task-manager': 'Task manager', devtools: 'Developer tools', 'bookmark-all': 'Bookmarked all tabs', 'bookmarks-bar': 'Bookmarks bar',
};


const PAGES: Record<string, string> = { 'kite://whats-new': 'whats-new.html', 'kite://newtab': 'newtab.html', 'kite://settings': 'settings.html', 'kite://downloads': 'downloads.html', 'kite://extensions': 'extensions.html' };
const TOOL_ICONS: Record<string, [string, string]> = {
  home: ['home', 'Home'], vpn: ['vpn', 'VPN'], downloads: ['downloads', 'Downloads'], screenshot: ['camera', 'Screenshot'], reader: ['reader', 'Reader view'],
  split: ['split-view', 'Split view'], sidebar: ['sidebar', 'Sidebar'], extensions: ['extensions', 'Extensions'], menu: ['more', 'Menu'],
};
type Panel = 'shield' | 'vpn' | 'menu' | 'downloads' | 'extensions' | `ext:${string}` | null;


const ARTICLES: Record<string, string[]> = {
  default: [
    'Warm air rises, cools, and can no longer hold all of its water vapour. The excess condenses on tiny particles of dust and salt, and a cloud is born.',
    'How high that happens, and how fast the air is rising, decides whether you get a thin veil of cirrus or a towering cumulonimbus.',
    'On a calm afternoon you can watch it happen: a small white puff over a sunlit field, growing as long as the warm air keeps feeding it.',
  ],
};

export class KiteBrowser extends LitElement {
  static properties = { prefs: { state: true }, tick: { state: true }, panel: { state: true }, editing: { state: true }, vpn: { state: true }, crashNotice: { state: true }, newVersion: { state: true }, shooting: { state: true }, wipe: { state: true }, toast: { state: true }, zoomTick: { state: true }, exts: { state: true } };
  zoomTick = 0;
  exts: Extension[] = [];
  private bookmarked = new Set<string>();
  private zooms = new Map<string, number>();
  private isPrivate = new URLSearchParams(location.search).has('private');
  toast = '';
  prefs: Prefs = {};
  tick = 0;
  panel: Panel = null;
  editing = false;
  vpn: 'off' | 'connecting' | 'on' = 'off';
  crashNotice = false;
  newVersion: UpdateInfo | null = null;
  shooting = false;
  private containerStore = new ContainerStore();
  private onStorage = (e: StorageEvent) => { if (e.key === CONTAINERS_KEY) { this.containerStore.reload(); this.requestUpdate(); } };
  private updateTimer?: number;
  wipe = false;
  private model = new BrowserModel();
  private outgoing: { key: string; tab: Tab } | null = null;
  private outgoingTimer?: number;
  private lastPage: { key: string; tab: Tab } | null = null;
  private entrance = new Map<string, 'switched' | 'navigated' | ''>();
  private loads = new Map<string, number>();

  static styles = [focusRing, tileStyles, css`
    :host { position: fixed; inset: 0; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto 1fr; color: var(--kite-theme-text-primary); font-family: var(--kite-font-family-ui); background: var(--kite-theme-bg-canvas); }
    :host([vertical]) { grid-template-columns: 260px minmax(0, 1fr); grid-template-rows: auto 1fr; }
    .chrome { min-width: 0; position: relative; z-index: 20; border-bottom: 1px solid var(--kite-theme-border-subtle); }
    .chrome::before { content: ''; position: absolute; inset: 0; z-index: -1; pointer-events: none; background: var(--kite-glass-bg); -webkit-backdrop-filter: var(--kite-glass-filter); backdrop-filter: var(--kite-glass-filter); }
    :host([vertical]) .chrome { grid-column: 2; }
    .side { grid-row: 1 / span 2; display: flex; flex-direction: column; background: var(--kite-theme-bg-surface-sunken); border-right: 1px solid var(--kite-theme-border-subtle); min-height: 0; }
    .tabrow { display: flex; align-items: center; gap: 4px; padding: 8px 12px 4px; min-width: 0; }
    .bar { display: flex; align-items: center; gap: 4px; padding: 4px 12px 8px; }
    .tb { display: grid; place-items: center; width: 36px; height: 36px; flex: none; padding: 0; border: none; border-radius: 12px; background: none; color: var(--kite-theme-text-secondary); cursor: pointer;
      transition: background var(--kite-motion-duration-fast), color var(--kite-motion-duration-fast); position: relative; }
    .tb:hover { background: var(--kite-theme-bg-surface); color: var(--kite-theme-text-primary); }
    .tb[aria-pressed='true'] { background: var(--kite-theme-accent-lavender); color: var(--kite-theme-accent-default); }
    .tb:disabled { opacity: 0.35; pointer-events: none; }
    .tb .dot { position: absolute; right: 7px; top: 7px; width: 7px; height: 7px; border-radius: 50%; background: #2DA37A; box-shadow: 0 0 0 2px var(--kite-theme-bg-surface-strong); }
    .tb .ring { position: absolute; inset: 4px; border-radius: 50%; background: conic-gradient(var(--kite-theme-accent-default) var(--p), transparent 0); mask: radial-gradient(circle, transparent 12px, #000 12.5px); opacity: 0.9; }
    .omni { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 4px 0 16px; border-radius: 999px; margin: 0 4px;
      background: var(--kite-theme-bg-surface-sunken); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); transition: box-shadow var(--kite-motion-duration-base), background var(--kite-motion-duration-base); }
    .omni.focused { background: var(--kite-theme-bg-surface-strong); box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--kite-theme-focus-ring) 65%, transparent); }
    .omni > kite-icon { color: var(--kite-theme-text-secondary); flex: none; }
    .url { flex: 1; min-width: 0; display: flex; overflow: hidden; white-space: nowrap; font: 400 14px/1 var(--kite-font-family-ui); cursor: text; }
    .url > span { text-box: trim-both cap alphabetic; }
    .url .host { color: var(--kite-theme-text-primary); }
    .url .path, .url .ph { color: var(--kite-theme-text-secondary); }
    .omni input { flex: 1; min-width: 0; border: none; outline: none; background: none; color: var(--kite-theme-text-primary); font: 400 14px/1 var(--kite-font-family-ui); }
    .omni input:focus-visible { outline: none; }
    .ctr { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px 0 8px; margin-left: -6px; border-radius: 999px; flex: none; font: 600 12.5px/1 var(--kite-font-family-ui); color: color-mix(in srgb, var(--c) 55%, var(--kite-theme-text-primary)); background: color-mix(in srgb, var(--c) 16%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c) 45%, transparent); }
    .ctr span { text-box: trim-both cap alphabetic; }
    .shield { display: inline-flex; align-items: center; gap: 5px; height: 28px; padding: 0 12px 0 9px; border: none; border-radius: 999px; cursor: pointer; font: 500 13px/1 var(--kite-font-family-ui);
      background: color-mix(in srgb, var(--kite-theme-accent-lavender) 70%, transparent); color: var(--kite-theme-text-primary); font-variant-numeric: tabular-nums; }
    .shield kite-icon { color: var(--kite-theme-accent-default); }
    .shield .n, .update-chip .label { text-box: trim-both cap alphabetic; }
    .star { display: grid; place-items: center; width: 36px; height: 36px; border: none; border-radius: 50%; background: none; color: var(--kite-theme-text-secondary); cursor: pointer; }
    .star[aria-pressed='true'] { color: var(--kite-theme-accent-default); }
    .update-chip { all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 13px 0 10px; margin: 0 2px; border-radius: 999px; font: 600 13px/1 var(--kite-font-family-ui); color: #fff; background: var(--kite-ui-accent-strong, var(--kite-ui-accent)); box-shadow: 0 6px 16px -8px var(--kite-ui-accent); }
    .update-chip:hover { filter: brightness(1.08); }
    .update-chip:focus-visible { outline: 2px solid var(--kite-ui-accent); outline-offset: 2px; }
    .notice { display: flex; align-items: center; gap: 12px; margin: 0 12px 8px; padding: 10px 14px; border-radius: 16px; font-size: 14px;
      background: color-mix(in srgb, var(--kite-theme-accent-halo) 45%, var(--kite-theme-bg-surface-strong)); animation: drop var(--kite-motion-duration-slow) cubic-bezier(0.34, 1.2, 0.64, 1); }
    @keyframes drop { from { opacity: 0; transform: translateY(-8px); } }
    .notice span { flex: 1; }
    .content { position: relative; min-height: 0; overflow: hidden; background: var(--kite-theme-bg-canvas); }
    .tile { position: absolute; inset: 0; }
    .content.switching .tile.l { -webkit-box-reflect: left -3px linear-gradient(rgb(0 0 0 / 0.72), rgb(0 0 0 / 0.72)); }
    .content.switching .tile.r { -webkit-box-reflect: right -3px linear-gradient(rgb(0 0 0 / 0.72), rgb(0 0 0 / 0.72)); }
    .content.switching .tile.u { -webkit-box-reflect: above -3px linear-gradient(rgb(0 0 0 / 0.72), rgb(0 0 0 / 0.72)); }
    .content.switching .tile.d { -webkit-box-reflect: below -3px linear-gradient(rgb(0 0 0 / 0.72), rgb(0 0 0 / 0.72)); }
    :host-context([data-motion='off']) .veil, :host-context([data-motion='reduced']) .veil { display: none; }
    :host-context([data-motion='off']) .content.switching .tile, :host-context([data-motion='reduced']) .content.switching .tile { -webkit-box-reflect: none; }
    :host([vertical]) .content { grid-column: 2; }
    .page { position: absolute; inset: 0; z-index: 1; transform-origin: 50% 45%; }
    .page.navigated { animation: swap var(--kite-motion-duration-base) var(--kite-motion-easing-standard); }
    .page.switched { animation: arrive 340ms var(--kite-motion-easing-emphasized) 70ms both; }
    .page.leaving { z-index: 0; pointer-events: none; animation: recede 300ms var(--kite-motion-easing-standard) forwards; }
    @keyframes swap { from { opacity: 0; transform: translateX(8px); } }
    @keyframes recede { to { opacity: 0; transform: scale(0.88); } }
    @keyframes arrive { from { opacity: 0; transform: scale(0.88); } }
    .content.switching .page::after { content: ''; position: absolute; inset: 0; z-index: 1; pointer-events: none; border-radius: 4px;
      box-shadow: 0 0 0 1px var(--kite-theme-border-luminous), 0 28px 70px -18px rgb(7 11 28 / 0.55), 0 0 0 100vmax rgb(7 11 28 / 0.08); }
    .veil { position: absolute; inset: 0; z-index: 2; pointer-events: none; animation: veil 420ms var(--kite-motion-easing-standard) both; }
    @keyframes veil { 0% { -webkit-backdrop-filter: blur(0); backdrop-filter: blur(0); } 45% { -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); } 100% { -webkit-backdrop-filter: blur(0); backdrop-filter: blur(0); } }
    :host-context([data-motion='off']) .page, :host-context([data-motion='reduced']) .page { animation: none !important; }
    :host-context([data-motion='off']) .page.leaving, :host-context([data-motion='reduced']) .page.leaving { display: none; }
    iframe { width: 100%; height: 100%; border: none; display: block; }
    .article { height: 100%; overflow-y: auto; background: var(--kite-theme-bg-canvas); }
    .article .col { max-width: 720px; margin: 0 auto; padding: 48px 24px 96px; display: flex; flex-direction: column; gap: 18px; }
    .article .kicker { font: 600 13px/1 var(--kite-font-family-ui); color: var(--kite-theme-accent-default); }
    .article h1 { margin: 0; font: 400 48px/1.1 var(--kite-font-family-display); }
    .article .meta { font-size: 14px; color: var(--kite-theme-text-secondary); }
    .article .hero { height: 260px; border-radius: 20px; background: linear-gradient(180deg, #9FCBFF, #D6E9FF 45%, #FFE3EC 80%, #FFE8C2); }
    .article p { margin: 0; font-size: 18px; line-height: 1.65; }
    .article .related { display: flex; flex-wrap: wrap; gap: 10px; }
    .article .related a { padding: 8px 14px; border-radius: 999px; background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-link); text-decoration: none; font-size: 14px; }
    .article .hint { font-size: 13px; color: var(--kite-theme-text-secondary); }
    .article .preview { margin: 0 0 22px; padding: 10px 14px; border-radius: var(--kite-radius-md); font-size: 13.5px; color: var(--kite-theme-text-secondary); background: var(--kite-theme-bg-surface-sunken); }
    .comet { position: absolute; top: 0; left: 0; height: 3px; z-index: 5; border-radius: 0 3px 3px 0; pointer-events: none;
      background: linear-gradient(90deg, transparent, var(--kite-theme-accent-default) 60%, #F3A6C8); box-shadow: 0 0 12px var(--kite-theme-accent-default); transition: width 200ms linear, opacity 400ms; }
    .comet::after { content: ''; position: absolute; right: -3px; top: -3px; width: 9px; height: 9px; border-radius: 50%; background: #fff; box-shadow: 0 0 10px #fff, 0 0 18px var(--kite-theme-accent-default); }
    .wipe { position: absolute; inset: 0; z-index: 4; pointer-events: none; background: linear-gradient(100deg, transparent 30%, rgb(255 255 255 / 0.35) 50%, transparent 70%); background-size: 250% 100%; animation: wipe 700ms ease-out forwards; }
    @keyframes wipe { from { background-position: 120% 0; } to { background-position: -40% 0; opacity: 0; } }
    .toast { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); z-index: 90; padding: 10px 18px; border-radius: 999px; font: 500 13px/1.3 var(--kite-font-family-ui);
      background: var(--kite-glass-bg); -webkit-backdrop-filter: var(--kite-glass-filter); backdrop-filter: var(--kite-glass-filter); box-shadow: inset 0 0 0 1px var(--kite-theme-border-luminous), 0 12px 32px -12px var(--kite-theme-shadow-color); animation: drop var(--kite-motion-duration-base) cubic-bezier(0.34, 1.2, 0.64, 1); }
    .page[style*='--zoom'] { zoom: var(--zoom); }
    :host([vertical][autohide]) { grid-template-columns: minmax(0, 1fr); }
    :host([autohide]) .chrome, :host([autohide]) .content { grid-column: 1; }
    :host([autohide]) .side { position: fixed; z-index: 60; top: 0; bottom: 0; left: 0; width: 260px; transform: translateX(calc(-100% + 6px)); opacity: 0;
      box-shadow: 0 0 48px -12px rgb(7 11 28 / 0.4); transition: transform var(--kite-motion-duration-base) var(--kite-motion-easing-standard), opacity var(--kite-motion-duration-base); }
    :host([autohide]) .hot { position: fixed; z-index: 59; top: 0; bottom: 0; left: 0; width: 8px; }
    :host([autohide]) .hot:hover + .side, :host([autohide]) .side:hover, :host([autohide]) .side:focus-within { transform: none; opacity: 1; }
    .pv { display: inline-flex; align-items: center; gap: 6px; flex: none; margin-left: auto; padding: 6px 12px; border-radius: 999px; font: 500 13px/1 var(--kite-font-family-ui);
      background: color-mix(in srgb, var(--kite-theme-accent-lavender) 60%, transparent); }
    .panel-anchor { position: absolute; right: 12px; top: calc(100% + 8px); z-index: 30; }
    kite-shield-panel, kite-vpn-panel, kite-main-menu, kite-downloads-bubble, kite-extensions-panel, kite-extension-popup { position: relative; }
  `];

  async connectedCallback() {
    super.connectedCallback();
    this.prefs = await bridge().getPrefs();
    this.applyPrefs(this.prefs);
    this.toggleAttribute('private', this.isPrivate);
    if (this.isPrivate) this.model.loadPrivate();
    else this.model.load(this.prefs['startup.mode'] === 'restore', Boolean(this.prefs['startup.restoreAfterCrash']));
    const moved = new URLSearchParams(location.search).get('open');
    if (moved && /^(kite|https?):\/\//.test(moved)) this.model.open(moved);
    this.crashNotice = this.model.crashed && Boolean(this.prefs['startup.restoreAfterCrash']);
    this.exts = await bridge().getExtensions();
    bridge().onExtensionsChanged((items) => (this.exts = items));
    this.syncSleep();
    this.model.subscribe(() => this.tick++);
    bridge().onPrefsChanged((p) => { this.prefs = p; this.applyPrefs(p); this.syncSleep(); });
    if (!this.isPrivate) {
      this.showWhatsNewAfterUpdate();
      window.setTimeout(() => this.checkUpdates(), 5000);
      this.updateTimer = window.setInterval(() => this.checkUpdates(), 24 * 3600_000);
    }
    addEventListener('keydown', this.onKey);
    addEventListener('storage', this.onStorage);
    addEventListener('message', this.onMessage);
    addEventListener('pointerdown', this.onOutside);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    removeEventListener('keydown', this.onKey);
    removeEventListener('storage', this.onStorage);
    removeEventListener('message', this.onMessage);
    removeEventListener('pointerdown', this.onOutside);
    window.clearInterval(this.updateTimer);
    this.model.dispose();
  }

  private applyPrefs(p: Prefs) {
    applyAppearance(p);
    if (this.isPrivate && document.documentElement.dataset.theme !== 'oled') document.documentElement.dataset.theme = 'twilight';
    this.toggleAttribute('vertical', p['tabs.layout'] === 'vertical');
    this.toggleAttribute('autohide', p['tabs.layout'] === 'vertical' && Boolean(p['tabs.autohide']));
  }

  private get sidebarMode(): SidebarMode {
    if (this.prefs['tabs.layout'] !== 'vertical') return 'off';
    return this.prefs['tabs.autohide'] ? 'autohide' : 'on';
  }

  private setSidebar(mode: SidebarMode) {
    bridge().setPref('tabs.layout', mode === 'off' ? 'horizontal' : 'vertical');
    bridge().setPref('tabs.autohide', mode === 'autohide');
  }

  private zoomOf(id: string) { return this.zooms.get(id) ?? 1; }

  private zoom(step: -1 | 0 | 1) {
    const id = this.model.activeId;
    const current = this.zoomOf(id);
    const i = ZOOM_STEPS.findIndex((z) => z >= current - 0.001);
    const next = step === 0 ? 1 : ZOOM_STEPS[Math.max(0, Math.min(ZOOM_STEPS.length - 1, i + step))];
    if (next === 1) this.zooms.delete(id); else this.zooms.set(id, next);
    this.zoomTick++;
  }

  private openWindow(privateWindow: boolean) {
    window.open(location.pathname + (privateWindow ? '?private' : ''), '_blank', 'noopener');
  }

  private syncSleep() {
    this.model.sleepSettings = { enabled: Boolean(this.prefs['performance.memorySaver']), keepAwake: (this.prefs['performance.keepActive'] as string[]) ?? [] };
  }

  private onMessage = (e: MessageEvent) => {
    if (e.origin !== location.origin) return;
    if (e.data?.type === 'kite-navigate') this.go(String(e.data.url));
    if (e.data?.type === 'kite-key') this.onKey({ key: String(e.data.key), ctrlKey: true, metaKey: false, shiftKey: Boolean(e.data.shift), preventDefault() {} } as KeyboardEvent);
  };

  private onOutside = (e: PointerEvent) => {
    if (this.panel && !e.composedPath().some((n) => n instanceof HTMLElement && (n.classList.contains('panel-anchor') || n.dataset.panel))) this.panel = null;
  };

  private onKey = (e: KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    const m = this.model;
    if (e.key === 'Escape') { this.panel = null; this.editing = false; return; }
    if (!mod) return;
    const k = e.key.toLowerCase();
    const tabs = m.tabs.filter((t) => !m.group(t.groupId)?.collapsed || t.id === m.activeId);
    const i = tabs.findIndex((t) => t.id === m.activeId);
    if (k === 'n') { e.preventDefault(); this.openWindow(e.shiftKey); }
    else if (k === '=' || k === '+') { e.preventDefault(); this.zoom(1); }
    else if (k === '-') { e.preventDefault(); this.zoom(-1); }
    else if (k === '0') { e.preventDefault(); this.zoom(0); }
    else if (k === 'h') { e.preventDefault(); this.menuAction('kite://history'); }
    else if (k === 'd') { e.preventDefault(); this.menuAction('bookmark'); }
    else if (k === 'delete' && e.shiftKey) { e.preventDefault(); this.menuAction('kite://settings#privacy'); }
    else if (k === 'j') { e.preventDefault(); this.menuAction('kite://downloads'); }
    else if (k === 's' && e.shiftKey) { e.preventDefault(); this.menuAction('screenshot'); }
    else if (k === ',') { e.preventDefault(); this.menuAction('kite://settings'); }
    else if (k === 't' && e.shiftKey) { e.preventDefault(); m.reopenClosed(); }
    else if (k === 't') { e.preventDefault(); m.open(); }
    else if (k === 'w') { e.preventDefault(); m.close(m.activeId); }
    else if (k === 'l') { e.preventDefault(); this.editing = true; }
    else if (e.key === 'Tab') { e.preventDefault(); m.activate(tabs[(i + (e.shiftKey ? -1 : 1) + tabs.length) % tabs.length].id); }
    else if (/^[1-9]$/.test(e.key)) { e.preventDefault(); m.activate((e.key === '9' ? tabs.at(-1) : tabs[Number(e.key) - 1])?.id ?? m.activeId); }
  };

  private go(input: string, tab = this.model.active) {
    if (!tab) return;
    const url = /^[a-z]+:\/\//i.test(input) ? input : input.includes('.') && !input.includes(' ') ? `https://${input}` : `https://duckduckgo.com/?q=${encodeURIComponent(input)}`;
    const rule = this.containersOn ? this.containerStore.ruleFor(hostOf(url)) : undefined;
    let target: Tab = tab;
    if (rule && rule !== tab.containerId) {
      target = tab.url === 'kite://newtab' ? (this.model.reopenInContainer(tab.id, rule) ?? tab) : this.model.open(url, { afterCurrent: true, containerId: rule });
      this.notify(`Opened in ${this.containerStore.get(rule)?.name ?? 'its container'}`);
    }
    this.model.navigate(target.id, url);
    this.simulateLoad(target.id);
  }

  private simulateLoad(id: string) {
    const tab = this.model.tabs.find((t) => t.id === id);
    if (!tab?.loading) return;
    clearInterval(this.loads.get(id));
    const target = 6 + Math.round(Math.random() * 30);
    let p = 0;
    this.loads.set(id, window.setInterval(() => {
      p = Math.min(1, p + 0.08 + Math.random() * 0.1);
      this.model.setProgress(id, p, Math.round(target * p));
      if (p >= 1) {
        clearInterval(this.loads.get(id));
        if (id === this.model.activeId) { this.wipe = true; setTimeout(() => (this.wipe = false), 700); }
      }
    }, 110));
  }

  private openChild(url: string, background: boolean) {
    const m = this.model;
    const opener = m.active;
    if (!opener) return;
    const child = m.open(url, { openerId: opener.id, background });
    if (this.prefs['tabs.groups.autoGroup'] && !opener.groupId && !opener.pinned) m.createGroup([opener.id, child.id], hostOf(opener.url).split('.')[0]);
    this.simulateLoad(child.id);
  }

  private menuAction(action: string) {
    const m = this.model;
    const tab = m.active;
    if (action === 'zoom-in') return this.zoom(1);
    if (action === 'zoom-out') return this.zoom(-1);
    if (action === 'zoom-reset') return this.zoom(0);
    if (action.startsWith('sidebar:')) return this.setSidebar(action.slice(8) as SidebarMode);
    if (action === 'vpn') { this.panel = 'vpn'; return; }
    if (action === 'screenshot') { this.panel = null; this.shooting = true; return; }
    if (action.startsWith('container-tab:')) { this.panel = null; m.open(undefined, { containerId: action.slice(14) }); return; }
    this.panel = null;
    if (action === 'new-tab') m.open();
    else if (action === 'new-window') this.openWindow(false);
    else if (action === 'private') this.openWindow(true);
    else if (action.startsWith('reopen:')) m.reopenClosed(Number(action.slice(7)));
    else if (action === 'fullscreen') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => this.notify('Full screen isn’t available here'));
    else if (action === 'bookmark' && tab) this.toggleBookmark(tab);
    else if (action === 'copy-link' && tab) navigator.clipboard?.writeText(tab.url).then(() => this.notify('Link copied'), () => this.notify('Couldn’t copy the link'));
    else if (action === 'cut' || action === 'copy' || action === 'paste') document.execCommand(action);
    else if (action === 'exit') { m.save(); this.notify('Kite saved your tabs and would close now'); }
    else if (SOON[action]) this.notify(SOON[action]);
    else if (/^(kite|https?):\/\//.test(action)) { const t = m.open(action, { afterCurrent: true }); this.simulateLoad(t.id); }
  }

  private showWhatsNewAfterUpdate() {
    const current = installedVersion();
    const seen = String(this.prefs['system.lastSeenVersion'] ?? '');
    if (seen === current) return;
    bridge().setPref('system.lastSeenVersion', current);
    if (!seen || this.prefs['system.whatsNew'] === false || compareVersions(current, seen) <= 0) return;
    this.model.open('kite://whats-new', { afterCurrent: true });
  }

  private async checkUpdates() {
    const info = await bridge().checkForUpdates();
    if (info.status === 'available' && info.latest !== this.newVersion?.latest) this.newVersion = info;
    else if (info.status === 'current') this.newVersion = null;
  }

  private dismissUpdate() {
    if (this.newVersion?.latest) bridge().setPref('system.updateDismissed', this.newVersion.latest);
    this.newVersion = null;
  }

  private get updateShown(): UpdateInfo | null {
    const u = this.newVersion;
    if (!u || u.status !== 'available') return null;
    return this.prefs['system.updateDismissed'] === u.latest ? null : u;
  }

  private get containersOn() { return this.prefs['containers.enabled'] !== false; }

  private get containerList(): Container[] { return this.containersOn ? this.containerStore.list() : []; }

  private tabAction(action: string, tabId: string) {
    const m = this.model;
    const tab = m.tabs.find((t) => t.id === tabId);
    if (!tab) return;
    const host = hostOf(tab.url);
    if (action.startsWith('container:')) {
      const id = action.slice(10) || undefined;
      const fresh = m.reopenInContainer(tab.id, id);
      if (fresh && fresh.id !== tab.id && !fresh.url.startsWith('kite://')) { m.navigate(fresh.id, fresh.url, true); this.simulateLoad(fresh.id); }
      this.notify(id ? `Reopened in ${this.containerStore.get(id)?.name}` : 'Reopened without a container');
      return;
    }
    if (action === 'always-container' && host && tab.containerId) { this.containerStore.setRule(host, tab.containerId); this.requestUpdate(); this.notify(`${host} will always open in ${this.containerStore.get(tab.containerId)?.name}`); return; }
    if (action === 'manage-containers') { this.menuAction('kite://settings#tabs'); return; }
    if (action === 'forget-container' && host) { this.containerStore.setRule(host, null); this.requestUpdate(); this.notify(`${host} can open in any container`); return; }
    if (action === 'reload') { m.navigate(tab.id, tab.url, true); this.simulateLoad(tab.id); }
    else if (action === 'new-window') { window.open(`${location.pathname}?open=${encodeURIComponent(tab.url)}`, '_blank', 'noopener'); m.close(tab.id); }
    else if (action === 'split') this.notify('Split view is coming soon');
    else if (action === 'mute-site' || action === 'unmute-site') { m.setMuted(m.tabs.filter((t) => hostOf(t.url) === host).map((t) => t.id), action === 'mute-site'); this.notify(action === 'mute-site' ? `Muted ${host}` : `Unmuted ${host}`); }
    else if (action === 'copy-link') navigator.clipboard?.writeText(tab.url).then(() => this.notify('Link copied'), () => this.notify('Couldn’t copy the link'));
    else if (action === 'reading-list') this.notify(`Added ${tab.title} to your reading list`);
    else if (action === 'bookmark') this.toggleBookmark(tab);
    else if (action === 'bookmark-all') { for (const t of m.tabs) if (!t.url.startsWith('kite://')) this.bookmarked.add(t.url); this.requestUpdate(); this.notify('Bookmarked all tabs'); }
    else if (action === 'tabs-vertical' || action === 'tabs-horizontal') bridge().setPref('tabs.layout', action === 'tabs-vertical' ? 'vertical' : 'horizontal');
  }

  private notify(text: string) {
    this.toast = text;
    window.setTimeout(() => { if (this.toast === text) this.toast = ''; }, 2600);
  }

  private renderTool(id: string) {
    const [icon, label] = TOOL_ICONS[id] ?? [];
    if (!icon) return nothing;
    const panelFor: Record<string, Panel> = { vpn: 'vpn', downloads: 'downloads', menu: 'menu', extensions: 'extensions' };
    const panel = panelFor[id];
    return html`<button class="tb" data-panel=${panel ?? ''} aria-label=${label} title=${label} aria-pressed=${panel ? String(this.panel === panel) : nothing}
      @click=${() => { if (panel) this.panel = this.panel === panel ? null : panel; else if (id === 'home') this.go('kite://newtab'); else if (id === 'sidebar') bridge().setPref('tabs.layout', this.prefs['tabs.layout'] === 'vertical' ? 'horizontal' : 'vertical'); else this.menuAction(id); }}>
      <kite-icon name=${icon} size="20"></kite-icon>
      ${id === 'vpn' && this.vpn === 'on' ? html`<span class="dot"></span>` : nothing}
    </button>`;
  }

  private renderPinned() {
    return this.exts.filter((x) => x.pinned && x.enabled).map((ext) => {
      const id: Panel = `ext:${ext.id}`;
      return html`<button class="tb" data-panel=${id} aria-label=${ext.name} title="${ext.name} (right-click to unpin)" aria-pressed=${String(this.panel === id)}
        @click=${() => (this.panel = this.panel === id ? null : id)}
        @contextmenu=${(e: MouseEvent) => { e.preventDefault(); bridge().updateExtension(ext.id, { pinned: false }); this.notify(`Unpinned ${ext.name}`); }}>${extensionTile(ext, 20)}</button>`;
    });
  }

  private renderContainerChip(tab: Tab) {
    const c = this.containersOn ? this.containerStore.get(tab.containerId) : undefined;
    if (!c) return nothing;
    return html`<span class="ctr" style="--c:${CONTAINER_COLORS[c.color]}" title="This tab is in the ${c.name} container. Its cookies and site data are kept apart from your other tabs."><kite-icon name=${c.icon} size="14"></kite-icon><span>${c.name}</span></span>`;
  }

  private renderOmnibox(tab: Tab) {
    const internal = tab.url.startsWith('kite://');
    const host = hostOf(tab.url);
    const path = internal ? '' : tab.url.replace(/^https?:\/\/[^/]+/, '');
    const saved = this.bookmarked.has(tab.url);
    const field = this.editing
      ? html`<input aria-label="Address" .value=${tab.url === 'kite://newtab' ? '' : tab.url} placeholder="Search or enter address"
          @focus=${(e: FocusEvent) => (e.target as HTMLInputElement).select()} @blur=${() => (this.editing = false)}
          @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter') { const v = (e.target as HTMLInputElement).value.trim(); if (v) this.go(v); this.editing = false; } }} />`
      : html`<span class="url">${tab.url === 'kite://newtab' ? html`<span class="ph">Search or enter address</span>` : internal ? html`<span class="host">${tab.url}</span>` : html`<span class="host">${host}</span><span class="path">${path === '/' ? '' : path}</span>`}</span>`;
    return html`<div class="omni ${this.editing ? 'focused' : ''}" @click=${() => { if (!this.editing) this.editing = true; }}>
      ${this.renderContainerChip(tab)}<kite-icon name=${this.editing ? 'search' : internal ? 'kite' : 'lock'} size="16"></kite-icon>
      ${field}
      <button class="shield" data-panel="shield" aria-label="Shield: ${tab.blocked} blocked" @pointerdown=${(e: Event) => e.preventDefault()} @click=${(e: Event) => { e.stopPropagation(); this.editing = false; this.panel = this.panel === 'shield' ? null : 'shield'; }}><kite-icon name="shield-check" size="16"></kite-icon><span class="n">${tab.blocked}</span></button>
      <button class="star" aria-label=${saved ? 'Remove bookmark' : 'Bookmark this page'} aria-pressed=${String(saved)} @pointerdown=${(e: Event) => e.preventDefault()} @click=${(e: Event) => { e.stopPropagation(); this.toggleBookmark(tab); }}><kite-icon name="bookmark-add" size="18"></kite-icon></button>
    </div>`;
  }

  private pageKey(tab: Tab) { return tab.id + tab.url; }

  private pagesFor(tab: Tab) {
    const current = { key: this.pageKey(tab), tab };
    const last = this.lastPage;
    if (last && last.key !== current.key) {
      const switched = last.tab.id !== tab.id;
      this.entrance.set(current.key, switched ? 'switched' : 'navigated');
      if (switched && this.model.tabs.some((t) => t.id === last.tab.id)) {
        this.outgoing = last;
        clearTimeout(this.outgoingTimer);
        this.outgoingTimer = window.setTimeout(() => { this.outgoing = null; this.requestUpdate(); }, 440);
      }
    }
    this.lastPage = current;
    const pages = this.outgoing && this.outgoing.key !== current.key ? [this.outgoing, current] : [current];
    for (const key of [...this.entrance.keys()]) if (!pages.some((p) => p.key === key)) this.entrance.delete(key);
    return pages;
  }

  protected updated(changed: Map<string, unknown>) {
    if (changed.has('editing') && this.editing) (this.renderRoot.querySelector('.omni input') as HTMLInputElement | null)?.focus();
  }

  private toggleBookmark(tab: Tab) {
    if (this.bookmarked.has(tab.url)) { this.bookmarked.delete(tab.url); this.notify('Bookmark removed'); }
    else { this.bookmarked.add(tab.url); this.notify(`Bookmarked ${tab.title}`); }
    this.requestUpdate();
  }


  private renderPage(tab: Tab) {
    const page = Object.entries(PAGES).find(([k]) => tab.url.startsWith(k))?.[1];
    if (page) return html`<iframe src=${page + (tab.url.includes('#') ? tab.url.slice(tab.url.indexOf('#')) : '')} title=${tab.title}></iframe>`;
    if (tab.url.startsWith('kite://')) return html`<div class="article"><div class="col"><h1>${titleFor(tab.url)}</h1><p class="meta">This Kite page is coming soon.</p></div></div>`;
    const host = hostOf(tab.url);
    const links = [['Cirrus, the highest clouds', 'cirrus-clouds'], ['Storm season', 'storm-season'], ['Reading a weather map', 'weather-maps']];
    return html`<div class="article"><div class="col">
      <p class="preview">This preview shows a sample page instead of the real site. <a href=${tab.url} target="_blank" rel="noopener noreferrer">Open ${host} in a new window</a></p>
      <span class="kicker">${host}</span><h1>${tab.title}</h1><span class="meta">6 min read</span><div class="hero"></div>
      ${ARTICLES.default.map((p) => html`<p>${p}</p>`)}
      <div class="related">${links.map(([label, slug]) => html`<a href="https://${host}/${slug}" @click=${(e: MouseEvent) => { e.preventDefault(); if (e.ctrlKey || e.metaKey) this.openChild(`https://${host}/${slug}`, true); else this.go(`https://${host}/${slug}`); }}
        @auxclick=${(e: MouseEvent) => { if (e.button === 1) { e.preventDefault(); this.openChild(`https://${host}/${slug}`, true); } }}>${label}</a>`)}</div>
      <p class="hint">Ctrl-click or middle-click a link to open it in a new tab. It joins a group with this page.</p>
    </div></div>`;
  }

  render() {
    if (!Object.keys(this.prefs).length) return nothing;
    const m = this.model;
    const tab = m.active;
    if (!tab) return nothing;
    const pages = this.pagesFor(tab);
    const vertical = this.prefs['tabs.layout'] === 'vertical';
    const tools = (this.prefs['appearance.toolbar'] as string[]) ?? [];
    const right = tools.filter((t) => !['back', 'forward', 'reload', 'shield'].includes(t));
    if (!right.includes('extensions')) right.splice(Math.max(0, right.indexOf('downloads')), 0, 'extensions');
    const strip = html`<kite-tabstrip .model=${m} .containers=${this.containerList} .ruleFor=${(h: string) => this.containerStore.ruleFor(h)} ?vertical=${vertical} @tab-action=${(e: CustomEvent) => this.tabAction(e.detail.action, e.detail.tabId)}></kite-tabstrip>`;
    return html`
      ${vertical && this.hasAttribute('autohide') ? html`<div class="hot" aria-hidden="true"></div>` : nothing}
      ${vertical ? html`<div class="side">${this.renderTool('sidebar')}${strip}</div>` : nothing}
      <header class="chrome">
        ${vertical ? nothing : html`<div class="tabrow">${tools.includes('sidebar') ? nothing : this.renderTool('sidebar')}${strip}${this.isPrivate ? html`<span class="pv"><kite-icon name="private" size="16"></kite-icon>Private</span>` : nothing}</div>`}
        <div class="bar">
          <button class="tb" aria-label="Back" title="Back" ?disabled=${!m.canGo(tab.id, -1)} @click=${() => { m.go(tab.id, -1); this.simulateLoad(tab.id); }}><kite-icon name="back" size="20"></kite-icon></button>
          <button class="tb" aria-label="Forward" title="Forward" ?disabled=${!m.canGo(tab.id, 1)} @click=${() => { m.go(tab.id, 1); this.simulateLoad(tab.id); }}><kite-icon name="forward" size="20"></kite-icon></button>
          <button class="tb" aria-label=${tab.loading ? 'Stop' : 'Reload'} title=${tab.loading ? 'Stop' : 'Reload'} @click=${() => { if (tab.loading) { clearInterval(this.loads.get(tab.id)); m.setProgress(tab.id, 1); } else { m.navigate(tab.id, tab.url, true); this.simulateLoad(tab.id); } }}><kite-icon name=${tab.loading ? 'close' : 'reload'} size="20"></kite-icon></button>
          ${this.renderOmnibox(tab)}
          ${this.newVersion?.status === 'available' ? html`<button class="update-chip" title="${CHANNEL_NAMES[currentChannel()]} ${this.newVersion.latest} is out" @click=${() => this.menuAction(this.newVersion?.downloadUrl ?? 'kite://settings#about')}><kite-icon name="downloads" size="16"></kite-icon><span class="label">Update</span></button>` : nothing}
          ${right.map((id) => (id === 'extensions' ? html`${this.renderPinned()}${this.renderTool(id)}` : this.renderTool(id)))}
        </div>
        ${this.updateShown ? html`<div class="notice" role="status"><kite-icon name="sparkle" size="18"></kite-icon><span>${CHANNEL_NAMES[currentChannel()]} ${this.updateShown.latest} is out. You have ${this.updateShown.current}.</span><kite-button @click=${() => this.menuAction(this.updateShown?.downloadUrl ?? 'kite://settings#about')}>Get the update</kite-button><kite-button tone="ghost" @click=${() => this.dismissUpdate()}>Later</kite-button></div>` : nothing}
        ${this.crashNotice ? html`<div class="notice" role="status"><kite-icon name="history" size="18"></kite-icon><span>Kite closed unexpectedly. Your ${m.tabs.length} tabs${m.groups.length ? ` and ${m.groups.length} group${m.groups.length > 1 ? 's' : ''}` : ''} are back.</span><kite-button tone="ghost" @click=${() => (this.crashNotice = false)}>Dismiss</kite-button></div>` : nothing}
        <div class="panel-anchor">
          ${this.panel === 'shield' ? html`<kite-shield-panel .host=${hostOf(tab.url)} .blocked=${tab.blocked}></kite-shield-panel>` : nothing}
          ${this.panel === 'vpn' ? html`<kite-vpn-panel .status=${this.vpn} @vpn-status=${(e: CustomEvent) => (this.vpn = e.detail)}></kite-vpn-panel>` : nothing}
          ${this.panel === 'menu' ? html`<kite-main-menu .containers=${this.containerList} .zoom=${this.zoomOf(tab.id)} .sidebar=${this.sidebarMode} .vpn=${this.vpn} .closed=${[...m.closed].reverse().map((c) => ({ title: c.tab.title, icon: c.tab.icon }))} @menu-action=${(e: CustomEvent) => this.menuAction(e.detail)}></kite-main-menu>` : nothing}
          ${this.panel === 'extensions' ? html`<kite-extensions-panel .items=${this.exts} .host=${hostOf(tab.url)} @menu-action=${(e: CustomEvent) => this.menuAction(e.detail)}></kite-extensions-panel>` : nothing}
          ${this.panel?.startsWith('ext:') ? html`<kite-extension-popup .ext=${this.exts.find((x) => `ext:${x.id}` === this.panel)} .host=${hostOf(tab.url)}></kite-extension-popup>` : nothing}
          ${this.panel === 'downloads' ? html`<kite-downloads-bubble @menu-action=${(e: CustomEvent) => this.menuAction(e.detail)}></kite-downloads-bubble>` : nothing}
        </div>
      </header>
      <main class="content ${this.outgoing ? 'switching' : ''}">
        ${tab.loading || tab.progress < 1 && tab.progress > 0 ? html`<div class="comet" style="width:${Math.max(4, tab.progress * 100)}%;opacity:${tab.loading ? 1 : 0}"></div>` : nothing}
        ${this.wipe ? html`<div class="wipe"></div>` : nothing}
        ${repeat(pages, (p) => p.key, (p) => html`<div class="page ${p.key === this.outgoing?.key ? 'leaving' : this.entrance.get(p.key) ?? ''}" style=${this.zoomOf(p.tab.id) === 1 ? '' : `--zoom:${this.zoomOf(p.tab.id)}`}><div class="tile l"><div class="tile r"><div class="tile u"><div class="tile d">${this.renderPage(p.tab)}</div></div></div></div></div>`)}
        ${this.outgoing ? keyed(this.outgoing.key, html`<div class="veil"></div>`) : nothing}
      </main>
      ${this.shooting ? html`<kite-screenshot .target=${this.renderRoot.querySelector('main.content') as HTMLElement | null} @screenshot-done=${(e: CustomEvent) => { this.shooting = false; if (e.detail) this.notify(e.detail); }}></kite-screenshot>` : nothing}
      ${this.toast ? html`<div class="toast" role="status">${this.toast}</div>` : nothing}`;
  }
}

customElements.define('kite-browser', KiteBrowser);
