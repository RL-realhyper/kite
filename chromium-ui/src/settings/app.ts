import { LitElement, css, nothing, type TemplateResult } from 'lit';
import { html, t } from '../lib/i18n';
import { unsafeStatic, html as staticHtml } from 'lit/static-html.js';
import { keyed } from 'lit/directives/keyed.js';
import { bridge, nativeSettings } from '../lib/bridge';
import { openInBrowser, openTab } from '../lib/embed';
import { insideKite } from '../lib/runtime';
import { sendMessage, sendWithPromise } from '../lib/native-prefs';
import type { VaneSnapshot } from '../lib/vane';
import { inPageWindow, leavePage, openAsTab } from '../lib/page-window';
import { isPhoneLook, loadPhoneLook, savePhoneLook } from '../lib/phone-look';
import type { PrefValue, Prefs } from '../lib/prefs';
import { readSetup } from '../lib/setup';
import { applyAppearance, watchSystemAppearance } from '../lib/theme';
import { focusRing } from '../components/controls';
import { currentPlatform } from '../lib/platform';
import { CATEGORIES, type Category, type Row, type Section } from './schema';
import type { ClearDataDialog, ImportDialog } from './dialogs';
import { isLocked, liveCategories } from './live';
import { phoneHome } from './android';

const PHONE = '(max-width: 600px)';
const PHONE_HOME = 'phone-home';
const NEEDS_TAB = new Set(['export-settings', 'import-settings']);
const SOURCE_CODE = 'https://github.com/RL-realhyper/kite';

function rowText(row: Row): string {
  const options = 'options' in row ? row.options.map((x) => x.label).join(' ') : '';
  return `${row.label ?? ''} ${row.description ?? ''} ${row.keywords ?? ''} ${options}`.toLowerCase();
}

export class SettingsApp extends LitElement {
  static properties = { prefs: { state: true }, categories: { state: true }, page: { state: true }, query: { state: true }, toast: { state: true }, waiting: { state: true }, navOpen: { state: true }, phone: { type: Boolean, reflect: true }, searching: { state: true }, look: { state: true } };
  prefs: Prefs = {};
  categories: Category[] = CATEGORIES;
  page = 'start';
  query = '';
  toast = '';
  waiting = new Set<string>();
  navOpen = false;
  phone = false;
  searching = false;
  look: Prefs = {};
  private platform = currentPlatform();
  private toastTimer?: number;

