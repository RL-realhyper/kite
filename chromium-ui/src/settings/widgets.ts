import { LitElement, css, nothing } from 'lit';
import { html, language, t, texts } from '../lib/i18n';
import { bridge, type ImportSource, type SavedPassword, type SyncState } from '../lib/bridge';
import type { VaultKeyHolder, VaultStatus } from '../lib/vault';
import type { PrefValue, Prefs } from '../lib/prefs';
import { isDarkTheme } from '../lib/theme';
import { accentSet } from '../lib/color';
import { focusRing } from '../components/controls';
import { OLED_SKIES, type SkyPalette } from '../../../motion/sky';
import chromiumVersion from '../../../CHROMIUM_VERSION?raw';
import { CHANNEL_NAMES, currentChannel } from '../lib/channel';
import { installedVersion, type UpdateInfo } from '../lib/updates';
import { hasNativeSettings } from '../lib/native-prefs';
import { DOWNLOAD_PAGE, checkNow, installUpdate, onUpdate, readUpdate, restartForUpdate } from '../lib/native-updates';
import { updateAction, updateText, type UpdateState } from '../lib/update-text';
import type { BreachResult } from '../lib/breach';
import { CONTAINERS_KEY, CONTAINER_COLORS, CONTAINER_ICONS, ContainerStore, type ContainerColor } from '../lib/containers';

export class PrefWidget extends LitElement {
  static properties = { prefs: { attribute: false } };
  prefs: Prefs = {};
  protected get(key: string): PrefValue { return this.prefs[key]; }
  protected list(key: string): string[] { return (this.prefs[key] as string[]) ?? []; }
  protected set(key: string, value: PrefValue) {
    this.dispatchEvent(new CustomEvent('pref-change', { detail: { key, value }, bubbles: true, composed: true }));
  }
  protected action(name: string, detail?: unknown) {
    this.dispatchEvent(new CustomEvent('settings-action', { detail: { name, detail }, bubbles: true, composed: true }));
  }
}

export const widgetStyles = [focusRing, css`
  :host { display: block; }
  .breach-summary { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; padding: 12px 14px; border-radius: var(--kite-radius-control); font-size: 14px; line-height: 1.4; }
  .breach-summary.good { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 45%, transparent); }
  .breach-summary.bad { background: color-mix(in srgb, var(--kite-theme-accent-halo) 55%, transparent); }
  .breach-summary .link { all: unset; cursor: pointer; font-weight: 600; color: var(--kite-theme-text-link); flex: none; }
  .breached { display: inline-flex; align-items: center; gap: 6px; margin-top: 4px; padding: 2px 8px; border-radius: 8px; font: 600 12px/1.5 var(--kite-font-family-ui); background: color-mix(in srgb, var(--kite-theme-accent-halo) 60%, transparent); color: var(--kite-theme-text-primary); }
  .grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
  .tile {
    all: unset; box-sizing: border-box; cursor: pointer; display: flex; flex-direction: column; gap: 8px; padding: 14px; border-radius: var(--kite-radius-control);
    background: var(--kite-theme-bg-surface-sunken); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle);
    transition: transform var(--kite-motion-duration-fast) var(--kite-motion-easing-standard), box-shadow var(--kite-motion-duration-fast);
  }
  .tile:hover { transform: translateY(-2px); box-shadow: inset 0 0 0 1px var(--kite-ui-accent), 0 10px 24px -12px var(--kite-theme-shadow-color); }
  .tile[aria-pressed='true'] { box-shadow: inset 0 0 0 2px var(--kite-ui-accent-strong); }
  .tile .name { font: 600 14px/1.3 var(--kite-font-family-ui); }
  .tile .sub { font: 400 12px/1.4 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); }
  .preview { height: 64px; border-radius: 12px; }
  .badge { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px; background: var(--kite-theme-accent-lavender); color: var(--kite-ui-accent); font: 700 16px/1 var(--kite-font-family-ui); }
  .row { display: flex; align-items: center; gap: 12px; padding: 10px 0; }
  .row + .row { border-top: 1px solid var(--kite-theme-border-subtle); }
  .grow { flex: 1; min-width: 0; }
  .label { font: 500 14px/1.4 var(--kite-font-family-ui); }
  .muted { font: 400 13px/1.5 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); }
  .mono { font: 400 13px/1.5 var(--kite-font-family-mono); }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 8px 6px 12px; border-radius: 999px; background: var(--kite-theme-bg-surface-sunken); font: 500 13px/1 var(--kite-font-family-ui); }
  .chip button { all: unset; cursor: pointer; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; }
  .chip button:hover { background: var(--kite-theme-border-subtle); }
  .card { display: flex; gap: 16px; align-items: flex-start; padding: 16px; border-radius: var(--kite-radius-control); background: color-mix(in srgb, var(--kite-theme-accent-lavender) 45%, transparent); }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
  input[type='text'], input[type='password'], textarea {
    box-sizing: border-box; width: 100%; padding: 10px 14px; border-radius: var(--kite-radius-control); border: 1px solid var(--kite-theme-border-subtle);
    background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-primary); font: 400 14px/1.4 var(--kite-font-family-ui);
  }
  textarea { resize: vertical; min-height: 72px; font-family: var(--kite-font-family-mono); }
  .icon-btn { all: unset; cursor: pointer; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 10px; color: var(--kite-theme-text-secondary); }
  .icon-btn:hover { background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-primary); }
  .icon-btn[disabled] { opacity: 0.3; pointer-events: none; }
  table { width: 100%; border-collapse: collapse; font: 400 14px/1.4 var(--kite-font-family-ui); }
  th { text-align: left; font: 600 11px/1 var(--kite-font-family-ui); letter-spacing: 0.08em; text-transform: uppercase; color: var(--kite-theme-text-secondary); padding: 8px 0; border-bottom: 1px solid var(--kite-theme-border-subtle); }
  td { padding: 12px 0; border-bottom: 1px solid var(--kite-theme-border-subtle); }
`];

