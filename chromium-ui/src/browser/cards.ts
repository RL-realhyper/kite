import { LitElement, css, nothing } from 'lit';
import { html } from '../lib/i18n';
import { panelBase } from './panels';

export interface ContextItem { icon: string; label: string; action: string; keys?: string; disabled?: boolean }
export type ContextEntry = ContextItem | 'line';
export type AskKind = 'app' | 'install' | 'certificate';

const send = (from: HTMLElement, name: string, detail?: unknown) => from.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));

export class ContextMenu extends LitElement {
  static properties = { items: { attribute: false }, x: { type: Number }, y: { type: Number } };
  items: ContextEntry[] = [];
  x = 0;
  y = 0;

  static styles = [...panelBase, css`
    :host { position: fixed; z-index: 80; width: max-content; min-width: 236px; padding: 6px; border-radius: 18px; transform-origin: 0 0; animation-duration: 200ms; }
    :host::before, :host > :not(style) { animation-duration: 200ms; }
    .item { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 12px; width: 100%; height: 34px; padding: 0 12px; border-radius: 11px; cursor: pointer; font: 400 14px/1 var(--kite-font-family-ui); white-space: nowrap; transition: background var(--kite-motion-duration-fast); }
    .item:hover, .item:focus-visible { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 70%, transparent); }
    .item[disabled] { opacity: 0.42; pointer-events: none; }
    kite-icon { color: var(--kite-theme-text-secondary); }
    .keys { margin-left: auto; padding-left: 28px; font: 400 12px/1 var(--kite-font-family-mono); color: var(--kite-theme-text-secondary); }
    hr { margin: 5px 10px; }
  `];

  private onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') { event.preventDefault(); send(this, 'context-done'); return; }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const list = [...this.renderRoot.querySelectorAll<HTMLElement>('.item:not([disabled])')];
    const at = list.indexOf(event.composedPath()[0] as HTMLElement);
    list[(at + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus();
  };

  protected updated() {
    const { offsetWidth, offsetHeight } = this;
    const right = this.x + offsetWidth > innerWidth - 8;
    const below = this.y + offsetHeight > innerHeight - 8;
    this.style.left = `${Math.max(8, right ? this.x - offsetWidth : this.x)}px`;
    this.style.top = `${Math.max(8, below ? innerHeight - offsetHeight - 8 : this.y)}px`;
    this.style.transformOrigin = `${right ? '100%' : '0'} ${below ? '100%' : '0'}`;
  }

  firstUpdated() { this.renderRoot.querySelector<HTMLElement>('.item:not([disabled])')?.focus({ preventScroll: true }); }

  render() {
    return html`<div role="menu" @keydown=${this.onKey}>${this.items.map((item) => (item === 'line' ? html`<hr />` : html`<button class="item" role="menuitem" ?disabled=${Boolean(item.disabled)} @click=${() => send(this, 'context-done', item.action)}>
      <kite-icon name=${item.icon} size="18"></kite-icon>${item.label}${item.keys ? html`<span class="keys">${item.keys}</span>` : nothing}</button>`))}</div>`;
  }
}

export class SiteCard extends LitElement {
  static properties = { host: { type: String }, secure: { type: Boolean }, allowed: { state: true } };
  host = '';
  secure = true;
  allowed: Record<string, boolean> = { location: false, notifications: false, sound: true };

  static styles = [...panelBase, css`
    :host { width: 340px; padding: 14px; border-radius: 24px; transform-origin: 40px 0; }
    .head { display: flex; align-items: center; gap: 12px; padding: 4px 6px 12px; }
    .head h2 { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .item { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 12px; width: 100%; min-height: 44px; padding: 8px 10px; border-radius: 14px; font: 400 14px/1.3 var(--kite-font-family-ui); transition: background var(--kite-motion-duration-fast); }
    button.item { cursor: pointer; }
    button.item:hover, button.item:focus-visible { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 60%, transparent); }
    .item > kite-icon { color: var(--kite-theme-text-secondary); }
    .item .grow { display: grid; gap: 2px; }
    hr { margin: 8px 10px; }
  `];

  private permission(id: string, icon: string, label: string) {
    return html`<div class="item"><kite-icon name=${icon} size="18"></kite-icon><span class="grow">${label}</span>
      <kite-switch .checked=${this.allowed[id] ?? false} label=${label} @change=${(e: CustomEvent) => (this.allowed = { ...this.allowed, [id]: e.detail })}></kite-switch></div>`;
  }

  private link(icon: string, label: string, detail: string, action: string) {
    return html`<button class="item" @click=${() => send(this, 'site-action', action)}><kite-icon name=${icon} size="18"></kite-icon>
      <span class="grow">${label}${detail ? html`<span class="muted">${detail}</span>` : nothing}</span><kite-icon name="chevron-right" size="16"></kite-icon></button>`;
  }