  static styles = [focusRing, css`
    :host { display: grid; grid-template-columns: 272px 1fr; min-height: 100vh; color: var(--kite-theme-text-primary); font-family: var(--kite-font-family-ui); }
    nav { position: sticky; top: 0; height: 100vh; overflow-y: auto; padding: 20px 14px 28px; display: flex; flex-direction: column; gap: 2px;
      background: color-mix(in srgb, var(--kite-theme-bg-surface) 70%, transparent); backdrop-filter: blur(24px); border-right: 1px solid var(--kite-theme-border-subtle); }
    :host-context([data-reduce-transparency='true']) nav { backdrop-filter: none; background: var(--kite-theme-bg-surface-strong); }
    .brand { display: flex; align-items: center; gap: 10px; padding: 6px 12px 20px; font: 600 20px/1 var(--kite-font-family-ui); }
    .brand kite-icon { color: var(--kite-ui-accent); }
    nav a { display: flex; align-items: center; gap: 12px; padding: 9px 12px; border-radius: 12px; color: var(--kite-theme-text-primary); text-decoration: none;
      font: 500 14px/1.3 var(--kite-font-family-ui); transition: background var(--kite-motion-duration-fast); }
    nav a kite-icon { color: var(--kite-theme-text-secondary); }
    nav a:hover { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 50%, transparent); }
    nav a[aria-current='page'] { background: color-mix(in srgb, var(--kite-ui-accent) 16%, transparent); }
    nav a[aria-current='page'] kite-icon { color: var(--kite-ui-accent); }
    nav hr { border: none; border-top: 1px solid var(--kite-theme-border-subtle); margin: 10px 12px; }
    main { min-width: 0; padding: 20px clamp(16px, 4vw, 56px) 96px; }
    .top { position: sticky; top: 0; z-index: 2; padding: 4px 0 20px; display: flex; gap: 12px; align-items: center; }
    .search { flex: 1; max-width: 760px; margin: 0 auto; display: flex; align-items: center; gap: 10px; padding: 0 16px; height: 48px; border-radius: 999px;
      background: color-mix(in srgb, var(--kite-theme-bg-surface-strong) 85%, transparent); backdrop-filter: blur(24px);
      box-shadow: 0 0 0 1px var(--kite-theme-border-subtle), 0 12px 32px -18px var(--kite-theme-shadow-color); color: var(--kite-theme-text-secondary); }
    .search:focus-within { box-shadow: 0 0 0 2px var(--kite-ui-focus), 0 0 28px -6px var(--kite-ui-accent); }
    .search input { flex: 1; border: none; background: none; outline: none; color: var(--kite-theme-text-primary); font: 400 15px/1 var(--kite-font-family-ui); }
    .menu-btn { display: none; }
    .content { max-width: 760px; margin: 0 auto; display: flex; flex-direction: column; gap: calc(40px * var(--kite-density)); }
    h1 { margin: 12px 0 0; font: 400 44px/1.1 var(--kite-font-family-display); letter-spacing: -0.01em; }
    h2 { margin: 0 0 12px 4px; font: 600 15px/1.3 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); }
    .card { border-radius: var(--kite-radius-card); background: var(--kite-theme-bg-surface); backdrop-filter: blur(24px);
      box-shadow: 0 0 0 1px var(--kite-theme-border-luminous), 0 16px 40px -28px var(--kite-theme-shadow-color); overflow: hidden; }
    :host-context([data-reduce-transparency='true']) .card { backdrop-filter: none; background: var(--kite-theme-bg-surface-strong); }
    @keyframes lift { from { opacity: 0; transform: translateY(10px) scale(0.96); filter: blur(8px); } }
    @keyframes rise { from { opacity: 0; transform: translateY(14px) scale(0.985); filter: blur(10px); } }
    .view { display: flex; flex-direction: column; gap: calc(40px * var(--kite-density)); }
    .view > * { animation: rise 520ms var(--kite-motion-easing-emphasized) both; }
    .view > :nth-child(2) { animation-delay: 60ms; } .view > :nth-child(3) { animation-delay: 120ms; } .view > :nth-child(4) { animation-delay: 180ms; }
    .view > :nth-child(5) { animation-delay: 240ms; } .view > :nth-child(n + 6) { animation-delay: 300ms; }
    :host-context([data-motion='off']) .view > *, :host-context([data-motion='reduced']) .view > * { animation: none !important; }
    .row { display: flex; align-items: center; gap: 20px; padding: calc(16px * var(--kite-density)) 22px; min-height: 56px; }
    .row + .row { border-top: 1px solid var(--kite-theme-border-subtle); }
    .row.stack { flex-direction: column; align-items: stretch; gap: 12px; }
    .row.disabled { opacity: 0.45; pointer-events: none; }
    .row.link { cursor: pointer; transition: background var(--kite-motion-duration-fast); }
    .row.link:hover { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 30%, transparent); }
    .text { flex: 1; min-width: 0; }
    .label { font: 500 15px/1.4 var(--kite-font-family-ui); }
    .desc { margin-top: 2px; font: 400 13px/1.5 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); }
    .restart { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-top: 10px; font: 500 13px/1.5 var(--kite-font-family-ui); color: var(--kite-theme-text-primary); }
    .crumb { font: 600 12px/1 var(--kite-font-family-ui); letter-spacing: 0.06em; text-transform: uppercase; color: var(--kite-ui-accent); margin-bottom: 6px; }
    input.field { width: 260px; padding: 9px 14px; border-radius: var(--kite-radius-control); border: 1px solid var(--kite-theme-border-subtle); background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-primary); font: 400 14px/1.3 var(--kite-font-family-ui); }
    .sites { display: flex; flex-direction: column; gap: 8px; }
    .site { display: flex; align-items: center; gap: 8px; }
    .empty { font: 400 13px/1.4 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); padding: 4px 0; }
    .none { text-align: center; padding: 48px 0; color: var(--kite-theme-text-secondary); }
    .toast { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); padding: 12px 20px; border-radius: 999px; background: var(--kite-theme-bg-surface-strong);
      box-shadow: 0 0 0 1px var(--kite-theme-border-luminous), 0 16px 40px -12px var(--kite-theme-shadow-color); font: 500 14px/1.3 var(--kite-font-family-ui);
      animation: lift var(--kite-motion-duration-base) var(--kite-motion-easing-emphasized); }
    @media (max-width: 880px) {
      :host { grid-template-columns: 1fr; }
      nav { position: fixed; inset: 0 auto 0 0; width: 280px; z-index: 5; visibility: hidden; transform: translateX(-100%); transition: transform var(--kite-motion-duration-base) var(--kite-motion-easing-emphasized), visibility 0s var(--kite-motion-duration-base); background: var(--kite-theme-bg-surface-strong); }
      nav.open { visibility: visible; transform: none; transition-delay: 0s; box-shadow: 0 0 64px rgb(7 11 28 / 0.35); }
      .menu-btn { display: inline-flex; }
      .row { flex-wrap: wrap; }
    }
    :host([phone]) { display: block; }
    :host([phone]) main { padding: 6px 16px 72px; }
    @keyframes push { from { transform: translateX(100%); } }
    @keyframes pull { from { opacity: 0; transform: translateX(-28%); } }
    :host([phone]) main.push { animation: push 360ms var(--kite-motion-easing-emphasized) backwards; }
    :host([phone]) main.pull { animation: pull 300ms var(--kite-motion-easing-emphasized) backwards; }
    :host([phone]) main:is(.push, .pull) .view > * { animation: none; }
    :host-context([data-motion='off']) main, :host-context([data-motion='reduced']) main { animation: none !important; }
    :host([phone]) .phone-top { display: flex; align-items: center; gap: 4px; min-height: 60px; margin-bottom: 14px; }
    :host([phone]) h1 { flex: 1; min-width: 0; margin: 0; padding-left: 4px; font-size: 34px; overflow-wrap: anywhere; }
    :host([phone]) .round { display: grid; place-items: center; flex: none; width: 48px; height: 48px; margin: 0; padding: 0; border: 0; border-radius: 50%; background: none; color: inherit; cursor: pointer;
      transition: background var(--kite-motion-duration-fast), transform var(--kite-motion-duration-fast); }
    :host([phone]) .round:active { background: color-mix(in srgb, var(--kite-ui-accent) 14%, transparent); transform: scale(0.94); }
    :host([phone]) .search { margin-bottom: 18px; animation: lift var(--kite-motion-duration-base) var(--kite-motion-easing-emphasized); }
    :host([phone]) .search input { min-width: 0; font-size: 16px; }
    :host([phone]) .content, :host([phone]) .view { gap: 24px; }
    :host([phone]) h2 { margin: 0 0 8px 6px; font-size: 14px; }
    :host([phone]) .card { border-radius: 22px; background: var(--kite-theme-bg-surface-strong); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); backdrop-filter: none; }
    :host([phone]) .row { box-sizing: border-box; gap: 14px; min-height: 54px; padding: 8px 16px; }
    :host([phone]) .row.link, :host([phone]) .row.home { flex-wrap: nowrap; }
    :host([phone]) .row.home { --kite-choice-corner: 14px; --kite-choice-space: 3px; --kite-choice-gap: 0; --kite-choice-side: clamp(7px, 2.3vw, 12px); --kite-choice-weight: 600; --kite-select-width: 0; }
    :host([phone]) .desc { margin-top: 0; line-height: 1.35; }
    :host([phone]) .row > kite-icon:first-child { color: var(--kite-theme-text-link); }
    :host([phone]) kite-switch { --kite-switch-knob: var(--kite-color-day-pearl); --kite-switch-track: color-mix(in srgb, var(--kite-theme-text-primary) 20%, transparent); }
    :host([phone]) .row.link:active { background: color-mix(in srgb, var(--kite-ui-accent) 10%, transparent); }
    :host([phone]) .row.link > kite-icon:last-child { color: var(--kite-theme-text-secondary); }
    :host([phone]) input.field { width: 100%; box-sizing: border-box; font-size: 16px; }
    :host([phone]) .toast { width: max-content; max-width: calc(100vw - 48px); box-sizing: border-box; }
  `];