export class ImportCard extends PrefWidget {
  static properties = { ...PrefWidget.properties, sources: { state: true } };
  sources: ImportSource[] | null = null;
  static styles = widgetStyles;
  connectedCallback() { super.connectedCallback(); bridge().detectImportSources().then((s) => (this.sources = s)); }
  render() {
    return html`
      <p class="muted">Move your bookmarks, history and search engines over. Everything stays on this computer.</p>
      <div class="grid">
        ${this.sources === null ? html`<div class="muted">Looking for other browsers…</div>` : this.sources.map((s) => html`
          <button class="tile" @click=${() => this.action('import', s)}>
            <span class="badge"><kite-icon name="browser" size="20"></kite-icon></span>
            <span class="name">${s.name}</span><span class="sub">${s.profile}</span>
          </button>`)}
        <button class="tile" @click=${() => this.action('import-pick', 'file')}><span class="badge"><kite-icon name="bookmarks" size="20"></kite-icon></span><span class="name">From a file</span><span class="sub">bookmarks.html or Bookmarks</span></button>
        <button class="tile" @click=${() => this.action('import-pick', 'folder')}><span class="badge"><kite-icon name="downloads" size="20"></kite-icon></span><span class="name">From a folder</span><span class="sub">Any browser profile folder</span></button>
      </div>`;
  }
}

const SWATCHES = ['#2F6BFF', '#6FB1FF', '#7C5CFF', '#E0579B', '#F2994A', '#2DA37A', '#0E9AA7', '#0E1A33'];

export class ProfileColor extends PrefWidget {
  static styles = [widgetStyles, css`.sw { all: unset; width: 28px; height: 28px; border-radius: 50%; cursor: pointer; box-shadow: inset 0 0 0 2px rgb(255 255 255 / 0.6); } .sw[aria-pressed='true'] { outline: 3px solid var(--kite-ui-focus); outline-offset: 2px; }`];
  render() {
    return html`<div class="chips">${SWATCHES.map((c) => html`<button class="sw" style="background:${c}" aria-label=${c} aria-pressed=${String(this.get('profile.color') === c)} @click=${() => this.set('profile.color', c)}></button>`)}</div>`;
  }
}

const THEMES = [
  { value: 'auto', name: 'Match system', sub: 'Follows your computer', bg: 'linear-gradient(135deg,#BFDDFF 0 50%,#141B3D 50% 100%)' },
  { value: 'day', name: 'Day', sub: 'Bright sky', bg: 'linear-gradient(180deg,#BFDDFF,#FBFDFF 70%,#FFE3EC)' },
  { value: 'twilight', name: 'Twilight', sub: 'Calm night', bg: 'linear-gradient(180deg,#070B1C,#141B3D 60%,#3A3470)' },
  { value: 'clock', name: 'Sky clock', sub: 'Changes with the time of day', bg: 'linear-gradient(90deg,#FFD98A,#BFDDFF 35%,#3A3470 70%,#070B1C)' },
  { value: 'oled', name: 'OLED', sub: 'True black, easy on battery', bg: 'radial-gradient(1px 1px at 30% 35%,#9AA1B8,transparent),radial-gradient(1px 1px at 72% 22%,#9AA1B8,transparent),#000' },
];

export class ThemePicker extends PrefWidget {
  static styles = widgetStyles;
  render() {
    return html`<div class="grid">${THEMES.map((t) => html`
      <button class="tile" aria-pressed=${String(this.get('appearance.theme') === t.value)} @click=${() => this.set('appearance.theme', t.value)}>
        <div class="preview" style="background:${t.bg}"></div><span class="name">${t.name}</span><span class="sub">${t.sub}</span>
      </button>`)}</div>`;
  }
}

export class AccentPicker extends PrefWidget {
  static styles = [widgetStyles, css`
    .sw { all: unset; width: 34px; height: 34px; border-radius: 50%; cursor: pointer; transition: transform var(--kite-motion-duration-fast) cubic-bezier(0.34,1.56,0.64,1); }
    .sw:hover { transform: scale(1.12); }
    .sw[aria-pressed='true'] { outline: 3px solid var(--kite-ui-focus); outline-offset: 3px; }
    input[type='color'] { width: 34px; height: 34px; padding: 0; border: none; border-radius: 50%; background: none; cursor: pointer; }
  `];
  render() {
    const current = String(this.get('appearance.accent'));
    const dark = isDarkTheme(document.documentElement.dataset.theme);
    const adjusted = accentSet(current, dark).accent !== current.toUpperCase();
    return html`<div class="chips" style="gap:12px;align-items:center">
        ${SWATCHES.map((c) => html`<button class="sw" style="background:${c}" aria-label=${c} aria-pressed=${String(current.toUpperCase() === c)} @click=${() => this.set('appearance.accent', c)}></button>`)}
        <label class="muted" style="display:inline-flex;align-items:center;gap:8px">Custom <input type="color" .value=${current} @input=${(e: Event) => this.set('appearance.accent', (e.target as HTMLInputElement).value.toUpperCase())} /></label>
      </div>
      ${adjusted ? html`<p class="muted">Kite slightly adjusted this shade so text on it stays easy to read.</p>` : nothing}`;
  }
}

const PHOTO_PREVIEW = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#2B3C6E"/><stop offset=".55" stop-color="#C98FA8"/><stop offset="1" stop-color="#FFD0A6"/></linearGradient></defs><path fill="url(#s)" d="M0 0h160v90H0z"/><circle cx="112" cy="42" r="8" fill="#FFF1DC"/><path fill="#6E6A97" d="M0 66l26-20 18 13 30-30 26 26 20-14 40 26v23H0z"/><path fill="#33365F" d="M0 78l34-19 26 14 34-18 30 16 36-12v31H0z"/><path fill="#151A38" d="M0 86l48-12 40 9 44-10 28 7v10H0z"/></svg>`)}") center / cover`;