  render() {
    return html`<div>
      <div class="head"><span class="badge"><kite-icon name=${this.secure ? 'lock' : 'unlock'} size="20"></kite-icon></span>
        <span class="grow"><h2>${this.host}</h2><span class="muted">${this.secure ? 'Connection is secure' : 'Connection is not secure'}</span></span></div>
      ${this.secure ? this.link('key', 'Certificate', 'Valid until 14 March 2027', 'certificate') : nothing}
      ${this.link('shield-check', 'Shield', 'Ads, trackers and cookies', 'shield')}
      <hr />
      ${this.permission('location', 'location', 'Location')}
      ${this.permission('notifications', 'info', 'Notifications')}
      ${this.permission('sound', 'volume', 'Sound')}
      <hr />
      ${this.link('cookie', 'Cookies and site data', '4 kept on this device', 'cookies')}
      ${this.link('settings', 'Site settings', '', 'settings')}
    </div>`;
  }
}

const CERTIFICATE: Array<[string, Array<[string, string]>]> = [
  ['Issued to', [['Common name', '*'], ['Organisation', 'Not part of certificate']]],
  ['Issued by', [['Common name', 'E7'], ['Organisation', 'Let’s Encrypt']]],
  ['Valid', [['From', '14 December 2026, 09:12'], ['Until', '14 March 2027, 09:12']]],
  ['SHA-256 fingerprints', [['Certificate', '4f 1c 9a 02 d7 6e 33 b8 05 e1 7c 48 aa 90 2d 5f'], ['Public key', 'b2 70 1e c9 44 8d f6 13 9b 5a 27 e8 60 0f d1 3c']]],
];

export class AskCard extends LitElement {
  static properties = { kind: { type: String, reflect: true }, host: { type: String }, name: { type: String }, always: { state: true }, pinned: { state: true }, step: { state: true } };
  kind: AskKind = 'app';
  host = '';
  name = '';
  always = false;
  pinned = true;
  step: 'ask' | 'working' | 'done' = 'ask';

  static styles = [...panelBase, css`
    :host { position: absolute; z-index: 60; left: 50%; top: 14px; width: 440px; margin-left: -220px; padding: 24px; border-radius: 28px; transform-origin: 50% 0; }
    :host([kind='certificate']) { width: 520px; margin-left: -260px; }
    .top { display: flex; align-items: center; gap: 16px; }
    .top h2 { font: 400 28px/1.15 var(--kite-font-family-display); text-wrap: balance; }
    .top p { margin: 4px 0 0; font-size: 14px; line-height: 1.45; color: var(--kite-theme-text-secondary); }
    .tile { position: relative; display: grid; place-items: center; flex: none; width: 60px; height: 60px; border-radius: 18px; color: #fff; background: linear-gradient(160deg, #6FB1FF, #2F6BFF 70%); box-shadow: 0 12px 28px -12px #2F6BFF; }
    .tile.app { background: linear-gradient(160deg, #C9B6FF, #7C5CE0 70%); box-shadow: 0 12px 28px -12px #7C5CE0; }
    .tile .from { position: absolute; right: -7px; bottom: -7px; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 50%; color: var(--kite-theme-accent-default); background: var(--kite-theme-bg-surface-strong); box-shadow: 0 2px 8px rgb(7 11 28 / 0.25); }
    .opts { display: grid; margin: 18px 0 0; border-radius: 18px; background: color-mix(in srgb, var(--kite-theme-bg-surface-strong) 42%, transparent); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); }
    .opt { display: flex; align-items: center; gap: 14px; min-height: 48px; padding: 8px 14px 8px 16px; font-size: 14px; line-height: 1.35; }
    .opt + .opt { border-top: 1px solid var(--kite-theme-border-subtle); }
    .opt span { flex: 1; }
    input { flex: 1; min-width: 0; border: none; outline: none; background: none; text-align: right; color: var(--kite-theme-text-primary); font: 500 14px/1.3 var(--kite-font-family-ui); }
    .buttons { display: flex; justify-content: flex-end; gap: 10px; margin-top: 20px; }
    .ring { width: 26px; height: 26px; border: 3px solid rgb(255 255 255 / 0.35); border-top-color: #fff; border-radius: 50%; animation: spin 800ms linear infinite; }
    @keyframes spin { to { rotate: 1turn; } }
    .done { animation: pop 420ms cubic-bezier(0.34, 1.56, 0.64, 1); }
    @keyframes pop { from { transform: scale(0.4); opacity: 0; filter: blur(6px); } }
    .part { padding: 12px 16px; }
    .part + .part { border-top: 1px solid var(--kite-theme-border-subtle); }
    .part h3 { margin: 0 0 6px; font: 600 13px/1.3 var(--kite-font-family-ui); }
    dl { display: grid; grid-template-columns: 120px 1fr; gap: 4px 12px; margin: 0; font-size: 13px; line-height: 1.45; }
    dt { color: var(--kite-theme-text-secondary); }
    dd { margin: 0; overflow-wrap: anywhere; }
    dd.mono { font: 400 12px/1.5 var(--kite-font-family-mono); }
    @media (prefers-reduced-motion: reduce) { .ring, .done { animation: none; } }
  `];