  async connectedCallback() {
    super.connectedCallback();
    this.prefs = await bridge().getPrefs();
    const native = nativeSettings();
    if (native) {
      this.categories = liveCategories(CATEGORIES.filter(({ id }) => id !== 'vane'), native);
      native.loadProfile().catch(() => undefined);
    }
    bridge().onPrefsChanged((p) => { this.prefs = p; applyAppearance(p); });
    applyAppearance(this.prefs);
    watchSystemAppearance(() => applyAppearance(this.prefs));
    if (this.platform === 'android') loadPhoneLook().then((look) => (this.look = look), () => undefined);
    const fromHash = () => {
      const id = location.hash.slice(1).split('/')[0];
      if (this.categories.some((c) => c.id === id)) this.page = id;
      else if (!id && this.phone) this.page = PHONE_HOME;
    };
    window.addEventListener('hashchange', () => { this.turned = true; fromHash(); if (this.phone) this.leaveSearch(); });
    const small = matchMedia(PHONE);
    const fit = () => {
      this.phone = this.platform === 'android' && small.matches;
      if (this.phone && !location.hash) this.page = PHONE_HOME;
      if (!this.phone && this.page === PHONE_HOME) this.page = this.categories[0].id;
    };
    small.addEventListener('change', fit);
    fit();
    fromHash();
    if (native) this.showVaneWhenReady(native, fromHash);
    this.addEventListener('pref-change', (e: Event) => { const { key, value } = (e as CustomEvent).detail; this.setPref(key, value); });
    this.addEventListener('settings-action', (e: Event) => { const { name, detail } = (e as CustomEvent).detail; this.runAction(name, detail); });
  }