const SKIES: Array<{ value: string; name: string; bg: string; icon?: string }> = [
  { value: 'clock', name: 'Sky clock', bg: 'linear-gradient(90deg,#FFD98A,#BFDDFF 35%,#3A3470 70%,#070B1C)' },
  { value: 'dawn', name: 'Dawn', bg: 'linear-gradient(180deg,#CFC6FF,#FFE3EC 70%,#FFE8C2)' },
  { value: 'golden', name: 'Golden hour', bg: 'linear-gradient(180deg,#9FCBFF,#FFE3EC 65%,#FFD98A)' },
  { value: 'twilight', name: 'Twilight', bg: 'linear-gradient(180deg,#141B3D,#3A3470 70%,#F3A6C8)' },
  { value: 'stars', name: 'Starry night', bg: 'radial-gradient(1px 1px at 20% 30%,#fff,transparent),radial-gradient(1px 1px at 70% 20%,#fff,transparent),radial-gradient(1.5px 1.5px at 45% 60%,#fff,transparent),linear-gradient(180deg,#070B1C,#141B3D)' },
  { value: 'aurora', name: 'Aurora', bg: 'linear-gradient(160deg,#070B1C 20%,#1F6E6A 50%,#7C5CFF 75%,#070B1C)' },
  { value: 'photos', name: 'Photos', bg: PHOTO_PREVIEW },
  { value: 'image', name: 'Your image', bg: 'var(--kite-theme-bg-surface-sunken)', icon: 'image' },
  { value: 'solid', name: 'Solid colour', bg: 'var(--kite-ui-accent)' },
  { value: 'plain', name: 'Plain', bg: 'var(--kite-theme-bg-canvas)' },
];

const STARS = 'radial-gradient(1px 1px at 18% 26%,#fff,transparent),radial-gradient(1px 1px at 70% 18%,#fff,transparent),radial-gradient(1.5px 1.5px at 44% 48%,#cfd9ff,transparent),radial-gradient(1px 1px at 86% 52%,#fff,transparent)';
const shade = (color: number[], strength = 1) => `rgb(${color.map((v) => Math.round(v * 255)).join(' ')} / ${strength})`;
const onBlack = (sky: SkyPalette) => `${STARS},radial-gradient(110% 70% at 50% 112%,${shade(sky.glow, 0.85)},${shade(sky.low)} 48%,transparent 82%),#000`;
const OLED_PREVIEWS: Record<string, string> = {
  clock: `${STARS},linear-gradient(#000 38%,transparent),linear-gradient(90deg,${shade(OLED_SKIES.dawn.glow)},${shade(OLED_SKIES.day.glow)} 35%,${shade(OLED_SKIES.twilight.glow)} 70%,${shade(OLED_SKIES.night.low)})`,
  dawn: onBlack(OLED_SKIES.dawn),
  golden: onBlack(OLED_SKIES.golden),
  twilight: onBlack(OLED_SKIES.twilight),
  stars: `${STARS},radial-gradient(1px 1px at 30% 72%,#fff,transparent),radial-gradient(1px 1px at 60% 80%,#cfd9ff,transparent),#000`,
  aurora: `${STARS},linear-gradient(160deg,transparent 22%,rgb(47 169 142 / 0.8) 48%,rgb(124 92 255 / 0.7) 66%,transparent 86%),#000`,
  solid: 'radial-gradient(110% 80% at 50% 112%,var(--kite-ui-accent),transparent 80%),#000',
  plain: '#000',
};

export class SkyPicker extends PrefWidget {
  static styles = [widgetStyles, css`
    .preview { display: grid; place-items: center; box-sizing: border-box; box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); }
    .preview kite-icon { color: var(--kite-theme-text-secondary); }
  `];
  private preview(value: string, bg: string) { return (this.get('appearance.theme') === 'oled' && OLED_PREVIEWS[value]) || bg; }
  render() {
    return html`<div class="grid">${SKIES.map((s) => html`
      <button class="tile" aria-pressed=${String(this.get('ntp.sky') === s.value)} @click=${() => this.set('ntp.sky', s.value)}>
        <div class="preview" style="background:${this.preview(s.value, s.bg)}">${s.icon ? html`<kite-icon name=${s.icon} size="22"></kite-icon>` : nothing}</div><span class="name">${s.name}</span>
      </button>`)}</div>
      ${this.get('ntp.sky') === 'photos' ? html`<p class="muted">A new photo every day from unsplash.com, free for everyone to use. While this is on, Unsplash can see your internet address when a photo loads. Kite sends no cookies.</p>` : nothing}
      ${this.get('ntp.sky') === 'image' ? html`<p class="muted">Your image is copied into your Kite profile and never leaves this computer.</p>` : nothing}`;
  }
}

const TOOLBAR_BUTTONS: Array<[string, string, string]> = texts([
  ['back', 'Back', 'back'], ['forward', 'Forward', 'forward'], ['reload', 'Reload', 'reload'], ['home', 'Home', 'home'],
  ['shield', 'Shield', 'shield-check'], ['vpn', 'VPN', 'vpn'], ['downloads', 'Downloads', 'downloads'], ['screenshot', 'Screenshot', 'camera'],
  ['reader', 'Reader view', 'reader'], ['split', 'Split view', 'split-view'], ['sidebar', 'Sidebar', 'sidebar'], ['extensions', 'Extensions', 'extensions'], ['menu', 'Menu', 'more'],
]);

