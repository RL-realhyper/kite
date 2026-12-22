import { LitElement, css, html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { bridge, type DownloadItem } from '../lib/bridge';
import { isActive, progressOf } from '../lib/downloads';
import type { Prefs } from '../lib/prefs';
import { applyAppearance } from '../lib/theme';
import { focusRing } from '../components/controls';
import { SITE_URL, BrowserModel, hostOf, titleFor, type Tab } from './model';
import { extensionTile, tileStyles, type SidebarMode } from './panels';
import './downloads-bubble';
import './screenshot';
import './bookmarks-bar';
import './workspaces';
import './scratchpad-view';
import './file-preview';
import './error-page';
import { BOOKMARKS_KEY, BookmarkStore } from '../lib/bookmarks';
import { errorFor, type LoadError } from '../lib/load-errors';
import { suggestionsFor, type Suggestion } from '../lib/suggestions';
import { LocalFiles, fileNameOf } from '../lib/local-files';
import { GROUP_COLORS } from './model';
import type { Extension } from '../lib/extensions';
import { CHANNEL_NAMES, currentChannel } from '../lib/channel';
import { installedVersion, type UpdateInfo } from '../lib/updates';
import { compareVersions } from '../lib/version-compare';
import './cards';
import type { AskKind, ContextEntry } from './cards';
import { ElementPicker, type Place } from './element-picker';
import { CONTAINERS_KEY, CONTAINER_COLORS, ContainerStore, type Container } from '../lib/containers';

const ZOOM_STEPS = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const SOON: Record<string, string> = {
  find: 'Find in page', print: 'Print preview', save: 'Save page', install: 'Install as app', reader: 'Reader view',
  split: 'Split view', 'name-window': 'Name window', 'task-manager': 'Task manager', devtools: 'Developer tools',
};


const PAGES: Record<string, string> = { 'kite://whats-new': 'whats-new.html', 'kite://newtab': 'newtab.html', 'kite://settings': 'settings.html', 'kite://downloads': 'downloads.html', 'kite://extensions': 'extensions.html' };
const TOOL_ICONS: Record<string, [string, string]> = {
  home: ['home', 'Home'], vpn: ['vpn', 'VPN'], downloads: ['downloads', 'Downloads'], screenshot: ['camera', 'Screenshot'], reader: ['reader', 'Reader view'],
  split: ['split-view', 'Split view'], sidebar: ['sidebar', 'Sidebar'], extensions: ['extensions', 'Extensions'], menu: ['more', 'Menu'],
};
type Panel = 'site' | 'shield' | 'vpn' | 'menu' | 'downloads' | 'extensions' | 'workspaces' | `ext:${string}` | null;


const ARTICLES: Record<string, string[]> = {
  default: [
    'Warm air rises, cools, and can no longer hold all of its water vapour. The excess condenses on tiny particles of dust and salt, and a cloud is born.',
    'How high that happens, and how fast the air is rising, decides whether you get a thin veil of cirrus or a towering cumulonimbus.',
    'On a calm afternoon you can watch it happen: a small white puff over a sunlit field, growing as long as the warm air keeps feeding it.',
  ],
};

export class KiteBrowser extends LitElement {
  static properties = { context: { state: true }, ask: { state: true }, prefs: { state: true }, tick: { state: true }, panel: { state: true }, editing: { state: true }, typed: { state: true }, picked: { state: true }, vpn: { state: true }, crashNotice: { state: true }, newVersion: { state: true }, shooting: { state: true }, wipe: { state: true }, toast: { state: true }, zoomTick: { state: true }, exts: { state: true }, padOpen: { state: true }, downloads: { state: true }, dropping: { state: true } };
  zoomTick = 0;
  exts: Extension[] = [];
  padOpen = false;
  downloads: DownloadItem[] = [];
  typed = '';
  picked = 0;
  dropping = false;
  context: { x: number; y: number; items: ContextEntry[] } | null = null;
  ask: { kind: AskKind; host: string; name: string } | null = null;
  private bookmarks = new BookmarkStore();
  private files = new LocalFiles();
  private allowed = new Set<string>();
  private zooms = new Map<string, number>();
  private isPrivate = new URLSearchParams(location.search).has('private');
  toast = '';
  prefs: Prefs = {};
  tick = 0;
  panel: Panel = null;
  private closingPanel: Panel = null;
  private closingTimer?: number;
  editing = false;
  vpn: 'off' | 'connecting' | 'on' = 'off';
  crashNotice = false;
  newVersion: UpdateInfo | null = null;
  shooting = false;
  private containerStore = new ContainerStore();
  private onStorage = (e: StorageEvent) => { if (e.key === BOOKMARKS_KEY) this.bookmarks.reload(); if (e.key === CONTAINERS_KEY) { this.containerStore.reload(); this.requestUpdate(); } };
  private updateTimer?: number;
  wipe = false;
  private model = new BrowserModel();
  private outgoing: { key: string; tab: Tab } | null = null;
  private outgoingTimer?: number;
  private lastPage: { key: string; tab: Tab } | null = null;
  private entrance = new Map<string, 'switched' | 'navigated' | ''>();
  private loads = new Map<string, number>();

  static styles = [focusRing, tileStyles, css`
    :host { position: fixed; inset: 0; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto 1fr; color: var(--kite-theme-text-primary); font-family: var(--kite-font-family-ui);
      background: radial-gradient(900px 260px at 82% -60px, color-mix(in srgb, var(--kite-theme-accent-halo) 26%, transparent), transparent 70%), linear-gradient(180deg, var(--kite-theme-bg-sky-top), var(--kite-theme-bg-sky-bottom) 220px, var(--kite-theme-bg-sky-bottom)); }
    :host-context([data-theme='twilight']) { background: linear-gradient(180deg, var(--kite-theme-bg-canvas), color-mix(in srgb, var(--kite-theme-accent-soft) 34%, var(--kite-theme-bg-canvas))); }
    :host-context([data-theme='high-contrast']) { background: var(--kite-theme-bg-canvas); }
    :host-context([data-theme='oled']) { background: radial-gradient(120% 170px at 50% -70px, color-mix(in srgb, var(--kite-theme-accent-default) 26%, transparent), transparent 100%), #000; }
    .preview a { color: var(--kite-theme-accent-default); }
    :host-context([data-theme='oled']) .omni:not(.focused) { background: color-mix(in srgb, var(--kite-theme-bg-surface-strong) 70%, transparent); box-shadow: inset 0 0 0 1px var(--kite-theme-border-luminous); }
    :host([vertical]) { grid-template-columns: 260px minmax(0, 1fr); grid-template-rows: auto 1fr; }
    .chrome { min-width: 0; position: relative; z-index: 20; }
    :host([vertical]) .chrome { grid-column: 2; }
    .side { grid-row: 1 / span 2; display: flex; flex-direction: column; min-height: 0; padding: 8px 0 8px 4px; }
    .tabrow { display: flex; align-items: center; gap: 4px; padding: 8px 12px 4px; min-width: 0; }
    .bar { display: flex; align-items: center; gap: 4px; padding: 4px 12px 8px; }
    .tb { display: grid; place-items: center; width: 36px; height: 36px; flex: none; padding: 0; border: none; border-radius: 12px; background: none; color: var(--kite-theme-text-secondary); cursor: pointer;
      transition: background var(--kite-motion-duration-fast), color var(--kite-motion-duration-fast); position: relative; }
    .tb:hover { background: var(--kite-theme-bg-surface); color: var(--kite-theme-text-primary); }
    .tb[aria-pressed='true'] { background: var(--kite-theme-accent-lavender); color: var(--kite-theme-accent-default); }
    .tb:disabled { opacity: 0.35; pointer-events: none; }
    .tb .dot { position: absolute; right: 7px; top: 7px; width: 7px; height: 7px; border-radius: 50%; background: #2DA37A; box-shadow: 0 0 0 2px var(--kite-theme-bg-surface-strong); }
    .tb .ring { position: absolute; left: 7px; right: 7px; bottom: 3px; height: 3px; border-radius: 2px; background: linear-gradient(90deg, var(--kite-theme-accent-default), #F3A6C8) 0 0 / var(--p) 100% no-repeat, var(--kite-theme-border-subtle); }
    .omni { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 4px 0 16px; border-radius: 999px; margin: 0 4px;
      background: var(--kite-theme-bg-surface-sunken); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); transition: box-shadow var(--kite-motion-duration-base), background var(--kite-motion-duration-base); }
    .omni.focused { background: var(--kite-theme-bg-surface-strong); box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--kite-theme-focus-ring) 65%, transparent); }
    .omni > kite-icon { color: var(--kite-theme-text-secondary); flex: none; }
    .omni { position: relative; }
    .omni.open { border-radius: 22px 22px 0 0; box-shadow: 0 18px 44px -18px var(--kite-theme-shadow-color); }
    .picks { position: absolute; z-index: 30; left: 0; right: 0; top: 100%; margin: 0; padding: 2px 8px 10px; list-style: none; border-radius: 0 0 22px 22px; background: var(--kite-theme-bg-surface-strong);
      box-shadow: 0 26px 44px -18px var(--kite-theme-shadow-color); clip-path: inset(0 -60px -80px -60px); animation: picks var(--kite-motion-duration-base) var(--kite-motion-easing-emphasized); }
    :host-context([data-theme='oled']) .picks { border-bottom: 1px solid var(--kite-theme-border-luminous); }
    @keyframes picks { from { opacity: 0; transform: translateY(-6px); filter: blur(6px); } }
    :host-context([data-motion='off']) .picks, :host-context([data-motion='reduced']) .picks { animation: none; }
    .picks li { display: flex; align-items: center; gap: 12px; height: 38px; padding: 0 12px 0 8px; border-radius: 14px; cursor: pointer; font: 400 14px/1.4 var(--kite-font-family-ui); white-space: nowrap; }
    .picks li:hover { background: color-mix(in srgb, var(--kite-theme-accent-default) 9%, transparent); }
    .picks li[aria-selected='true'] { background: color-mix(in srgb, var(--kite-theme-accent-default) 18%, transparent); }
    .picks kite-icon { flex: none; color: var(--kite-theme-text-secondary); }
    .picks li[aria-selected='true'] kite-icon { color: var(--kite-theme-accent-default); }
    .picks .what { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    .picks b { font-weight: 700; }
    .picks .why { min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--kite-theme-text-secondary); }
    .picks .why::before { content: '– '; }
    .url { flex: 1; min-width: 0; display: flex; overflow: hidden; white-space: nowrap; font: 400 14px/1.5 var(--kite-font-family-ui); cursor: text; }
    .url > span { padding-block: 0.4em; text-box: trim-both cap alphabetic; }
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
    .lock { all: unset; display: grid; place-items: center; width: 32px; height: 32px; margin-left: -8px; flex: none; border-radius: 50%; cursor: pointer; color: var(--kite-theme-text-secondary); }
    .lock:hover, .lock[aria-expanded='true'], .star:hover { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 60%, transparent); }
    .lock:focus-visible { outline: 2px solid var(--kite-ui-focus); }
    .site-anchor { position: absolute; left: 132px; top: calc(100% + 8px); z-index: 31; }
    .tail { display: flex; align-items: center; gap: 6px; flex: none; }
    .star { display: grid; place-items: center; flex: none; width: 32px; height: 32px; border: none; border-radius: 50%; background: none; color: var(--kite-theme-text-secondary); cursor: pointer; }
    .star[aria-pressed='true'] { color: var(--kite-theme-accent-default); }
    .update-chip { all: unset; box-sizing: border-box; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 13px 0 10px; margin: 0 2px; border-radius: 999px; font: 600 13px/1 var(--kite-font-family-ui); color: #fff; background: var(--kite-ui-accent-strong, var(--kite-ui-accent)); box-shadow: 0 6px 16px -8px var(--kite-ui-accent); }
    .update-chip:hover { filter: brightness(1.08); }
    .update-chip:focus-visible { outline: 2px solid var(--kite-ui-accent); outline-offset: 2px; }
    .notice { display: flex; align-items: center; gap: 12px; margin: 0 12px 8px; padding: 10px 14px; border-radius: 16px; font-size: 14px;
      background: color-mix(in srgb, var(--kite-theme-accent-halo) 45%, var(--kite-theme-bg-surface-strong)); animation: drop var(--kite-motion-duration-slow) cubic-bezier(0.34, 1.2, 0.64, 1); }
    @keyframes drop { from { opacity: 0; transform: translateY(-8px) scale(0.96); filter: blur(8px); } }
    .notice span { flex: 1; }
    .content { position: relative; min-height: 0; overflow: hidden; box-shadow: 0 -1px 0 var(--kite-theme-border-subtle); }
    .stage { display: grid; grid-template-columns: minmax(0, 1fr); min-height: 0; }
    :host([vertical]) .stage { grid-column: 2; }
    .stage.pad { grid-template-columns: minmax(0, 1fr) minmax(280px, 380px); }
    .padside { display: flex; flex-direction: column; min-height: 0; background: var(--kite-theme-bg-surface); box-shadow: -1px -1px 0 var(--kite-theme-border-subtle); animation: pad-in 280ms var(--kite-motion-easing-emphasized); }
    @keyframes pad-in { from { opacity: 0; transform: translateX(24px) scale(0.98); filter: blur(10px); } }
    .padhead { display: flex; align-items: center; gap: 10px; padding: 12px 10px 8px 18px; font: 600 15px/1.3 var(--kite-font-family-ui); }
    .padhead span { flex: 1; }
    kite-scratchpad { flex: 1; }
    .space { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 8px; flex: none; max-width: 170px; height: 34px; padding: 0 12px 0 5px; border-radius: 11px; cursor: pointer; font: 600 13px/1.2 var(--kite-font-family-ui); white-space: nowrap; }
    .space:hover, .space[aria-expanded='true'] { background: var(--kite-theme-bg-surface); }
    .space:focus-visible { outline: 2px solid var(--kite-ui-focus); outline-offset: -2px; }
    .space .orb { display: grid; place-items: center; width: 24px; height: 24px; flex: none; border-radius: 8px; color: #fff; background: linear-gradient(160deg, color-mix(in srgb, var(--c) 78%, #fff), var(--c)); }
    .space .name { overflow: hidden; text-overflow: ellipsis; }
    .spaces-anchor { position: absolute; left: 12px; top: 48px; z-index: 31; }
    .dropzone { position: absolute; inset: 14px; z-index: 8; display: grid; place-items: center; border-radius: 14px; pointer-events: none; font: 400 32px/1.1 var(--kite-font-family-display); background: color-mix(in srgb, var(--kite-theme-bg-surface-strong) 82%, transparent); box-shadow: inset 0 0 0 2px var(--kite-ui-accent); }
    .page { position: absolute; inset: 0; z-index: 1; transform-origin: 50% 45%; overflow: clip; background: var(--kite-theme-bg-canvas); }
    .page.navigated { animation: swap var(--kite-motion-duration-base) var(--kite-motion-easing-standard); }
    .page.switched { animation: arrive 340ms var(--kite-motion-easing-emphasized) 70ms both; }
    .page.leaving { z-index: 0; pointer-events: none; animation: recede 300ms var(--kite-motion-easing-standard) forwards; }
    @keyframes swap { from { opacity: 0; transform: translateX(8px); } }
    @keyframes recede { to { opacity: 0; transform: scale(0.92); filter: blur(16px); } }
    @keyframes arrive { from { opacity: 0; transform: scale(0.92); filter: blur(16px); } }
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
    :host([autohide]) .chrome, :host([autohide]) .stage { grid-column: 1; }
    :host([autohide]) .side { background: var(--kite-theme-bg-surface-strong); }
    :host([autohide]) .side { position: fixed; z-index: 60; top: 0; bottom: 0; left: 0; width: 260px; transform: translateX(calc(-100% + 6px)); opacity: 0;
      box-shadow: 0 0 48px -12px rgb(7 11 28 / 0.4); transition: transform var(--kite-motion-duration-base) var(--kite-motion-easing-standard), opacity var(--kite-motion-duration-base); }
    :host([autohide]) .hot { position: fixed; z-index: 59; top: 0; bottom: 0; left: 0; width: 8px; }
    :host([autohide]) .hot:hover + .side, :host([autohide]) .side:hover, :host([autohide]) .side:focus-within { transform: none; opacity: 1; }
    .pv { display: inline-flex; align-items: center; gap: 6px; flex: none; margin-left: auto; padding: 6px 12px; border-radius: 999px; font: 500 13px/1 var(--kite-font-family-ui);
      background: color-mix(in srgb, var(--kite-theme-accent-lavender) 60%, transparent); }
    .panel-anchor { position: absolute; right: 12px; top: calc(100% + 8px); z-index: 30; }
    kite-shield-panel, kite-vpn-panel, kite-main-menu, kite-downloads-bubble, kite-extensions-panel, kite-extension-popup, kite-workspaces-panel, kite-site-card { position: relative; }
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
    this.downloads = await bridge().getDownloads();
    bridge().onDownloadsChanged((items) => (this.downloads = items));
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
    addEventListener('dragover', this.onFileDrag);
    addEventListener('dragleave', this.onFileLeave);
    addEventListener('drop', this.onFileDrop);
    addEventListener('online', this.onOnline);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    removeEventListener('keydown', this.onKey);
    removeEventListener('storage', this.onStorage);
    removeEventListener('message', this.onMessage);
    removeEventListener('pointerdown', this.onOutside);
    removeEventListener('dragover', this.onFileDrag);
    removeEventListener('dragleave', this.onFileLeave);
    removeEventListener('drop', this.onFileDrop);
    removeEventListener('online', this.onOnline);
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
    if (e.data?.type === 'kite-site') this.onSitePage(e.source, String(e.data.path), String(e.data.title));
    if (e.data?.type === 'kite-key') this.onKey({ key: String(e.data.key), ctrlKey: true, metaKey: false, shiftKey: Boolean(e.data.shift), preventDefault() {} } as KeyboardEvent);
  };

  private onOutside = (e: PointerEvent) => {
    if (this.context && !e.composedPath().some((n) => n instanceof HTMLElement && n.localName === 'kite-context-menu')) this.context = null;
    if (this.panel && !e.composedPath().some((n) => n instanceof HTMLElement && (n.classList.contains('panel-anchor') || n.dataset.panel))) this.panel = null;
  };

  private onFileDrag = (e: DragEvent) => {
    if (!e.dataTransfer?.types.includes('Files')) return;
    e.preventDefault();
    this.dropping = true;
  };

  private onFileLeave = (e: DragEvent) => { if (!e.relatedTarget) this.dropping = false; };

  private onFileDrop = (e: DragEvent) => {
    if (!e.dataTransfer?.files.length) return;
    e.preventDefault();
    this.dropping = false;
    for (const file of [...e.dataTransfer.files].slice(0, 10)) this.model.open(this.files.add(file), { afterCurrent: true });
  };

  private onOnline = () => { const tab = this.model.active; if (tab && /^https?:/.test(tab.url)) this.retry(tab); };

  private retry(tab: Tab) { this.model.navigate(tab.id, tab.url, true); this.simulateLoad(tab.id); }

  private openFile(file: File, tab: Tab) { this.model.navigate(tab.id, this.files.add(file)); }

  private chooseFile() {
    const input = Object.assign(document.createElement('input'), { type: 'file', multiple: true });
    input.onchange = () => { for (const file of [...(input.files ?? [])].slice(0, 10)) this.model.open(this.files.add(file), { afterCurrent: true }); };
    input.click();
  }

  private errorOf(tab: Tab): LoadError | null {
    if (this.allowed.has(hostOf(tab.url))) return null;
    return errorFor(tab.url, navigator.onLine);
  }

  private onError(action: string, tab: Tab) {
    if (action === 'retry') { if (tab.url.startsWith('kite://error')) this.model.navigate(tab.id, 'kite://newtab'); else this.retry(tab); }
    else if (action === 'home') this.model.navigate(tab.id, 'kite://newtab');
    else if (action.startsWith('https:')) this.model.navigate(tab.id, action);
    else if (action === 'proceed') { this.allowed.add(hostOf(tab.url)); this.retry(tab); }
    else if (this.model.canGo(tab.id, -1)) this.model.go(tab.id, -1);
    else this.model.navigate(tab.id, 'kite://newtab');
  }

  private toggleBookmarksBar() {
    bridge().setPref('appearance.showBookmarksBar', this.bookmarksBarShown ? 'never' : 'always');
  }

  private get bookmarksBarShown(): boolean {
    const mode = this.prefs['appearance.showBookmarksBar'];
    return mode === 'always' || (mode === 'ntp' && this.model.active?.url === 'kite://newtab');
  }

  private onKey = (e: KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    const m = this.model;
    if (e.key === 'Escape') { this.panel = null; this.editing = false; return; }
    if (!mod) return;
    const k = e.key.toLowerCase();
    const digit = /^Digit([1-9])$/.exec(e.code ?? '')?.[1];
    if (e.altKey && digit) { const space = m.workspaces[Number(digit) - 1]; if (space) { e.preventDefault(); m.switchWorkspace(space.id); } return; }
    const tabs = m.tabs.filter((t) => !m.group(t.groupId)?.collapsed || t.id === m.activeId);
    const i = tabs.findIndex((t) => t.id === m.activeId);
    if (k === 'n') { e.preventDefault(); this.openWindow(e.shiftKey); }
    else if (k === 'b' && e.shiftKey) { e.preventDefault(); this.toggleBookmarksBar(); }
    else if (k === 'e' && e.shiftKey) { e.preventDefault(); this.menuAction('scratchpad'); }
    else if (k === 'o' && !e.shiftKey) { e.preventDefault(); this.menuAction('open-file'); }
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
    if (action === 'workspaces') { this.panel = 'workspaces'; return; }
    if (action === 'close-panel') { this.panel = null; return; }
    if (action === 'block-element') { if (tab) this.blockElement(tab, null); return; }
    if (action === 'show-hidden') { if (tab) this.picker.showAgain(this.frameOf(tab), hostOf(tab.url)); return; }
    if (action === 'reload-site') { if (tab) this.retry(tab); return; }
    if (action === 'scratchpad') { this.panel = null; this.padOpen = !this.padOpen; return; }
    if (action === 'open-file') { this.panel = null; this.chooseFile(); return; }
    if (action === 'bookmarks-bar') { this.panel = null; this.toggleBookmarksBar(); return; }
    if (action === 'bookmark-all' && tab) { this.panel = null; this.tabAction('bookmark-all', tab.id); return; }
    if (action === 'screenshot') { this.panel = null; this.shooting = true; return; }
    if (action === 'install' && tab && !tab.url.startsWith('kite://')) { this.askTo('install', tab); return; }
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
    else if (action === 'bookmark-all') { const pages = m.tabs.filter((t) => /^https?:/.test(t.url)); const folder = this.bookmarks.addFolder(new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long' })); for (const t of pages) this.bookmarks.add(t.url, t.title, folder?.id); this.requestUpdate(); this.notify(`Bookmarked ${pages.length} tabs in a new folder`); }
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
      ${id === 'downloads' && this.downloads.some(isActive) ? html`<span class="ring" style="--p:${progressOf(this.downloads) * 100}%"></span>` : nothing}
    </button>`;
  }

  private renderWorkspaceButton() {
    const space = this.model.workspaces.find((w) => w.id === this.model.workspaceId);
    if (!space || this.isPrivate) return nothing;
    return html`<button class="space" data-panel="workspaces" aria-haspopup="dialog" aria-expanded=${String(this.panel === 'workspaces')} title="Workspaces" @click=${() => (this.panel = this.panel === 'workspaces' ? null : 'workspaces')}>
      <span class="orb" style="--c:${GROUP_COLORS[space.color]}"><kite-icon name=${space.icon} size="14"></kite-icon></span><span class="name">${space.name || 'Unnamed'}</span></button>`;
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

  private get suggestions(): Suggestion[] {
    if (!this.editing || !this.typed) return [];
    const open = this.isPrivate ? [] : [...this.model.tabs, ...this.bookmarks.links()];
    return suggestionsFor(this.typed, {
      engine: String(this.prefs['search.engine'] ?? 'duckduckgo'),
      asksEngine: !this.isPrivate && this.prefs['search.suggestions'] !== false,
      pages: open.flatMap(({ title, url }) => (url ? [{ title, url }] : [])),
    });
  }

  private stopEditing() {
    this.editing = false;
    this.typed = '';
    this.picked = 0;
  }

  private addressKey(event: KeyboardEvent, list: Suggestion[]) {
    const box = event.target as HTMLInputElement;
    if (event.key === 'Escape') { event.stopPropagation(); this.stopEditing(); return; }
    if (event.key === 'Enter') {
      const words = box.value.trim();
      this.stopEditing();
      if (words) this.go(words);
      return;
    }
    if (!list.length || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    event.preventDefault();
    this.picked = (this.picked + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
    box.value = list[this.picked].go;
  }

  private renderSuggestions(list: Suggestion[]) {
    if (!list.length) return nothing;
    return html`<ul class="picks" id="picks" role="listbox" aria-label="Suggestions">${list.map((item, index) => html`<li id="pick-${index}" role="option" aria-selected=${String(index === this.picked)}
      @pointerdown=${(e: Event) => e.preventDefault()} @click=${(e: Event) => { e.stopPropagation(); this.stopEditing(); this.go(item.go); }}>
      <kite-icon name=${item.kind === 'search' ? 'search' : 'globe'} size="16"></kite-icon>
      <span class="what">${item.start}${item.rest ? html`<b>${item.rest}</b>` : nothing}</span>${item.note ? html`<span class="why">${item.note}</span>` : nothing}</li>`)}</ul>`;
  }

  private renderOmnibox(tab: Tab) {
    const list = this.suggestions;
    const internal = tab.url.startsWith('kite://');
    const host = hostOf(tab.url);
    const path = internal ? '' : tab.url.replace(/^https?:\/\/[^/]+/, '');
    const saved = this.bookmarks.has(tab.url);
    const field = this.editing
      ? html`<input aria-label="Address" .value=${tab.url === 'kite://newtab' ? '' : tab.url} placeholder="Search or enter address"
          role="combobox" aria-autocomplete="list" aria-expanded=${String(list.length > 0)} aria-controls="picks" aria-activedescendant=${list.length ? `pick-${this.picked}` : nothing}
          @focus=${(e: FocusEvent) => (e.target as HTMLInputElement).select()} @blur=${() => this.stopEditing()}
          @input=${(e: Event) => { this.typed = (e.target as HTMLInputElement).value; this.picked = 0; }}
          @keydown=${(e: KeyboardEvent) => this.addressKey(e, list)} />`
      : html`<span class="url">${tab.url === 'kite://newtab' ? html`<span class="ph">Search or enter address</span>` : internal ? html`<span class="host">${tab.url}</span>` : html`<span class="host">${host}</span><span class="path">${path === '/' ? '' : path}</span>`}</span>`;
    return html`<div class="omni ${this.editing ? 'focused' : ''} ${list.length ? 'open' : ''}" @contextmenu=${(e: MouseEvent) => this.openContext(e, this.addressItems(tab))} @click=${() => { if (!this.editing) this.editing = true; }}>
      ${this.renderContainerChip(tab)}${this.editing || internal ? html`<kite-icon name=${this.editing ? 'search' : 'kite'} size="16"></kite-icon>` : html`<button class="lock" data-panel="site" aria-label="About ${host}" title="About this site" aria-expanded=${String(this.panel === 'site')} @click=${(e: Event) => { e.stopPropagation(); this.panel = this.panel === 'site' ? null : 'site'; }}><kite-icon name="lock" size="16"></kite-icon></button>`}
      ${field}
      <span class="tail">${internal ? nothing : html`<button class="star" aria-label="Install ${host} as an app" title="Install as an app" @pointerdown=${(e: Event) => e.preventDefault()} @click=${(e: Event) => { e.stopPropagation(); this.askTo('install', tab); }}><kite-icon name="tab-new" size="18"></kite-icon></button>`}
      <button class="shield" data-panel="shield" aria-label="Shield: ${tab.blocked} blocked" @pointerdown=${(e: Event) => e.preventDefault()} @click=${(e: Event) => { e.stopPropagation(); this.editing = false; this.panel = this.panel === 'shield' ? null : 'shield'; }}><kite-icon name="shield-check" size="16"></kite-icon><span class="n">${tab.blocked}</span></button>
      <button class="star" aria-label=${saved ? 'Remove bookmark' : 'Bookmark this page'} aria-pressed=${String(saved)} @pointerdown=${(e: Event) => e.preventDefault()} @click=${(e: Event) => { e.stopPropagation(); this.toggleBookmark(tab); }}><kite-icon name="bookmark-add" size="18"></kite-icon></button></span>
      ${this.renderSuggestions(list)}
    </div>`;
  }

  private askTo(kind: AskKind, tab: Tab, name = '') {
    const host = hostOf(tab.url);
    this.panel = null;
    this.ask = { kind, host, name: name || (tab.title.length < 26 ? tab.title : host) };
  }

  private addressItems(tab: Tab): ContextEntry[] {
    return [
      { icon: 'back', label: 'Undo', action: 'undo', keys: 'Ctrl Z', disabled: true }, 'line',
      { icon: 'copy', label: 'Copy', action: 'copy-address', keys: 'Ctrl C' },
      { icon: 'broom', label: 'Copy clean link', action: 'copy-address' },
      { icon: 'note', label: 'Paste', action: 'edit-address', keys: 'Ctrl V' },
      { icon: 'forward', label: 'Paste and go', action: 'edit-address', keys: 'Ctrl Shift L' }, 'line',
      { icon: 'find', label: 'Select all', action: 'edit-address', keys: 'Ctrl A', disabled: tab.url === 'kite://newtab' },
      { icon: 'settings', label: 'Search settings', action: 'kite://settings#search' },
    ];
  }

  private pageItems(tab: Tab): ContextEntry[] {
    return [
      { icon: 'back', label: 'Back', action: 'back', keys: 'Alt ←', disabled: !this.model.canGo(tab.id, -1) },
      { icon: 'forward', label: 'Forward', action: 'forward', keys: 'Alt →', disabled: !this.model.canGo(tab.id, 1) },
      { icon: 'reload', label: 'Reload', action: 'reload', keys: 'Ctrl R' }, 'line',
      { icon: 'downloads', label: 'Save page as…', action: 'save', keys: 'Ctrl S' },
      { icon: 'printer', label: 'Print…', action: 'print', keys: 'Ctrl P' },
      { icon: 'camera', label: 'Take a screenshot', action: 'screenshot', keys: 'Ctrl Shift S' }, 'line',
      { icon: 'globe', label: 'Translate this page', action: 'translate' },
      { icon: 'eye-off', label: 'Block this element', action: 'block-here' },
      { icon: 'code', label: 'Inspect', action: 'devtools' },
    ];
  }

  private openContext(event: MouseEvent, items: ContextEntry[], frame?: DOMRect) {
    event.preventDefault();
    this.panel = null;
    this.pointed = frame ? { x: event.clientX / frame.width, y: event.clientY / frame.height } : null;
    this.context = { x: event.clientX + (frame?.x ?? 0), y: event.clientY + (frame?.y ?? 0), items };
  }

  private pointed: Place = null;
  private picker = new ElementPicker(() => this.requestUpdate());

  private frameOf(tab: Tab) {
    return this.renderRoot.querySelector<HTMLIFrameElement>(`iframe[data-site="${tab.id}"]`)?.contentWindow ?? null;
  }

  private blockElement(tab: Tab, place: Place) {
    this.panel = null;
    const page = this.frameOf(tab);
    if (!page) { this.notify('Kite’s own pages have nothing to block'); return; }
    this.picker.start(page, hostOf(tab.url), place);
    page.focus();
  }

  private watchFrame(event: Event, tab: Tab) {
    const frame = event.target as HTMLIFrameElement;
    const inside = frame.contentDocument;
    if (frame.contentWindow && this.picker.count(hostOf(tab.url))) this.picker.apply(frame.contentWindow, hostOf(tab.url));
    inside?.addEventListener('contextmenu', (e) => this.openContext(e, this.pageItems(tab), frame.getBoundingClientRect()));
    inside?.addEventListener('pointerdown', () => { this.context = null; });
  }

  private runContext(action: string | undefined, tab: Tab) {
    this.context = null;
    if (!action) return;
    if (action === 'back' || action === 'forward') { this.model.go(tab.id, action === 'back' ? -1 : 1); this.simulateLoad(tab.id); }
    else if (action === 'reload') { this.model.navigate(tab.id, tab.url, true); this.simulateLoad(tab.id); }
    else if (action === 'copy-address') { void navigator.clipboard?.writeText(tab.url).catch(() => undefined); this.notify('Link copied'); }
    else if (action === 'edit-address') this.editing = true;
    else if (action === 'block-here') this.blockElement(tab, this.pointed);
    else if (action === 'translate') this.notify('This page is already in your language');
    else this.menuAction(action);
  }

  private siteAction(action: string, tab: Tab) {
    if (action === 'certificate') this.askTo('certificate', tab);
    else if (action === 'shield') this.panel = 'shield';
    else this.menuAction('kite://settings#privacy');
  }

  private siteFrames = new Map<string, { opened: string; shown: string }>();

  private siteFrame(tab: Tab) {
    let frame = this.siteFrames.get(tab.id);
    if (!frame || frame.shown !== tab.url) {
      frame = { opened: tab.url, shown: tab.url };
      this.siteFrames.set(tab.id, frame);
    }
    return frame;
  }

  private onSitePage(source: MessageEventSource | null, path: string, title: string) {
    const frames = [...this.renderRoot.querySelectorAll<HTMLIFrameElement>('iframe[data-site]')];
    const tab = this.model.tabs.find((t) => t.id === frames.find((f) => f.contentWindow === source)?.dataset.site);
    if (!tab || !path.startsWith('/')) return;
    const url = new URL(path, SITE_URL).href;
    this.siteFrame(tab).shown = url;
    this.model.arrive(tab.id, url, title);
  }

  private pageKey(tab: Tab) { return tab.id + (tab.url.startsWith(SITE_URL) ? this.siteFrame(tab).opened : tab.url); }

  private pagesFor(tab: Tab) {
    const current = { key: this.pageKey(tab), tab };
    const last = this.lastPage;
    if (last && last.key !== current.key) {
      const switched = last.tab.id !== tab.id;
      this.entrance.set(current.key, switched ? 'switched' : 'navigated');
      if (switched && this.model.tabs.some((t) => t.id === last.tab.id)) {
        this.outgoing = last;
        clearTimeout(this.outgoingTimer);
        this.outgoingTimer = window.setTimeout(() => { this.outgoing = null; this.requestUpdate(); }, 320);
      }
    }
    this.lastPage = current;
    const pages = this.outgoing && this.outgoing.key !== current.key ? [this.outgoing, current] : [current];
    for (const key of [...this.entrance.keys()]) if (!pages.some((p) => p.key === key)) this.entrance.delete(key);
    return pages;
  }

  private shows(name: string) {
    return this.panel === name || (this.closingPanel === name && this.panel !== name);
  }

  private shownExtension() {
    if (this.panel?.startsWith('ext:')) return this.panel;
    return this.closingPanel?.startsWith('ext:') ? this.closingPanel : null;
  }

  protected willUpdate(changed: Map<string, unknown>) {
    if (!changed.has('panel')) return;
    const previous = changed.get('panel') as Panel | undefined;
    const motion = document.documentElement.dataset.motion;
    const still = motion === 'off' || motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!previous || previous === this.panel || still) return;
    this.closingPanel = previous;
    clearTimeout(this.closingTimer);
    this.closingTimer = window.setTimeout(() => { this.closingPanel = null; this.requestUpdate(); }, 200);
  }

  private markClosingPanels() {
    const tags: Array<[string, string]> = [['shield', 'kite-shield-panel'], ['vpn', 'kite-vpn-panel'], ['menu', 'kite-main-menu'], ['extensions', 'kite-extensions-panel'], ['downloads', 'kite-downloads-bubble'], ['workspaces', 'kite-workspaces-panel'], ['site', 'kite-site-card']];
    for (const [name, tag] of tags) this.renderRoot.querySelector(tag)?.toggleAttribute('closing', this.closingPanel === name && this.panel !== name);
    const ext = this.closingPanel?.startsWith('ext:') && !this.panel?.startsWith('ext:');
    this.renderRoot.querySelector('kite-extension-popup')?.toggleAttribute('closing', Boolean(ext));
  }

  protected updated(changed: Map<string, unknown>) {
    this.markClosingPanels();
    if (changed.has('editing') && this.editing) (this.renderRoot.querySelector('.omni input') as HTMLInputElement | null)?.focus();
  }

  private toggleBookmark(tab: Tab) {
    if (this.bookmarks.has(tab.url)) { this.bookmarks.removeUrl(tab.url); this.notify('Bookmark removed'); }
    else { this.bookmarks.add(tab.url, tab.title); this.notify(`Bookmarked ${tab.title}`); }
    this.requestUpdate();
  }


  private renderPage(tab: Tab) {
    const error = this.errorOf(tab);
    if (error) return html`<kite-error-page .kind=${error} .host=${hostOf(tab.url)} .url=${tab.url} @error-action=${(e: CustomEvent) => this.onError(String(e.detail), tab)}></kite-error-page>`;
    if (tab.url.startsWith('kite://file')) return html`<kite-file-preview .file=${this.files.get(tab.url)} .name=${tab.url.startsWith('kite://file/') ? fileNameOf(tab.url) : ''} @file-chosen=${(e: CustomEvent) => this.openFile(e.detail as File, tab)}></kite-file-preview>`;
    const page = this.isPrivate && tab.url === 'kite://newtab' ? 'private.html' : Object.entries(PAGES).find(([k]) => tab.url.startsWith(k))?.[1];
    if (page) return html`<iframe src=${page + (tab.url.includes('#') ? tab.url.slice(tab.url.indexOf('#')) : '')} title=${tab.title} @load=${(e: Event) => this.watchFrame(e, tab)}></iframe>`;
    if (tab.url.startsWith('kite://')) return html`<div class="article"><div class="col"><h1>${titleFor(tab.url)}</h1><p class="meta">This Kite page is coming soon.</p></div></div>`;
    if (tab.url.startsWith(SITE_URL)) {
      const { pathname, hash } = new URL(this.siteFrame(tab).opened);
      return html`<iframe src=${`site${pathname.endsWith('/') ? `${pathname}index.html` : pathname}${hash}`} data-site=${tab.id} title=${tab.title} @load=${(e: Event) => this.watchFrame(e, tab)}></iframe>`;
    }
    const host = hostOf(tab.url);
    const links = [['Cirrus, the highest clouds', 'cirrus-clouds'], ['Storm season', 'storm-season'], ['Reading a weather map', 'weather-maps']];
    return html`<div class="article"><div class="col">
      <p class="preview">The preview can’t load other people’s sites, so this is a sample page. <a href=${tab.url} target="_blank" rel="noopener noreferrer">Open ${host} in a new window</a></p>
      <span class="kicker">${host}</span><h1>${tab.title}</h1><span class="meta">6 min read</span><div class="hero"></div>
      <div class="related"><a href="#" @click=${(e: MouseEvent) => { e.preventDefault(); this.askTo('app', tab, 'Weather Desk'); }}>Open in the Weather Desk app</a></div>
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
      ${vertical ? html`<div class="side"><div class="tabrow">${this.renderTool('sidebar')}${this.renderWorkspaceButton()}</div>${strip}</div>` : nothing}
      <header class="chrome">
        ${vertical ? nothing : html`<div class="tabrow">${tools.includes('sidebar') ? nothing : this.renderTool('sidebar')}${this.renderWorkspaceButton()}${strip}${this.isPrivate ? html`<span class="pv"><kite-icon name="private" size="16"></kite-icon>Private</span>` : nothing}</div>`}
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
        ${this.bookmarksBarShown ? html`<kite-bookmarks-bar .store=${this.bookmarks} @bookmark-open=${(e: CustomEvent) => { const { url, background } = e.detail as { url: string; background: boolean }; if (background) { const t = m.open(url, { background: true, afterCurrent: true }); this.simulateLoad(t.id); } else this.go(url); }}></kite-bookmarks-bar>` : nothing}
        <div class="panel-anchor spaces-anchor">${this.shows('workspaces') ? html`<kite-workspaces-panel .model=${m} @menu-action=${(e: CustomEvent) => this.menuAction(e.detail)}></kite-workspaces-panel>` : nothing}</div>
        <div class="panel-anchor site-anchor">${this.shows('site') ? html`<kite-site-card .host=${hostOf(tab.url)} .secure=${!tab.url.startsWith('http://')} @site-action=${(e: CustomEvent) => this.siteAction(e.detail, tab)}></kite-site-card>` : nothing}</div>
        <div class="panel-anchor">
          ${this.shows('shield') ? html`<kite-shield-panel .host=${hostOf(tab.url)} .blocked=${tab.blocked} .hiddenParts=${this.picker.count(hostOf(tab.url))} @menu-action=${(e: CustomEvent) => this.menuAction(e.detail)}></kite-shield-panel>` : nothing}
          ${this.shows('vpn') ? html`<kite-vpn-panel .status=${this.vpn} @vpn-status=${(e: CustomEvent) => (this.vpn = e.detail)}></kite-vpn-panel>` : nothing}
          ${this.shows('menu') ? html`<kite-main-menu .containers=${this.containerList} .zoom=${this.zoomOf(tab.id)} .sidebar=${this.sidebarMode} .vpn=${this.vpn} .closed=${[...m.closed].reverse().map((c) => ({ title: c.tab.title, icon: c.tab.icon }))} @menu-action=${(e: CustomEvent) => this.menuAction(e.detail)}></kite-main-menu>` : nothing}
          ${this.shows('extensions') ? html`<kite-extensions-panel .items=${this.exts} .host=${hostOf(tab.url)} @menu-action=${(e: CustomEvent) => this.menuAction(e.detail)}></kite-extensions-panel>` : nothing}
          ${this.shownExtension() ? html`<kite-extension-popup .ext=${this.exts.find((x) => `ext:${x.id}` === this.shownExtension())} .host=${hostOf(tab.url)}></kite-extension-popup>` : nothing}
          ${this.shows('downloads') ? html`<kite-downloads-bubble @menu-action=${(e: CustomEvent) => this.menuAction(e.detail)}></kite-downloads-bubble>` : nothing}
        </div>
      </header>
      <div class="stage ${this.padOpen ? 'pad' : ''}"><main class="content" @contextmenu=${(e: MouseEvent) => { if (!e.defaultPrevented) this.openContext(e, this.pageItems(tab)); }}>
        ${this.ask ? html`<kite-ask .kind=${this.ask.kind} .host=${this.ask.host} .name=${this.ask.name} @ask-done=${(e: CustomEvent) => { this.ask = null; if (e.detail) this.notify(e.detail); }}></kite-ask>` : nothing}
        ${this.dropping ? html`<div class="dropzone">Drop to look inside</div>` : nothing}
        ${tab.loading || tab.progress < 1 && tab.progress > 0 ? html`<div class="comet" style="width:${Math.max(4, tab.progress * 100)}%;opacity:${tab.loading ? 1 : 0}"></div>` : nothing}
        ${this.wipe ? html`<div class="wipe"></div>` : nothing}
        ${repeat(pages, (p) => p.key, (p) => html`<div class="page ${p.key === this.outgoing?.key ? 'leaving' : this.entrance.get(p.key) ?? ''}" style=${this.zoomOf(p.tab.id) === 1 ? '' : `--zoom:${this.zoomOf(p.tab.id)}`}>${this.renderPage(p.tab)}</div>`)}
      </main>
      ${this.padOpen ? html`<aside class="padside" aria-label="Scratchpad"><div class="padhead"><kite-icon name="note" size="18"></kite-icon><span>Scratchpad</span><button class="tb" aria-label="Close scratchpad" @click=${() => (this.padOpen = false)}><kite-icon name="close" size="18"></kite-icon></button></div><kite-scratchpad ?temporary=${this.isPrivate}></kite-scratchpad></aside>` : nothing}</div>
      ${this.shooting ? html`<kite-screenshot .target=${this.renderRoot.querySelector('main.content') as HTMLElement | null} @screenshot-done=${(e: CustomEvent) => { this.shooting = false; if (e.detail) this.notify(e.detail); }}></kite-screenshot>` : nothing}
      ${this.context ? html`<kite-context-menu .items=${this.context.items} .x=${this.context.x} .y=${this.context.y} @context-done=${(e: CustomEvent) => this.runContext(e.detail as string | undefined, tab)}></kite-context-menu>` : nothing}
      ${this.toast ? html`<div class="toast" role="status">${this.toast}</div>` : nothing}`;
  }
}

customElements.define('kite-browser', KiteBrowser);