  private onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') this.finish(''); };

  connectedCallback() { super.connectedCallback(); addEventListener('keydown', this.onKey); }
  disconnectedCallback() { super.disconnectedCallback(); removeEventListener('keydown', this.onKey); }
  firstUpdated() { this.renderRoot.querySelector<HTMLElement>('kite-button[tone="primary"]')?.shadowRoot?.querySelector('button')?.focus(); }

  private finish(result: string) { send(this, 'ask-done', result); }

  private install() {
    this.step = 'working';
    setTimeout(() => { this.step = 'done'; setTimeout(() => this.finish(`${this.name} is installed`), 900); }, 1300);
  }

  private option(label: string, checked: boolean, change: (value: boolean) => void) {
    return html`<div class="opt"><span>${label}</span><kite-switch .checked=${checked} label=${label} @change=${(e: CustomEvent) => change(e.detail)}></kite-switch></div>`;
  }

  private renderApp() {
    return html`<div role="dialog" aria-label="Open ${this.name}?">
      <div class="top"><span class="tile app"><kite-icon name="external-link" size="26"></kite-icon><span class="from"><kite-icon name="globe" size="15"></kite-icon></span></span>
        <div><h2>Open ${this.name}?</h2><p>${this.host} wants to open this app.</p></div></div>
      <div class="opts">${this.option(`Always let ${this.host} open it`, this.always, (v) => (this.always = v))}</div>
      <div class="buttons"><kite-button @click=${() => this.finish('')}>Not now</kite-button><kite-button tone="primary" @click=${() => this.finish(`Opening ${this.name}`)}>Open app</kite-button></div>
    </div>`;
  }

  private renderInstall() {
    const busy = this.step !== 'ask';
    return html`<div role="dialog" aria-label="Install app">
      <div class="top"><span class="tile">${this.step === 'working' ? html`<span class="ring"></span>` : html`<kite-icon class=${this.step === 'done' ? 'done' : ''} name=${this.step === 'done' ? 'check' : 'cloud'} size="28"></kite-icon>`}</span>
        <div><h2>${this.step === 'done' ? 'All set' : `Install ${this.name}`}</h2><p>${this.step === 'done' ? 'It’s in your Start menu.' : `Opens ${this.host} in its own window, without tabs.`}</p></div></div>
      <div class="opts">
        <label class="opt">Name<input aria-label="App name" .value=${this.name} ?disabled=${busy} @input=${(e: Event) => (this.name = (e.target as HTMLInputElement).value)} /></label>
        ${this.option('Pin to the taskbar', this.pinned, (v) => (this.pinned = v))}
      </div>
      <div class="buttons"><kite-button ?disabled=${busy} @click=${() => this.finish('')}>Cancel</kite-button><kite-button tone="primary" ?disabled=${busy} @click=${() => this.install()}>${this.step === 'working' ? 'Installing…' : 'Install'}</kite-button></div>
    </div>`;
  }

  private renderCertificate() {
    return html`<div role="dialog" aria-label="Certificate">
      <div class="top"><span class="tile"><kite-icon name="lock" size="26"></kite-icon></span><div><h2>Certificate</h2><p>${this.host}</p></div></div>
      <div class="opts">${CERTIFICATE.map(([title, rows]) => html`<div class="part"><h3>${title}</h3><dl>${rows.map(([key, value]) => html`<dt>${key}</dt><dd class=${title.startsWith('SHA') ? 'mono' : ''}>${value === '*' ? this.host : value}</dd>`)}</dl></div>`)}</div>
      <div class="buttons"><kite-button @click=${() => this.finish('Certificate saved')}>Export</kite-button><kite-button tone="primary" @click=${() => this.finish('')}>Done</kite-button></div>
    </div>`;
  }

  render() {
    if (this.kind === 'install') return this.renderInstall();
    return this.kind === 'certificate' ? this.renderCertificate() : this.renderApp();
  }
}

customElements.define('kite-context-menu', ContextMenu);
customElements.define('kite-site-card', SiteCard);
customElements.define('kite-ask', AskCard);