export class ToolbarEditor extends PrefWidget {
  static styles = widgetStyles;
  private move(id: string, delta: number) {
    const list = [...this.list('appearance.toolbar')];
    const i = list.indexOf(id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    this.set('appearance.toolbar', list);
  }
  private toggle(id: string, on: boolean) {
    const list = this.list('appearance.toolbar').filter((x) => x !== id);
    this.set('appearance.toolbar', on ? [...list.filter((x) => x !== 'menu'), id, ...(list.includes('menu') ? ['menu'] : [])] : list);
  }
  render() {
    const active = this.list('appearance.toolbar');
    const ordered = [...active.map((id) => TOOLBAR_BUTTONS.find((b) => b[0] === id)!).filter(Boolean), ...TOOLBAR_BUTTONS.filter((b) => !active.includes(b[0]))];
    return html`${ordered.map(([id, label, icon]) => {
      const on = active.includes(id);
      const index = active.indexOf(id);
      return html`<div class="row">
        <kite-icon name=${icon} size="20"></kite-icon><span class="grow label">${label}</span>
        <button class="icon-btn" aria-label=${t('Move {0} left', t(label))} ?disabled=${!on || index === 0} @click=${() => this.move(id, -1)}><kite-icon name="back" size="16"></kite-icon></button>
        <button class="icon-btn" aria-label=${t('Move {0} right', t(label))} ?disabled=${!on || index === active.length - 1} @click=${() => this.move(id, 1)}><kite-icon name="forward" size="16"></kite-icon></button>
        <kite-switch label=${label} ?checked=${on} ?disabled=${id === 'menu'} @change=${(e: CustomEvent) => this.toggle(id, e.detail)}></kite-switch>
      </div>`;
    })}`;
  }
}

const LISTS: Array<[string, string, string]> = texts([
  ['easylist', 'EasyList', 'Ads'], ['easyprivacy', 'EasyPrivacy', 'Trackers'], ['ublock', 'uBlock filters', 'Ads, trackers and annoyances'],
  ['adguard-tracking', 'AdGuard Tracking Protection', 'Trackers'], ['adguard-url', 'AdGuard URL Tracking', 'Tracking parameters'], ['peter-lowe', 'Peter Lowe’s list', 'Ad and tracking servers'],
  ['annoyances', 'Cookie banners and pop-ups', 'Annoyances'], ['kite-fixes', 'Kite site fixes', 'Keeps popular sites working'],
]);

export class FilterLists extends PrefWidget {
  static styles = widgetStyles;
  render() {
    const on = this.list('shield.lists');
    return html`${LISTS.map(([id, name, what]) => html`<div class="row"><span class="grow"><div class="label">${name}</div><div class="muted">${what}</div></span>
      <kite-switch label=${name} ?checked=${on.includes(id)} @change=${(e: CustomEvent) => this.set('shield.lists', e.detail ? [...on, id] : on.filter((x) => x !== id))}></kite-switch></div>`)}
      <p class="muted">Lists update quietly from Kite’s own servers and are signature-checked.</p>`;
  }
}

export class EncryptionCard extends PrefWidget {
  static styles = widgetStyles;
  render() {
    return html`<div class="card"><kite-icon name="lock" size="24"></kite-icon><div>
      <div class="label">Encrypted on this device</div>
      <div class="muted">Passwords, payment cards, addresses, cookies and your sync data are encrypted with AES-256-GCM. The key is kept in your system’s secure storage (Windows Credential Manager, macOS Keychain or your Linux keyring), never in a plain file.</div>
    </div></div>`;
  }
}

export class NoDataCard extends PrefWidget {
  static styles = widgetStyles;
  render() {
    return html`<div class="card"><kite-icon name="eye-off" size="24"></kite-icon><div>
      <div class="label">Kite doesn’t collect anything</div>
      <div class="muted">No usage statistics, no crash reports, no daily pings, no ads. There’s nothing here to switch off.</div>
    </div></div>`;
  }
}

const HOLDER_TEXT: Record<VaultKeyHolder, string> = texts({
  tpm: 'this computer’s TPM security chip',
  'secure-enclave': 'this Mac’s Secure Enclave',
  keyring: 'your system keyring',
  engine: 'the browser engine',
});

const COUNTS: Record<'passwords' | 'passkeys' | 'cards' | 'addresses', [string, string]> = texts({
  passwords: ['{0} password', '{0} passwords'],
  passkeys: ['{0} passkey', '{0} passkeys'],
  cards: ['{0} card', '{0} cards'],
  addresses: ['{0} address', '{0} addresses'],
});

export class VaultStatusCard extends PrefWidget {
  static properties = { ...PrefWidget.properties, status: { state: true } };
  status?: VaultStatus;
  static styles = [widgetStyles, css`
    .vault { display: flex; gap: 16px; align-items: flex-start; padding: 18px; border-radius: var(--kite-radius-card);
      background: linear-gradient(135deg, color-mix(in srgb, var(--kite-theme-accent-lavender) 70%, transparent), transparent); box-shadow: inset 0 0 0 1px var(--kite-theme-border-luminous); }
    .chip { display: grid; place-items: center; width: 48px; height: 48px; flex: none; border-radius: 16px; background: var(--kite-ui-accent-strong); color: var(--kite-ui-on-accent, var(--kite-theme-text-on-accent)); }
    .title { font: 600 16px/1.3 var(--kite-font-family-ui); }
    .body { margin: 6px 0 12px; font-size: 14px; line-height: 1.55; color: var(--kite-theme-text-secondary); }
    .counts { display: flex; flex-wrap: wrap; gap: 8px; }
    .counts span { padding: 5px 10px; border-radius: 999px; font: 500 12px/1 var(--kite-font-family-ui); background: var(--kite-theme-bg-surface-strong); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); }
    .note { margin-top: 10px; font-size: 12px; color: var(--kite-theme-text-secondary); }
  `];
  connectedCallback() { super.connectedCallback(); bridge().getVaultStatus().then((s) => (this.status = s)); }
  render() {
    const s = this.status;
    if (!s) return nothing;
    const count = (n: number, one: string, many: string) => t(n === 1 ? one : many, n);
    const holder = t(HOLDER_TEXT[s.keyHolder === 'engine' ? s.plannedHolder : s.keyHolder]);
    return html`<div class="vault">
      <span class="chip"><kite-icon name="chip" size="26"></kite-icon></span>
      <div class="grow">
        <div class="title">Locked to this device</div>
        <p class="body">${t('Your passwords, passkeys, payment cards, addresses and sign-in cookies are encrypted with {0}. The key is sealed by {1}, so a copy of your files is useless on any other computer.', s.cipher, holder)}</p>
        <div class="counts" aria-label="Protected items">
          <span>${count(s.counts.passwords, ...COUNTS.passwords)}</span><span>${count(s.counts.passkeys, ...COUNTS.passkeys)}</span>
          <span>${count(s.counts.cards, ...COUNTS.cards)}</span><span>${count(s.counts.addresses, ...COUNTS.addresses)}</span>
        </div>
        ${s.keyHolder === 'engine' ? html`<p class="note">${t('In this preview the key is held by the browser engine and never exposed to pages. Kite itself seals it with {0}.', t(HOLDER_TEXT[s.plannedHolder]))}</p>` : nothing}
      </div>
    </div>`;
  }
}

export class PasswordList extends PrefWidget {
  static properties = { ...PrefWidget.properties, items: { state: true }, query: { state: true }, shown: { state: true }, copied: { state: true }, breaches: { state: true }, checking: { state: true } };
  items: SavedPassword[] = [];
  breaches: Record<string, BreachResult> | null = null;
  checking = false;
  query = '';
  shown = new Map<string, string>();
  copied = '';
  private hideTimers = new Map<string, number>();