  private showVaneWhenReady(native: NonNullable<ReturnType<typeof nativeSettings>>, turnTo: () => void) {
    sendWithPromise<VaneSnapshot>('kiteVaneGet').then(({ available }) => {
      if (!available) return;
      this.categories = liveCategories(CATEGORIES, native);
      turnTo();
    }, () => undefined);
  }

  private turned = false;

  private leaveSearch() {
    this.searching = false;
    this.query = '';
    scrollTo(0, 0);
  }

  private goBack() {
    if (this.searching) this.leaveSearch();
    else if (inPageWindow) leavePage();
    else if (history.length > 1) history.back();
    else location.hash = '';
  }

  private setPref(key: string, value: PrefValue) {
    if (!isPhoneLook(key)) {
      bridge().setPref(key, value);
      return;
    }
    this.look = { ...this.look, [key]: value };
    savePhoneLook(key, value);
  }

  private notify(message: string) {
    this.toast = message;
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (this.toast = ''), 3200);
  }

  private async runAction(name: string, detail?: unknown) {
    if (inPageWindow && NEEDS_TAB.has(name)) return openAsTab(location.href);
    const importDialog = this.renderRoot.querySelector('kite-import-dialog') as ImportDialog;
    switch (name) {
      case 'clear-data': (this.renderRoot.querySelector('kite-clear-data-dialog') as ClearDataDialog).open(); break;
      case 'import': importDialog.openFor(detail as never); break;
      case 'import-pick': {
        try {
          const source = await bridge().pickImportPath(detail as 'file' | 'folder');
          if (source) importDialog.openFor(source);
        } catch { this.notify('Kite found no bookmarks there'); }
        break;
      }
      case 'export-settings': {
        const blob = await bridge().exportSettings();
        const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'kite-settings.json' });
        a.click();
        URL.revokeObjectURL(a.href);
        this.notify('Your setup was saved to kite-settings.json');
        break;
      }
      case 'import-settings': {
        const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
        input.onchange = async () => {
          const file = input.files?.[0];
          if (!file) return;
          try {
            for (const [key, value] of readSetup(await file.text())) await bridge().setPref(key, value);
            this.notify('Setup loaded');
          } catch { this.notify('That file isn’t a Kite setup file'); }
        };
        input.click();
        break;
      }
      case 'reset': if (confirm(t('Reset all settings to their defaults? Bookmarks, history and passwords are kept.'))) { await bridge().resetPrefs(); this.notify('Settings reset'); } break;
      case 'default-browser': {
        const state = await nativeSettings()?.makeDefaultBrowser().catch(() => undefined);
        this.notify(state?.isDefault ? 'Kite is your default browser' : 'Your system will ask you to confirm');
        break;
      }
      case 'profiles': location.hash = 'profiles'; break;
      case 'open-whats-new': if (!openInBrowser('kite://whats-new')) location.href = 'whats-new.html'; break;
      case 'open-source': openTab(SOURCE_CODE); break;
      case 'open-licenses': openTab(insideKite ? 'chrome://credits' : `${SOURCE_CODE}/blob/main/THIRD_PARTY_NOTICES.md`); break;
      case 'open-mullvad': openTab('https://mullvad.net/account/create'); break;
      default:
        if (name.startsWith('android:')) sendMessage('kiteOpenAndroidSettings', name.slice(8));
        else if (name.startsWith('go:')) location.hash = name.slice(3);
        else if (name.startsWith('chrome:')) location.assign(`chrome://${name.slice(7)}`);
        else this.notify('This preview can’t open that page. It works in Kite itself.');
    }
  }

  private control(row: Row): TemplateResult | typeof nothing {
    const v = 'key' in row ? (this.look[row.key] ?? this.prefs[row.key]) : undefined;
    const set = (value: PrefValue) => {
      if (!('key' in row)) return;
      if (row.restart && nativeSettings()) this.waitForRestart(row.key);
      this.setPref(row.key, value);
    };
    switch (row.kind) {
      case 'toggle': return html`<kite-switch label=${row.label} ?checked=${Boolean(v)} @change=${(e: CustomEvent) => set(e.detail)}></kite-switch>`;
      case 'select': return html`<kite-select label=${row.label} .value=${String(v)} .options=${row.options} @change=${(e: CustomEvent) => set(e.detail)}></kite-select>`;
      case 'segmented': return html`<kite-segmented label=${row.label} .value=${String(v)} .options=${row.options} @change=${(e: CustomEvent) => set(typeof v === 'number' ? Number(e.detail) : e.detail)}></kite-segmented>`;
      case 'slider': return html`<kite-slider label=${row.label} .value=${Number(v)} min=${row.min} max=${row.max} step=${row.step} unit=${row.unit} @change=${(e: CustomEvent) => set(e.detail)}></kite-slider>`;
      case 'text': return html`<input class="field" aria-label=${row.label} placeholder=${row.placeholder} .value=${String(v ?? '')} @change=${(e: Event) => set((e.target as HTMLInputElement).value)} />`;
      case 'button': return html`<kite-button tone=${row.tone ?? 'secondary'} @click=${() => this.runAction(row.action)}>${row.button}</kite-button>`;
      case 'link': return html`<kite-icon name=${row.external ? 'external-link' : 'chevron-right'} size="18"></kite-icon>`;
      default: return nothing;
    }
  }

  private sites(row: Extract<Row, { kind: 'sites' }>) {
    const list = (this.prefs[row.key] as string[]) ?? [];
    const add = (e: Event) => {
      e.preventDefault();
      const input = (e.target as HTMLFormElement).querySelector('input')!;
      const host = input.value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      if (host && !list.includes(host)) this.setPref(row.key, [...list, host]);
      input.value = '';
    };
    return html`<div class="text"><div class="label">${row.label}</div></div>
      <div class="sites">${list.length ? list.map((s) => html`<div class="site"><kite-icon name="globe" size="16"></kite-icon><span class="text">${s}</span>
        <kite-button tone="ghost" @click=${() => this.setPref(row.key, list.filter((x) => x !== s))}>Remove</kite-button></div>`) : html`<div class="empty">${row.empty}</div>`}
        <form class="site" @submit=${add}><input class="field" placeholder="example.com" aria-label="Add a site" /><kite-button tone="secondary" @click=${(e: Event) => (e.currentTarget as HTMLElement).closest('form')!.requestSubmit()}>Add</kite-button></form></div>`;
  }

  private meets(requires?: string): boolean {
    if (!requires) return true;
    const [key, value] = requires.split('=');
    return value === undefined ? Boolean(this.prefs[key]) : String(this.prefs[key]) === value;
  }

  private waitForRestart(key: string) {
    const waiting = new Set(this.waiting);
    if (!waiting.delete(key)) waiting.add(key);
    this.waiting = waiting;
  }

  private restartNote(row: Row) {
    if (!row.restart || !('key' in row) || !this.waiting.has(row.key)) return nothing;
    return html`<div class="restart"><span>Restart Kite to finish this change.</span><kite-button tone="secondary" @click=${() => nativeSettings()?.restart()}>Restart now</kite-button></div>`;
  }

  private renderRow(row: Row, crumb?: string) {
    if (row.platforms && !row.platforms.includes(this.platform)) return nothing;
    if ('key' in row && isPhoneLook(row.key) && !(row.key in this.look)) return nothing;
    const native = nativeSettings();
    const disabled = !this.meets(row.requires) || (native && !('key' in row && isPhoneLook(row.key)) ? isLocked(row, native) : false);
    const cls = (extra: string) => `row ${extra} ${disabled ? 'disabled' : ''}`;
    const head = (row.label || crumb) ? html`<div class="text">${crumb ? html`<div class="crumb">${crumb}</div>` : nothing}${row.label ? html`<div class="label">${row.label}</div>` : nothing}${row.description ? html`<div class="desc">${row.description}</div>` : nothing}${this.restartNote(row)}</div>` : nothing;
    if (row.kind === 'widget') {
      const tag = unsafeStatic(row.widget);
      return html`<div class=${cls('stack')}>${head}${staticHtml`<${tag} .prefs=${this.prefs}></${tag}>`}</div>`;
    }
    if (row.kind === 'radio') return html`<div class=${cls('stack')}>${head}<kite-radio-group .value=${String(this.prefs[row.key])} .options=${row.options} @change=${(e: CustomEvent) => this.setPref(row.key, e.detail)}></kite-radio-group></div>`;
    if (row.kind === 'sites') return html`<div class=${cls('stack')}>${this.sites(row)}</div>`;
    if (row.kind === 'link') return html`<div class=${cls('link')} role="link" tabindex="0" @click=${() => this.runAction(row.action)} @keydown=${(e: KeyboardEvent) => e.key === 'Enter' && this.runAction(row.action)}>
      ${row.icon ? html`<kite-icon name=${row.icon} size="20"></kite-icon>` : nothing}${head}${this.control(row)}</div>`;
    return html`<div class=${cls(row.icon ? 'home' : '')}>${row.icon ? html`<kite-icon name=${row.icon} size="20"></kite-icon>` : nothing}${head}${this.control(row)}</div>`;
  }

  private renderSection(section: Section, crumb?: string) {
    if (section.bare) {
      return html`<section>${section.rows.map((row) => {
        const tag = unsafeStatic((row as Extract<Row, { kind: 'widget' }>).widget);
        return staticHtml`<${tag} embedded></${tag}>`;
      })}</section>`;
    }
    return html`<section><h2>${section.title}</h2><div class="card">${section.rows.map((row) => this.renderRow(row, crumb))}</div></section>`;
  }

  private renderSearch() {
    const q = this.query.trim().toLowerCase();
    const hits: Array<{ category: Category; section: Section }> = [];
    for (const category of this.categories) for (const section of category.sections) {
      const rows = section.rows.filter((r) => rowText(r).includes(q) || section.title.toLowerCase().includes(q));
      if (rows.length) hits.push({ category, section: { ...section, rows } });
    }
    return hits.length ? hits.map((h) => this.renderSection(h.section, h.category.title)) : html`<div class="none">${t('No settings match “{0}”.', this.query)}</div>`;
  }

  private renderPhone() {
    const category = this.categories.find((c) => c.id === this.page);
    const sections = category ? category.sections : phoneHome(this.categories);
    const canLeave = Boolean(category) || this.searching || inPageWindow || history.length > 1;
    const move = category ? 'push' : 'pull';
    return keyed(this.page, html`<main class=${this.turned ? move : ''}>
      <div class="phone-top">
        ${canLeave ? html`<button class="round" aria-label="Back" @click=${() => this.goBack()}><kite-icon name="back" size="22"></kite-icon></button>` : nothing}
        <h1>${category?.title ?? 'Settings'}</h1>
        ${category ? nothing : html`<button class="round" aria-label="Search settings" aria-expanded=${this.searching} @click=${() => this.toggleSearch()}><kite-icon name="search" size="20"></kite-icon></button>`}
      </div>
      ${this.searching ? this.renderSearchBox() : nothing}
      <div class="content">${this.query.trim() ? this.renderSearch() : html`<div class="view">${sections.map((s) => this.renderSection(s))}</div>`}</div>
    </main>`);
  }

  private async toggleSearch() {
    if (this.searching) return this.leaveSearch();
    this.searching = true;
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLInputElement>('.search input')?.focus();
  }

  private renderSearchBox() {
    return html`<label class="search"><kite-icon name="search" size="18"></kite-icon><input type="search" placeholder="Search settings" aria-label="Search settings" .value=${this.query} @input=${(e: Event) => (this.query = (e.target as HTMLInputElement).value)} /></label>`;
  }

  private renderDesktop() {
    const category = this.categories.find((c) => c.id === this.page) ?? this.categories[0];
    const main = this.categories.filter((c) => c.id !== 'about');
    const dividers = new Set(['languages', 'performance']);
    return html`
      <nav class=${this.navOpen ? 'open' : ''} aria-label="Settings sections">
        <div class="brand"><kite-icon name="kite" size="26"></kite-icon>Settings</div>
        ${main.map((c) => html`${dividers.has(c.id) ? html`<hr />` : nothing}<a href="#${c.id}" aria-current=${this.page === c.id && !this.query ? 'page' : 'false'} @click=${() => { this.query = ''; this.navOpen = false; }}><kite-icon name=${c.icon} size="20"></kite-icon>${c.title}</a>`)}
        <hr /><a href="#about" aria-current=${this.page === 'about' && !this.query ? 'page' : 'false'} @click=${() => (this.query = '')}><kite-icon name="kite" size="20"></kite-icon>About Kite</a>
      </nav>
      <main>
        <div class="top">
          <kite-button class="menu-btn" tone="ghost" icon="menu" aria-label="Show sections" @click=${() => (this.navOpen = !this.navOpen)}></kite-button>
          ${this.renderSearchBox()}
        </div>
        <div class="content">
          ${this.query.trim() ? this.renderSearch() : keyed(category.id, html`<div class="view"><h1>${category.title}</h1>${category.sections.map((s) => this.renderSection(s))}</div>`)}
        </div>
      </main>`;
  }

  render() {
    return html`${this.phone ? this.renderPhone() : this.renderDesktop()}
      <kite-clear-data-dialog></kite-clear-data-dialog>
      <kite-import-dialog></kite-import-dialog>
      ${this.toast ? html`<div class="toast" role="status">${this.toast}</div>` : nothing}`;
  }
}

customElements.define('kite-settings-app', SettingsApp);