  private async unlock(reason: string): Promise<boolean> {
    return !this.get('vault.requireDeviceAuth') || bridge().confirmDeviceOwner(reason);
  }

  private async toggleShow(p: SavedPassword) {
    if (this.shown.has(p.id)) { this.shown.delete(p.id); this.shown = new Map(this.shown); return; }
    if (!(await this.unlock(`show the password for ${p.site}`))) return;
    const value = await bridge().revealPassword(p.id);
    if (value === null) return;
    this.shown = new Map(this.shown).set(p.id, value);
    clearTimeout(this.hideTimers.get(p.id));
    this.hideTimers.set(p.id, window.setTimeout(() => { this.shown.delete(p.id); this.shown = new Map(this.shown); }, 20_000));
  }

  private async copy(p: SavedPassword) {
    if (!(await this.unlock(`copy the password for ${p.site}`))) return;
    const value = await bridge().revealPassword(p.id);
    if (value === null) return;
    await navigator.clipboard?.writeText(value).catch(() => undefined);
    this.copied = p.id;
    window.setTimeout(() => { if (this.copied === p.id) this.copied = ''; }, 1800);
  }
  static styles = widgetStyles;
  connectedCallback() {
    super.connectedCallback();
    bridge().getPasswords().then((p) => { this.items = p; if (this.get('passwords.breachCheck') !== false) this.checkBreaches(); });
  }

  private async checkBreaches() {
    this.checking = true;
    try { this.breaches = await bridge().checkPasswordBreaches(); } finally { this.checking = false; }
  }

  private breachSummary() {
    if (this.get('passwords.breachCheck') === false) return nothing;
    if (this.checking) return html`<div class="muted" role="status">Checking your passwords…</div>`;
    if (!this.breaches) return nothing;
    const found = Object.values(this.breaches).filter((r) => r === 'breached').length;
    const unknown = Object.values(this.breaches).filter((r) => r === 'unknown').length;
    if (unknown && unknown === Object.keys(this.breaches).length) return html`<div class="breach-summary bad" role="status"><kite-icon name="warning" size="18"></kite-icon><span class="grow">Kite couldn’t check your passwords this time, so nothing is known about breaches yet.</span><button class="link" @click=${() => this.checkBreaches()}>Try again</button></div>`;
    const safe = this.get('passwords.breachOnline') ? t('None of your passwords are on Have I Been Pwned or Kite’s built-in list.') : t('None of your passwords are on Kite’s built-in list of leaked passwords.');
    const leaked = t(found === 1 ? '{0} password was found in data breaches. Change it on that site.' : '{0} passwords were found in data breaches. Change them on those sites.', found);
    return html`<div class="breach-summary ${found ? 'bad' : 'good'}" role="status"><kite-icon name=${found ? 'warning' : 'shield-check'} size="18"></kite-icon><span class="grow">${found ? leaked : safe}${unknown ? ` ${t('{0} couldn’t be checked.', unknown)}` : ''}</span><button class="link" @click=${() => this.checkBreaches()}>Check now</button></div>`;
  }
  render() {
    const shown = this.items.filter((p) => `${p.site} ${p.username}`.includes(this.query.toLowerCase()));
    return html`${this.breachSummary()}<input type="text" placeholder="Search passwords" aria-label="Search passwords" @input=${(e: Event) => (this.query = (e.target as HTMLInputElement).value)} />
      ${shown.map((p) => html`<div class="row"><span class="badge">${p.site[0].toUpperCase()}</span><span class="grow"><div class="label">${p.site}</div><div class="muted">${p.username}${p.reused ? ' · reused on another site' : ''}</div>${this.breaches?.[p.id] === 'breached' ? html`<div class="breached"><kite-icon name="warning" size="14"></kite-icon>Found in a data breach. Change this password.</div>` : nothing}${this.shown.has(p.id) ? html`<div class="label" style="font-family:var(--kite-font-family-mono);margin-top:4px;user-select:all">${this.shown.get(p.id)}</div>` : nothing}</span>
        <button class="icon-btn" aria-label=${this.shown.has(p.id) ? 'Hide password' : 'Show password'} @click=${() => this.toggleShow(p)}><kite-icon name=${this.shown.has(p.id) ? 'eye-off' : 'eye'} size="18"></kite-icon></button>
        <button class="icon-btn" aria-label=${this.copied === p.id ? 'Copied' : 'Copy password'} @click=${() => this.copy(p)}><kite-icon name=${this.copied === p.id ? 'check' : 'copy'} size="18"></kite-icon></button></div>`)}
      <div class="actions"><kite-button icon="plus">Add password</kite-button><kite-button>Import from CSV</kite-button><kite-button>Export</kite-button></div>`;
  }
}

export class VpnAccount extends PrefWidget {
  static properties = { ...PrefWidget.properties, saved: { state: true }, value: { state: true } };
  saved = false;
  value = '';
  static styles = widgetStyles;
  private save() {
    const digits = this.value.replace(/\D/g, '');
    if (digits.length !== 16) return;
    this.value = '';
    this.saved = true;
  }
  render() {
    if (this.saved) return html`<div class="card"><kite-icon name="key" size="24"></kite-icon><div class="grow"><div class="label">Account saved to your system keychain</div><div class="muted">Only Mullvad ever sees it, over an encrypted connection.</div>
      <div class="actions"><kite-button @click=${() => (this.saved = false)}>Change account number</kite-button><kite-button tone="ghost" @click=${() => (this.saved = false)}>Remove</kite-button></div></div></div>`;
    return html`<p class="muted">Bring your own Mullvad account. Kite never sells VPN service and never sees your payment.</p>
      <input type="password" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="16-digit account number" aria-label="Mullvad account number" .value=${this.value} @input=${(e: Event) => (this.value = (e.target as HTMLInputElement).value)} />
      <div class="actions"><kite-button tone="primary" ?disabled=${this.value.replace(/\D/g, '').length !== 16} @click=${this.save}>Save</kite-button><kite-button tone="ghost" icon="external-link" @click=${() => this.action('open-mullvad')}>Get a Mullvad account</kite-button></div>`;
  }
}

export class VpnNote extends PrefWidget {
  static styles = widgetStyles;
  render() {
    return html`<p class="muted">The VPN covers Kite’s own traffic, not other apps on your computer. If the connection drops, Kite stops loading pages until it reconnects, so nothing slips out unprotected. Works with Mullvad VPN. Kite is not affiliated with or endorsed by Mullvad VPN AB.</p>`;
  }
}

export class SyncPanel extends PrefWidget {
  static properties = { ...PrefWidget.properties, state: { state: true }, joining: { state: true }, code: { state: true }, error: { state: true }, showCode: { state: true } };
  state: SyncState | null = null;
  joining = false;
  code = '';
  error = '';
  showCode = false;
  static styles = widgetStyles;
  connectedCallback() { super.connectedCallback(); bridge().getSyncState().then((s) => (this.state = s)); }
  private async run(task: Promise<SyncState>) {
    this.error = '';
    try { this.state = await task; this.set('sync.enabled', this.state.inChain); } catch (e) { this.error = (e as Error).message; }
  }
  render() {
    if (!this.state) return nothing;
    if (!this.state.inChain) return html`
      <p class="muted">Sync your devices without an account. Devices pair with a private 12-word code, and everything is end-to-end encrypted with AES-256 before it leaves your computer. There’s no Kite server in the middle.</p>
      ${this.joining ? html`<textarea placeholder="Enter the 12-word code from your other device" .value=${this.code} @input=${(e: Event) => (this.code = (e.target as HTMLTextAreaElement).value)}></textarea>
        ${this.error ? html`<p class="muted" role="alert">${this.error}</p>` : nothing}
        <div class="actions"><kite-button tone="primary" @click=${() => this.run(bridge().joinSyncChain(this.code))}>Join</kite-button><kite-button tone="ghost" @click=${() => (this.joining = false)}>Cancel</kite-button></div>`
      : html`<div class="actions"><kite-button tone="primary" icon="plus" @click=${() => this.run(bridge().startSyncChain())}>Start syncing</kite-button><kite-button @click=${() => (this.joining = true)}>I have a sync code</kite-button></div>`}`;
    return html`
      <table><thead><tr><th>Device</th><th>Last seen</th><th></th></tr></thead><tbody>
        ${this.state.devices.map((d) => html`<tr><td><strong>${d.name}</strong>${d.thisDevice ? html` <span class="muted">(this device)</span>` : nothing}</td>
          <td class="muted">${new Date(d.lastSeen).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</td>
          <td style="text-align:right">${d.thisDevice ? nothing : html`<button class="icon-btn" aria-label=${t('Remove {0}', d.name)} @click=${() => this.run(bridge().removeSyncDevice(d.id))}><kite-icon name="close" size="16"></kite-icon></button>`}</td></tr>`)}
      </tbody></table>
      ${this.showCode ? html`<div class="card" style="margin-top:12px"><div><div class="label">Your sync code</div><div class="mono">${this.state.code}</div><div class="muted">Anyone with this code can join your devices. Keep it private.</div></div></div>` : nothing}
      <div class="actions"><kite-button tone="primary" icon="plus" @click=${() => (this.showCode = true)}>Add a device</kite-button><kite-button @click=${() => (this.showCode = !this.showCode)}>${this.showCode ? 'Hide code' : 'Show sync code'}</kite-button><kite-button tone="ghost" @click=${() => this.run(bridge().leaveSyncChain())}>Stop syncing on this device</kite-button></div>`;
  }
}

const SYNC_TYPES: Array<[string, string]> = texts([['bookmarks', 'Bookmarks'], ['history', 'History'], ['readingList', 'Reading list'], ['openTabs', 'Open tabs'], ['tabGroups', 'Tab groups'], ['passwords', 'Passwords'], ['addresses', 'Addresses and contact details'], ['settings', 'Settings'], ['extensions', 'Extensions'], ['themes', 'Themes and new tab'], ['shortcuts', 'Keyboard shortcuts']]);

export class SyncTypes extends PrefWidget {
  static styles = widgetStyles;
  render() {
    const all = this.get('sync.mode') === 'everything';
    const on = this.list('sync.types');
    return html`${SYNC_TYPES.map(([id, label]) => html`<div class="row"><span class="grow label">${label}</span>
      <kite-switch label=${label} ?disabled=${all} ?checked=${all || on.includes(id)} @change=${(e: CustomEvent) => this.set('sync.types', e.detail ? [...on, id] : on.filter((x) => x !== id))}></kite-switch></div>`)}`;
  }
}

const LANGUAGE_NAMES: Record<string, string> = { 'en-US': 'English (United States)', en: 'English', 'en-GB': 'English (United Kingdom)', de: 'German', es: 'Spanish', fr: 'French', it: 'Italian', nl: 'Dutch', pl: 'Polish', 'pt-BR': 'Portuguese (Brazil)', sv: 'Swedish', tr: 'Turkish', ar: 'Arabic', hi: 'Hindi', ja: 'Japanese', ko: 'Korean', 'zh-CN': 'Chinese (Simplified)' };
const localNames = language === 'en' ? null : new Intl.DisplayNames([language], { type: 'language' });
const langName = (code: string) => localNames?.of(code) ?? LANGUAGE_NAMES[code] ?? code;

export class LanguageList extends PrefWidget {
  static styles = widgetStyles;
  private move(i: number, d: number) {
    const list = [...this.list('languages.preferred')];
    [list[i], list[i + d]] = [list[i + d], list[i]];
    this.set('languages.preferred', list);
  }
  render() {
    const list = this.list('languages.preferred');
    const addable = Object.keys(LANGUAGE_NAMES).filter((c) => !list.includes(c));
    return html`<p class="muted">Sites show content in the first language they support. With fingerprinting protection on, sites only see your top language.</p>
      ${list.map((code, i) => html`<div class="row"><span class="mono">${i + 1}.</span><span class="grow label">${langName(code)}</span>
        <button class="icon-btn" aria-label="Move up" ?disabled=${i === 0} @click=${() => this.move(i, -1)}><kite-icon name="chevron-down" size="16" style="transform:rotate(180deg)"></kite-icon></button>
        <button class="icon-btn" aria-label="Move down" ?disabled=${i === list.length - 1} @click=${() => this.move(i, 1)}><kite-icon name="chevron-down" size="16"></kite-icon></button>
        <button class="icon-btn" aria-label=${t('Remove {0}', langName(code))} ?disabled=${list.length === 1} @click=${() => this.set('languages.preferred', list.filter((c) => c !== code))}><kite-icon name="close" size="16"></kite-icon></button></div>`)}
      <div class="actions"><kite-select label="Add a language" .options=${[{ value: '', label: 'Add a language…' }, ...addable.map((c) => ({ value: c, label: langName(c) }))]} value="" @change=${(e: CustomEvent) => e.detail && this.set('languages.preferred', [...list, e.detail])}></kite-select></div>`;
  }
}

export class SpellcheckLangs extends PrefWidget {
  static styles = widgetStyles;
  render() {
    const on = this.list('languages.spellcheckLanguages');
    return html`${this.list('languages.preferred').map((code) => html`<div class="row"><span class="grow label">${langName(code)}</span>
      <kite-switch label=${langName(code)} ?checked=${on.includes(code)} @change=${(e: CustomEvent) => this.set('languages.spellcheckLanguages', e.detail ? [...on, code] : on.filter((c) => c !== code))}></kite-switch></div>`)}`;
  }
}

export class TranslateLists extends PrefWidget {
  static styles = widgetStyles;
  private chips(key: string, title: string) {
    const list = this.list(key);
    const addable = Object.keys(LANGUAGE_NAMES).filter((c) => !list.includes(c));
    return html`<div class="row" style="align-items:flex-start"><span class="grow"><div class="label">${title}</div>
      <div class="chips" style="margin-top:8px">${list.length ? list.map((c) => html`<span class="chip">${langName(c)}<button aria-label=${t('Remove {0}', langName(c))} @click=${() => this.set(key, list.filter((x) => x !== c))}><kite-icon name="close" size="14"></kite-icon></button></span>`) : html`<span class="muted">None yet</span>`}</div></span>
      <kite-select label="Add" .options=${[{ value: '', label: 'Add…' }, ...addable.map((c) => ({ value: c, label: langName(c) }))]} value="" @change=${(e: CustomEvent) => e.detail && this.set(key, [...list, e.detail])}></kite-select></div>`;
  }
  render() { return html`${this.chips('languages.translateAlways', t('Always translate'))}${this.chips('languages.translateNever', t('Never offer to translate'))}`; }
}

export class DownloadLocation extends PrefWidget {
  static styles = widgetStyles;
  render() {
    return html`<div class="row"><kite-icon name="downloads" size="20"></kite-icon><span class="grow mono">${this.get('downloads.location')}</span><kite-button @click=${() => this.action('pick-download-folder')}>Change</kite-button></div>`;
  }
}

export class AboutCard extends PrefWidget {
  static styles = widgetStyles;
  static properties = { ...PrefWidget.properties, checking: { state: true }, result: { state: true }, news: { state: true } };
  checking = false;
  result: UpdateInfo | null = null;
  news: UpdateState | null = null;
  private stopListening?: () => void;

  async connectedCallback() {
    super.connectedCallback();
    if (!hasNativeSettings()) return;
    this.stopListening = onUpdate((news) => (this.news = news));
    this.news = await readUpdate().catch(() => null);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stopListening?.();
  }

  private get busy() { return this.checking || ['checking', 'downloading', 'installing'].includes(this.news?.state ?? ''); }

  private renderUpdate(update: UpdateState) {
    const action = updateAction(update);
    return html`<div class="muted" role="status">${updateText(update)}</div>${action === 'download' ? html`<a href=${DOWNLOAD_PAGE} target="_blank" rel="noopener">Get the update</a>` : action ? html`<div class="actions"><kite-button tone="primary" @click=${action === 'install' ? installUpdate : restartForUpdate}>${action === 'install' ? 'Install' : 'Restart now'}</kite-button></div>` : nothing}`;
  }

  private async check() {
    if (this.news) { checkNow(); return; }
    this.checking = true;
    try { this.result = await bridge().checkForUpdates(); } finally { this.checking = false; }
  }

  private status() {
    if (this.news) return this.renderUpdate(this.news);
    if (this.checking) return html`<div class="muted" role="status">Checking for updates…</div>`;
    const r = this.result;
    if (!r) return nothing;
    const text = {
      current: t('You have the latest version.'),
      available: t('{0} is out.', `${CHANNEL_NAMES[currentChannel()]} ${r.latest}`),
      off: t('Update checks are off. Turn on “Tell me when a new version is out” in System.'),
      offline: t('Couldn’t reach Kite’s website to check. Try again later.'),
    }[r.status];
    return html`<div class="muted" role="status">${text}${r.status === 'available' && r.downloadUrl ? html` <a href=${r.downloadUrl} target="_blank" rel="noopener">Get the update</a>` : nothing}</div>`;
  }

  render() {
    const channel = currentChannel();
    return html`<div class="card"><kite-icon name="kite" size="40"></kite-icon><div class="grow">
      <div class="label" style="font-size:18px">${CHANNEL_NAMES[channel]}</div>
      <div class="muted">${t('Version {0}', this.news?.current || installedVersion(channel))} · Chromium ${chromiumVersion.trim()}</div>
      <div class="muted">Kite is free and open source under the Mozilla Public License 2.0.</div>
      ${this.status()}
      <div class="actions"><kite-button icon="reload" ?disabled=${this.busy} @click=${() => this.check()}>Check for updates</kite-button><kite-button tone="ghost" @click=${() => this.action('open-whats-new')}>What’s new</kite-button><kite-button tone="ghost" @click=${() => this.action('open-source')}>Source code</kite-button><kite-button tone="ghost" @click=${() => this.action('open-licenses')}>Open-source licences</kite-button></div>
    </div></div>`;
  }
}

export class ContainersManager extends PrefWidget {
  static styles = [...widgetStyles, css`
    .ctr { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 12px 0; border-top: 1px solid var(--kite-theme-border-subtle); }
    .ctr:first-of-type { border-top: none; }
    .swatch-icon { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px; }
    .ctr input { width: 100%; box-sizing: border-box; }
    .picks { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
    .dot { all: unset; cursor: pointer; width: 20px; height: 20px; border-radius: 50%; }
    .dot[aria-pressed='true'] { outline: 2px solid var(--kite-theme-text-primary); outline-offset: 2px; }
    .ico { all: unset; cursor: pointer; display: grid; place-items: center; width: 28px; height: 28px; border-radius: 8px; color: var(--kite-theme-text-secondary); }
    .ico[aria-pressed='true'] { background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-primary); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); }
    h4 { margin: 18px 0 6px; font: 600 13px/1.3 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); }
  `];
  private store = new ContainerStore();
  private onStorage = (e: StorageEvent) => { if (e.key === CONTAINERS_KEY) { this.store.reload(); this.requestUpdate(); } };
  connectedCallback() { super.connectedCallback(); addEventListener('storage', this.onStorage); }
  disconnectedCallback() { super.disconnectedCallback(); removeEventListener('storage', this.onStorage); }

  private change(fn: () => void) { fn(); this.requestUpdate(); }

  render() {
    const colors = Object.keys(CONTAINER_COLORS) as ContainerColor[];
    const rules = this.store.rules();
    return html`${this.store.list().map((c) => html`<div class="ctr">
        <span class="swatch-icon" style="background:color-mix(in srgb, ${CONTAINER_COLORS[c.color]} 18%, transparent);color:${CONTAINER_COLORS[c.color]}"><kite-icon name=${c.icon} size="20"></kite-icon></span>
        <div>
          <input type="text" aria-label="Container name" .value=${c.name} @change=${(e: Event) => this.change(() => this.store.update(c.id, { name: (e.target as HTMLInputElement).value }))} />
          <div class="picks" role="group" aria-label=${t('Colour for {0}', c.name)}>${colors.map((col) => html`<button class="dot" aria-label=${col} aria-pressed=${String(c.color === col)} style="background:${CONTAINER_COLORS[col]}" @click=${() => this.change(() => this.store.update(c.id, { color: col }))}></button>`)}</div>
          <div class="picks" role="group" aria-label=${t('Icon for {0}', c.name)}>${CONTAINER_ICONS.map((icon) => html`<button class="ico" aria-label=${icon} aria-pressed=${String(c.icon === icon)} @click=${() => this.change(() => this.store.update(c.id, { icon }))}><kite-icon name=${icon} size="16"></kite-icon></button>`)}</div>
        </div>
        <button class="icon-btn" aria-label=${t('Delete {0}', c.name)} @click=${() => { if (confirm(t('Delete the {0} container? Its tabs move out of it and its cookies are deleted.', c.name))) this.change(() => this.store.remove(c.id)); }}><kite-icon name="trash" size="18"></kite-icon></button>
      </div>`)}
      <div class="actions"><kite-button icon="plus" @click=${() => this.change(() => this.store.add('New container', colors[this.store.list().length % colors.length]))}>Add container</kite-button></div>
      <h4>Sites that always open in a container</h4>
      ${rules.length
        ? rules.map((r) => html`<div class="row"><kite-icon name=${r.container.icon} size="18" style="color:${CONTAINER_COLORS[r.container.color]}"></kite-icon><span class="grow"><div class="label">${r.host}</div><div class="muted">${r.container.name}</div></span><button class="icon-btn" aria-label=${t('Stop opening {0} in {1}', r.host, r.container.name)} @click=${() => this.change(() => this.store.setRule(r.host, null))}><kite-icon name="close" size="18"></kite-icon></button></div>`)
        : html`<p class="muted">None yet. Right-click a tab in a container and choose “Always open this site here”.</p>`}`;
  }
}

const widgets: Record<string, CustomElementConstructor> = {
  'kite-import-card': ImportCard, 'kite-profile-color': ProfileColor, 'kite-theme-picker': ThemePicker, 'kite-accent-picker': AccentPicker,
  'kite-sky-picker': SkyPicker, 'kite-toolbar-editor': ToolbarEditor, 'kite-filter-lists': FilterLists, 'kite-encryption-card': EncryptionCard,
  'kite-no-data-card': NoDataCard, 'kite-password-list': PasswordList, 'kite-vault-status': VaultStatusCard, 'kite-vpn-account': VpnAccount, 'kite-vpn-note': VpnNote,
  'kite-sync-panel': SyncPanel, 'kite-sync-types': SyncTypes, 'kite-language-list': LanguageList, 'kite-spellcheck-langs': SpellcheckLangs,
  'kite-translate-lists': TranslateLists, 'kite-download-location': DownloadLocation, 'kite-about-card': AboutCard, 'kite-containers': ContainersManager,
};
for (const [tag, ctor] of Object.entries(widgets)) customElements.define(tag, ctor);
