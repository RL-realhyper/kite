import { LitElement, css, html, nothing } from 'lit';
import { focusRing } from '../components/controls';
import { bridge, type DownloadItem } from '../lib/bridge';
import type { BlockedItem, SiteShield } from '../lib/site-shield';
import { CONTAINER_COLORS, type Container } from '../lib/containers';
import type { Extension } from '../lib/extensions';
import { formatBytes, formatEta, formatSpeed } from '../lib/format';
import { USER_AGENT_PRESETS, UserAgentStore } from '../lib/user-agent';

export const panelBase = [focusRing, css`
  :host { position: absolute; z-index: 40; display: block; width: 360px; padding: 20px; border-radius: 28px; color: var(--kite-theme-text-primary); font-family: var(--kite-font-family-ui);
    box-shadow: inset 0 0 0 1px var(--kite-theme-border-luminous), 0 24px 64px -20px rgb(7 11 28 / 0.45);
    animation: open var(--kite-motion-duration-slow) cubic-bezier(0.34, 1.25, 0.64, 1); transform-origin: top right; }
  :host::before { content: ''; position: absolute; inset: 0; z-index: -1; border-radius: inherit; pointer-events: none;
    background: var(--kite-glass-sheen), var(--kite-glass-bg); -webkit-backdrop-filter: var(--kite-glass-filter); backdrop-filter: var(--kite-glass-filter);
    animation: glass-in var(--kite-motion-duration-slow) var(--kite-motion-easing-standard) both; }
  :host > :not(style) { animation: content-in var(--kite-motion-duration-slow) var(--kite-motion-easing-emphasized) both; }
  @keyframes open { from { transform: scale(0.94) translateY(-6px); } }
  @keyframes glass-in { from { opacity: 0; } }
  @keyframes content-in { from { opacity: 0; filter: blur(12px); } }
  :host([closing]) { pointer-events: none; animation: close 200ms var(--kite-motion-easing-standard) forwards; }
  :host([closing])::before { animation: glass-out 200ms var(--kite-motion-easing-standard) forwards; }
  :host([closing]) > :not(style) { animation: content-out 200ms var(--kite-motion-easing-standard) forwards; }
  @keyframes close { to { transform: scale(0.94) translateY(-6px); } }
  @keyframes glass-out { to { opacity: 0; } }
  @keyframes content-out { to { opacity: 0; filter: blur(12px); } }
  @keyframes close-fade { to { opacity: 0; transform: scale(0.94) translateY(-6px); filter: blur(10px); } }
  :host-context([data-reduce-transparency='true'])::before { backdrop-filter: none; background: var(--kite-theme-bg-surface-strong); }
  .row { display: flex; align-items: center; gap: 12px; }
  .grow { flex: 1; min-width: 0; }
  .muted { color: var(--kite-theme-text-secondary); font-size: 13px; }
  h2 { margin: 0; font: 600 17px/1.3 var(--kite-font-family-ui); }
  .badge { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; background: var(--kite-theme-accent-lavender); color: var(--kite-theme-accent-default); flex: none; }
  .link { all: unset; cursor: pointer; color: var(--kite-theme-text-link); font: 500 13px/1 var(--kite-font-family-ui); }
  .link:hover { text-decoration: underline; }
  hr { border: none; border-top: 1px solid var(--kite-theme-border-subtle); margin: 14px 0; }
`];

const TRACKER_LEVELS = [{ value: 'strict', label: 'Strict' }, { value: 'standard', label: 'Standard' }, { value: 'off', label: 'Off' }];
const FINGERPRINT_MODES = [{ value: 'randomize', label: 'Randomize' }, { value: 'strict', label: 'Strict' }, { value: 'off', label: 'Off' }];
const COOKIE_MODES = [{ value: 'block-third-party', label: 'Cross-site' }, { value: 'block-all', label: 'All' }, { value: 'allow', label: 'None' }];
const HTTPS_MODES = [{ value: 'upgrade', label: 'Upgrade' }, { value: 'only', label: 'HTTPS only' }, { value: 'off', label: 'Off' }];

export class ShieldPanel extends LitElement {
  static properties = {
    host: { type: String }, blocked: { type: Number }, shown: { state: true }, settings: { state: true }, custom: { state: true },
    view: { state: true }, controlsOpen: { state: true }, items: { state: true },
  };
  host = '';
  blocked = 0;
  shown = 0;
  settings: SiteShield | null = null;
  custom = false;
  view: 'main' | 'blocked' = 'main';
  controlsOpen = false;
  items: BlockedItem[] = [];
  private agents = new UserAgentStore();
  private customAgent = false;
  private raf = 0;
  static styles = [...panelBase, css`
    :host { width: 380px; max-height: min(720px, calc(100vh - 120px)); overflow-y: auto; }
    :host { background: var(--kite-glass-sheen), var(--kite-glass-bg); -webkit-backdrop-filter: var(--kite-glass-filter); backdrop-filter: var(--kite-glass-filter); }
    :host::before { display: none; }
    .agent { grid-column: 2 / 4; display: flex; flex-direction: column; gap: 8px; }
    .agent input { box-sizing: border-box; width: 100%; height: 38px; padding: 0 14px; border: none; border-radius: 12px; background: var(--kite-theme-bg-surface-strong); color: inherit; font: 400 12.5px/1.2 var(--kite-font-family-mono); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); }
    :host([closing]) { animation: close-fade 200ms var(--kite-motion-easing-standard) forwards; }
    .counter { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 14px; width: 100%; margin-top: 16px; padding: 16px 18px; border-radius: 22px; cursor: pointer;
      background: var(--kite-theme-bg-surface-sunken); transition: background var(--kite-motion-duration-fast); }
    .counter:hover:not([disabled]) { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 45%, var(--kite-theme-bg-surface-sunken)); }
    .counter[disabled] { cursor: default; }
    .count { font: 700 44px/1 var(--kite-font-family-ui); letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
    .counter .grow { font-size: 14px; color: var(--kite-theme-text-secondary); }
    .counter kite-icon { color: var(--kite-theme-text-secondary); }
    .toggle-controls { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: 12px; width: 100%; margin-top: 14px; padding: 10px 4px; border-radius: 14px; font: 600 14px/1.3 var(--kite-font-family-ui); color: var(--kite-theme-text-link); }
    .toggle-controls .chev { margin-left: auto; transition: transform var(--kite-motion-duration-fast) var(--kite-motion-easing-standard); }
    .toggle-controls[aria-expanded='true'] .chev { transform: rotate(180deg); }
    .controls { display: flex; flex-direction: column; gap: 4px; margin-top: 4px; }
    .control { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; align-items: center; column-gap: 12px; row-gap: 10px; padding: 12px 4px; border-top: 1px solid var(--kite-theme-border-subtle); }
    .control > kite-icon { color: var(--kite-theme-text-secondary); align-self: start; margin-top: 1px; }
    .control .label { font: 500 14px/1.35 var(--kite-font-family-ui); }
    .control .hint { margin-top: 3px; font-size: 12.5px; line-height: 1.4; color: var(--kite-theme-text-secondary); }
    .control kite-segmented { grid-column: 2 / 4; }
    .chip { display: inline-grid; place-items: center; min-width: 22px; height: 20px; padding: 0 7px; margin-left: 6px; border-radius: 999px; font: 600 12px/1 var(--kite-font-family-ui); vertical-align: 1px;
      background: color-mix(in srgb, var(--kite-theme-accent-lavender) 70%, transparent); }
    .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 16px; }
    .actions button { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; height: 42px; border-radius: 999px; font: 600 14px/1 var(--kite-font-family-ui);
      background: var(--kite-theme-bg-surface-sunken); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); }
    .actions button:hover { box-shadow: inset 0 0 0 1px var(--kite-ui-accent); }
    .foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 14px; }
    .back { all: unset; cursor: pointer; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; flex: none; }
    .back:hover { background: var(--kite-theme-bg-surface-sunken); }
    .blocked { list-style: none; margin: 14px 0 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
    .blocked li { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 14px; background: var(--kite-theme-bg-surface-sunken); font-size: 13.5px; }
    .blocked .host { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--kite-font-family-mono); font-size: 12.5px; }
    .off .counter, .off .controls { opacity: 0.45; pointer-events: none; }
  `];

  connectedCallback() {
    super.connectedCallback();
    this.load();
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 700);
      this.shown = Math.round(this.blocked * (1 - (1 - t) ** 3));
      if (t < 1) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  disconnectedCallback() { super.disconnectedCallback(); cancelAnimationFrame(this.raf); }

  private async load() {
    const prefs = await bridge().getPrefs();
    this.controlsOpen = prefs['shield.panelControlsOpen'] === true;
    if (!this.host || this.host.startsWith('kite')) return;
    const { settings, custom } = await bridge().getSiteShield(this.host);
    this.settings = settings;
    this.custom = custom;
  }

  private async change(patch: Partial<SiteShield>) {
    this.settings = await bridge().setSiteShield(this.host, patch);
    this.custom = (await bridge().getSiteShield(this.host)).custom;
  }

  private async reset() {
    this.settings = await bridge().resetSiteShield(this.host);
    this.custom = false;
  }

  private toggleControls() {
    this.controlsOpen = !this.controlsOpen;
    bridge().setPref('shield.panelControlsOpen', this.controlsOpen);
  }

  private async showBlocked() {
    this.items = await bridge().getBlocked(this.host, this.blocked);
    this.view = 'blocked';
  }

  private open(url: string) {
    this.dispatchEvent(new CustomEvent('menu-action', { detail: url, bubbles: true, composed: true }));
  }

  private setAgent(preset: string, value = '') {
    this.customAgent = preset === 'custom';
    if (preset === 'custom' && !value) { this.requestUpdate(); return; }
    this.agents.set(this.host, preset, value);
    this.requestUpdate();
    this.dispatchEvent(new CustomEvent('menu-action', { detail: 'reload-site', bubbles: true, composed: true }));
  }

  private renderAgent() {
    const choice = this.agents.get(this.host);
    const preset = this.customAgent ? 'custom' : choice.preset;
    const options = [...USER_AGENT_PRESETS.map((item) => ({ value: item.id, label: item.label })), { value: 'custom', label: 'Custom…' }];
    return this.control('browser', 'Browser identity', 'What Kite tells this site it is. Change it only if a site refuses Kite: an unusual mix makes you easier to recognise.',
      html`<div class="agent"><kite-select label="Browser identity" .value=${preset} .options=${options} @change=${(e: CustomEvent) => this.setAgent(String(e.detail))}></kite-select>
        ${preset === 'custom' ? html`<input aria-label="Custom user agent" placeholder="Paste a user agent and press Enter" .value=${choice.preset === 'custom' ? choice.value : ''} @change=${(e: Event) => this.setAgent('custom', (e.target as HTMLInputElement).value)} />` : nothing}</div>`,
      choice.preset !== 'default' ? html`<span class="chip">Changed</span>` : nothing);
  }

  private control(icon: string, label: string, hint: string, field: unknown, extra: unknown = nothing) {
    return html`<div class="control"><kite-icon name=${icon} size="20"></kite-icon><div><div class="label">${label}${extra}</div>${hint ? html`<div class="hint">${hint}</div>` : nothing}</div>${field}</div>`;
  }

  private renderBlocked() {
    return html`<div class="row"><button class="back" aria-label="Back" @click=${() => (this.view = 'main')}><kite-icon name="back" size="18"></kite-icon></button>
      <div class="grow"><h2>Blocked on this site</h2><div class="muted">${this.host}</div></div></div>
      ${this.items.length
        ? html`<ul class="blocked">${this.items.map((item) => html`<li><span class="host">${item.host}</span><span class="muted">${item.kind}</span></li>`)}</ul>`
        : html`<p class="muted" style="margin-top:14px">Nothing has been blocked on this page yet.</p>`}`;
  }

  render() {
    if (this.view === 'blocked') return this.renderBlocked();
    const local = this.host.startsWith('kite') || !this.host;
    const s = this.settings;
    const on = local || Boolean(s?.on);
    const count = local || !on ? 0 : this.shown;
    return html`<div class=${on ? '' : 'off'}>
      <div class="row"><span class="badge"><kite-icon name=${on ? 'shield-check' : 'shield'} size="22"></kite-icon></span>
        <div class="grow"><h2>${local ? 'Kite page' : on ? 'Kite Shield is on' : 'Shield is off for this site'}</h2><div class="muted">${this.host || 'kite://newtab'}</div></div>
        ${local || !s ? nothing : html`<kite-switch label="Shield for this site" ?checked=${s.on} @change=${(e: CustomEvent) => this.change({ on: e.detail })}></kite-switch>`}</div>
      <button class="counter" ?disabled=${local || !on || !this.blocked} @click=${() => this.showBlocked()} aria-label=${`${count} trackers and ads blocked. Show the list`}>
        <span class="count">${count}</span>
        <span class="grow">${local ? 'Kite’s own pages never load trackers' : count === 1 ? 'tracker or ad blocked on this site' : 'trackers and ads blocked on this site'}</span>
        ${!local && on && this.blocked ? html`<kite-icon name="chevron-right" size="18"></kite-icon>` : nothing}
      </button>
      ${local || !s ? nothing : html`
        <button class="toggle-controls" aria-expanded=${String(this.controlsOpen)} aria-controls="controls" @click=${() => this.toggleControls()}>
          <kite-icon name="settings" size="18"></kite-icon>Controls for this site${this.custom ? html`<span class="chip">Custom</span>` : nothing}<kite-icon class="chev" name="chevron-down" size="18"></kite-icon>
        </button>
        ${this.controlsOpen ? html`<div class="controls" id="controls">
          ${this.control('filter', 'Trackers and ads', 'Strict blocks more but may break parts of a site.',
            html`<kite-segmented label="Trackers and ads" .value=${s.trackers} .options=${TRACKER_LEVELS} @change=${(e: CustomEvent) => this.change({ trackers: e.detail })}></kite-segmented>`,
            this.blocked ? html`<span class="chip">${this.blocked}</span>` : nothing)}
          ${this.control('code', 'Block scripts', 'Stops all JavaScript here. Most sites need it to work.',
            html`<kite-switch label="Block scripts" ?checked=${s.scripts} @change=${(e: CustomEvent) => this.change({ scripts: e.detail })}></kite-switch>`)}
          ${this.control('fingerprint', 'Fingerprint protection', 'Randomize gives this site slightly different details each visit.',
            html`<kite-segmented label="Fingerprint protection" .value=${s.fingerprinting} .options=${FINGERPRINT_MODES} @change=${(e: CustomEvent) => this.change({ fingerprinting: e.detail })}></kite-segmented>`)}
          ${this.control('cookie', 'Block cookies', 'Cross-site stops other sites following you here. All may sign you out.',
            html`<kite-segmented label="Block cookies" .value=${s.cookies} .options=${COOKIE_MODES} @change=${(e: CustomEvent) => this.change({ cookies: e.detail })}></kite-segmented>`)}
          ${this.control('lock', 'Secure connection', '',
            html`<kite-segmented label="Secure connection" .value=${s.https} .options=${HTTPS_MODES} @change=${(e: CustomEvent) => this.change({ https: e.detail })}></kite-segmented>`)}
          ${this.control('broom', 'Forget this site when I close it', 'Deletes its cookies and saved data when its last tab closes.',
            html`<kite-switch label="Forget this site when I close it" ?checked=${s.forget} @change=${(e: CustomEvent) => this.change({ forget: e.detail })}></kite-switch>`)}
          ${this.renderAgent()}
        </div>` : nothing}
      `}
      <div class="actions">
        <button @click=${() => this.open('kite://settings#shield')}><kite-icon name="filter" size="18"></kite-icon>Filter lists</button>
        <button @click=${() => this.open('kite://settings#shield')}><kite-icon name="settings" size="18"></kite-icon>All settings</button>
      </div>
      ${local || !s ? nothing : html`<div class="foot">
        <button class="link" @click=${() => this.change({ on: false })}>Site broken? Turn Shield off here</button>
        ${this.custom ? html`<button class="link" @click=${() => this.reset()}>Use my defaults</button>` : nothing}
      </div>`}
    </div>`;
  }
}

type VpnStatus = 'off' | 'connecting' | 'on';
const VPN_SKY: Record<VpnStatus, string> = {
  off: 'linear-gradient(180deg, var(--kite-theme-bg-sky-bottom), var(--kite-theme-bg-surface-sunken))',
  connecting: 'linear-gradient(180deg, color-mix(in srgb, var(--kite-theme-accent-lavender) 80%, transparent), var(--kite-theme-bg-sky-bottom))',
  on: 'linear-gradient(180deg, var(--kite-theme-bg-sky-top), #FFE3EC 65%, #FFD98A)',
};

export class VpnPanel extends LitElement {
  static properties = { status: { type: String, reflect: true }, hasAccount: { type: Boolean } };
  status: VpnStatus = 'off';
  hasAccount = true;
  private timer = 0;
  static styles = [...panelBase, css`
    .sky { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 12px; height: 220px; margin-top: 16px; padding-bottom: 20px; border-radius: 22px; overflow: hidden;
      transition: background 1.2s var(--kite-motion-easing-standard); }
    :host-context([data-theme='twilight']) .sky.on, :host-context([data-theme='oled']) .sky.on { background: linear-gradient(180deg, #141B3D, #3A3470 60%, #F3A6C8) !important; }
    .scene { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; overflow: visible; }
    .cloud { fill: #fff; opacity: 0.55; animation: drift 38s linear infinite; }
    .cloud.far { opacity: 0.35; animation-duration: 56s; animation-delay: -20s; }
    @keyframes drift { from { transform: translateX(-120px); } to { transform: translateX(380px); } }
    .line { fill: none; stroke: var(--kite-theme-text-primary); stroke-width: 1.25; stroke-linecap: round; opacity: 0.35;
      d: path('M100 178 C 122 212, 168 186, 180 122'); transition: d 1.4s cubic-bezier(0.34, 1.2, 0.64, 1); }
    .connecting .line { d: path('M202 88 C 200 104, 186 110, 180 122'); }
    .on .line { d: path('M230 60 C 224 88, 194 102, 180 122'); opacity: 0.5; }
    .anchor { transform: translate(100px, 178px); transition: transform 1.4s cubic-bezier(0.34, 1.2, 0.64, 1); }
    .connecting .anchor { transform: translate(202px, 88px); }
    .on .anchor { transform: translate(230px, 60px); }
    .body { transform: rotate(-78deg) scale(0.78); transition: transform 1.4s cubic-bezier(0.34, 1.2, 0.64, 1); }
    .connecting .body { animation: flutter 0.9s ease-in-out infinite; }
    .on .body { animation: soar 4.5s ease-in-out infinite; }
    @keyframes flutter { 0%, 100% { transform: rotate(-16deg); } 50% { transform: rotate(10deg); } }
    @keyframes soar { 0%, 100% { transform: rotate(6deg); } 50% { transform: rotate(-4deg) translateY(-2px); } }
    .tail { transform-origin: 0 16px; }
    .connecting .tail, .on .tail { animation: sway 1.6s ease-in-out infinite; }
    @keyframes sway { 0%, 100% { transform: rotate(8deg); } 50% { transform: rotate(-10deg); } }
    :host-context([data-motion='off']) .scene *, :host-context([data-motion='reduced']) .cloud, :host-context([data-motion='reduced']) .tail { animation: none !important; transition: none !important; }
    .power { position: relative; display: grid; place-items: center; width: 72px; height: 72px; border-radius: 50%; border: none; cursor: pointer; z-index: 1;
      background: var(--kite-theme-bg-surface-strong); color: var(--kite-theme-accent-default); box-shadow: inset 0 0 0 2px var(--kite-theme-border-subtle), 0 8px 20px -8px var(--kite-theme-shadow-color);
      transition: background 300ms, box-shadow 300ms, transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1); }
    .power:active { transform: scale(0.94); }
    .on .power { background: var(--kite-ui-accent-strong); color: var(--kite-theme-text-on-accent); box-shadow: 0 0 32px -4px var(--kite-theme-accent-default); }
    .on .power::after { content: ''; position: absolute; inset: 0; border-radius: 50%; border: 2px solid var(--kite-theme-accent-default); animation: ripple 1s ease-out 1; }
    @keyframes ripple { to { transform: scale(1.8); opacity: 0; } }
    .connecting .power { box-shadow: inset 0 0 0 2px var(--kite-theme-accent-default); }
    .status { position: relative; z-index: 1; font: 500 14px/1 var(--kite-font-family-ui); }
    .on .status { color: #0E1A33; }
    .loc { margin-top: 14px; padding: 12px 14px; border-radius: 18px; background: var(--kite-theme-bg-surface-sunken); }
    .loc kite-icon { color: var(--kite-theme-accent-default); }
    .fine { margin-top: 12px; font-size: 12px; line-height: 1.5; color: var(--kite-theme-text-secondary); }
  `];
  disconnectedCallback() { super.disconnectedCallback(); clearTimeout(this.timer); }
  private toggle() {
    clearTimeout(this.timer);
    if (this.status === 'off') {
      this.status = 'connecting';
      this.emit();
      this.timer = window.setTimeout(() => { this.status = 'on'; this.emit(); }, 1600);
    } else {
      this.status = 'off';
      this.emit();
    }
  }
  private emit() { this.dispatchEvent(new CustomEvent('vpn-status', { detail: this.status, bubbles: true, composed: true })); }
  render() {
    const label = { off: 'Not connected', connecting: 'Connecting…', on: 'Protected by Mullvad' }[this.status];
    return html`
      <div class="row"><kite-icon name="vpn" size="20" style="color:var(--kite-theme-accent-default)"></kite-icon><h2 class="grow">VPN</h2><span class="muted">Mullvad account</span></div>
      <div class="sky ${this.status}" style="background:${VPN_SKY[this.status]}">
        <svg class="scene" viewBox="0 0 360 240" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
          <g class="cloud"><ellipse cx="40" cy="46" rx="26" ry="9"/><ellipse cx="52" cy="39" rx="14" ry="10"/><ellipse cx="32" cy="41" rx="10" ry="7"/></g>
          <g class="cloud far"><ellipse cx="10" cy="96" rx="20" ry="6"/><ellipse cx="18" cy="91" rx="10" ry="7"/></g>
          <path class="line"/>
          <g class="anchor"><g transform="scale(1.4)"><g class="body">
            <g class="tail">
              <path d="M0 16c-7 8 7 13 0 21s-7 13 0 20" fill="none" stroke="#F3A6C8" stroke-width="1.5" stroke-linecap="round"/>
              <path d="M0 27l-5-3v6zM0 27l5-3v6z" fill="#FFD98A"/><path d="M0 47l-5-3v6zM0 47l5-3v6z" fill="#F3A6C8"/>
            </g>
            <path d="M0-30L-16-14H0z" fill="#BFDDFF"/><path d="M0-30L16-14H0z" fill="#6FB1FF"/>
            <path d="M-16-14L0 16V-14z" fill="#6FB1FF"/><path d="M16-14L0 16V-14z" fill="#2F6BFF"/>
            <path d="M0-30V16M-16-14H16" stroke="#fff" stroke-opacity="0.75" stroke-width="1" stroke-linecap="round"/>
            <circle r="1.6" fill="#fff"/>
          </g></g></g>
        </svg>
        <button class="power" aria-label=${this.status === 'off' ? 'Connect' : 'Disconnect'} aria-pressed=${String(this.status !== 'off')} @click=${this.toggle}><kite-icon name="power" size="30"></kite-icon></button>
        <span class="status" role="status">${label}</span>
      </div>
      <div class="row loc"><kite-icon name="location" size="18"></kite-icon><div class="grow"><div style="font-weight:500;font-size:14px">Sweden · Stockholm</div><div class="muted">${this.status === 'on' ? 'Exit verified' : 'Fastest in country'}</div></div><kite-icon name="chevron-right" size="18" style="color:var(--kite-theme-text-secondary)"></kite-icon></div>
      <div class="row" style="margin-top:12px"><span class="muted grow">23 days left</span><button class="link">Get Mullvad ↗</button></div>
      <div class="fine">Tunnels Kite’s traffic only. Works with Mullvad VPN. Kite is not affiliated with or endorsed by Mullvad VPN AB.</div>`;
  }
}

interface MenuEntry { icon: string; label: string; keys?: string; action?: string; sub?: MenuEntry[]; heading?: boolean }
export interface ClosedEntry { title: string; icon: string }
export type SidebarMode = 'on' | 'autohide' | 'off';

const SUBMENUS: Record<string, MenuEntry[]> = {
  passwords: [
    { icon: 'key', label: 'Passwords', action: 'kite://settings#passwords' },
    { icon: 'location', label: 'Addresses and more', action: 'kite://settings#passwords' },
    { icon: 'lock', label: 'Payment methods', action: 'kite://settings#passwords' },
  ],
  bookmarks: [
    { icon: 'bookmark-add', label: 'Bookmark this tab', keys: 'Ctrl D', action: 'bookmark' },
    { icon: 'bookmarks', label: 'Bookmark all tabs', keys: 'Ctrl Shift D', action: 'bookmark-all' },
    { icon: 'tabs-horizontal', label: 'Show or hide bookmarks bar', keys: 'Ctrl Shift B', action: 'bookmarks-bar' },
    { icon: 'bookmarks', label: 'Bookmark manager', keys: 'Ctrl Shift O', action: 'kite://bookmarks' },
    { icon: 'downloads', label: 'Import bookmarks and settings', action: 'kite://settings#start' },
  ],
  extensions: [
    { icon: 'extensions', label: 'Manage extensions', action: 'kite://extensions' },
    { icon: 'globe', label: 'Visit the Chrome Web Store', action: 'https://chromewebstore.google.com/' },
  ],
  find: [
    { icon: 'find', label: 'Find…', keys: 'Ctrl F', action: 'find' },
    { icon: 'copy', label: 'Cut', keys: 'Ctrl X', action: 'cut' },
    { icon: 'copy', label: 'Copy', keys: 'Ctrl C', action: 'copy' },
    { icon: 'copy', label: 'Paste', keys: 'Ctrl V', action: 'paste' },
  ],
  share: [
    { icon: 'downloads', label: 'Save page as…', keys: 'Ctrl S', action: 'save' },
    { icon: 'copy', label: 'Copy link', action: 'copy-link' },
    { icon: 'browser', label: 'Install page as app…', action: 'install' },
  ],
  tools: [
    { icon: 'note', label: 'Scratchpad', keys: 'Ctrl Shift E', action: 'scratchpad' },
    { icon: 'file', label: 'Open a file…', keys: 'Ctrl O', action: 'open-file' },
    { icon: 'camera', label: 'Screenshot', keys: 'Ctrl Shift S', action: 'screenshot' },
    { icon: 'reader', label: 'Reader view', action: 'reader' },
    { icon: 'split-view', label: 'Split view', action: 'split' },
    { icon: 'window', label: 'Name window…', action: 'name-window' },
    { icon: 'bolt', label: 'Task manager', keys: 'Shift Esc', action: 'task-manager' },
    { icon: 'command', label: 'Developer tools', keys: 'Ctrl Shift I', action: 'devtools' },
  ],
  help: [
    { icon: 'help', label: 'Help center', action: 'kite://help' },
    { icon: 'sparkle', label: 'What’s new', action: 'kite://whats-new' },
    { icon: 'info', label: 'About Kite', action: 'kite://settings#about' },
  ],
};

export class MainMenu extends LitElement {
  static properties = { containers: { attribute: false }, zoom: { type: Number }, sidebar: { type: String }, vpn: { type: String }, closed: { attribute: false }, open: { state: true }, openTop: { state: true } };
  containers: Container[] = [];
  zoom = 1;
  sidebar: SidebarMode = 'off';
  vpn = 'off';
  closed: ClosedEntry[] = [];
  open = '';
  openTop = 0;
  private hoverTimer = 0;

  static styles = [...panelBase, css`
    :host { width: 320px; padding: 6px; border-radius: 22px; }
    .item { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 12px; width: 100%; height: 34px; padding: 0 12px; border-radius: 11px; cursor: pointer; font: 400 14px/1 var(--kite-font-family-ui); white-space: nowrap; }
    .item:hover, .item:focus-visible, .item[aria-expanded='true'] { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 70%, transparent); }
    .item:focus-visible { box-shadow: inset 0 0 0 2px var(--kite-theme-focus-ring); }
    kite-icon { color: var(--kite-theme-text-secondary); flex: none; }
    .end { flex: none; margin-left: auto; display: flex; align-items: center; gap: 6px; font: 400 12px/1 var(--kite-font-family-mono); color: var(--kite-theme-text-secondary); }
    .state { font: 500 12px/1 var(--kite-font-family-ui); padding: 4px 9px; border-radius: 999px; background: var(--kite-theme-bg-surface-sunken); }
    .state.on { background: color-mix(in srgb, #2DA37A 18%, transparent); color: #1E7A5A; }
    hr { margin: 5px 10px; }
    .row { display: flex; align-items: center; gap: 12px; height: 38px; padding: 0 6px 0 12px; font: 400 14px/1 var(--kite-font-family-ui); }
    .seg { margin-left: auto; display: flex; padding: 3px; gap: 2px; border-radius: 999px; background: var(--kite-theme-bg-surface-sunken); }
    .seg button { all: unset; cursor: pointer; padding: 6px 10px; border-radius: 999px; font: 500 12px/1 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); }
    .seg button[aria-pressed='true'] { background: var(--kite-theme-bg-surface-strong); color: var(--kite-theme-text-primary); box-shadow: 0 1px 3px rgb(7 11 28 / 0.15); }
    .seg button:focus-visible, .zoom button:focus-visible { box-shadow: inset 0 0 0 2px var(--kite-theme-focus-ring); }
    .zoom { margin-left: auto; display: flex; align-items: center; gap: 2px; }
    .zoom button { all: unset; display: grid; place-items: center; width: 30px; height: 30px; border-radius: 10px; cursor: pointer; color: var(--kite-theme-text-secondary); }
    .zoom button:hover { background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-primary); }
    .zoom output { min-width: 48px; text-align: center; font: 500 13px/1 var(--kite-font-family-ui); font-variant-numeric: tabular-nums; }
    .zoom .split { width: 1px; height: 20px; margin: 0 4px; background: var(--kite-theme-border-subtle); }
    .sub { position: absolute; right: calc(100% + 6px); width: 320px; padding: 6px; border-radius: 18px; background: var(--kite-glass-sheen), var(--kite-glass-bg); -webkit-backdrop-filter: var(--kite-glass-filter); backdrop-filter: var(--kite-glass-filter);
      box-shadow: inset 0 0 0 1px var(--kite-theme-border-luminous), 0 20px 48px -18px rgb(7 11 28 / 0.45); animation: slide var(--kite-motion-duration-base) var(--kite-motion-easing-standard); }
    @keyframes slide { from { opacity: 0; transform: translateX(6px) scale(0.96); filter: blur(8px); } }
    .heading { padding: 10px 12px 6px; font: 600 11px/1 var(--kite-font-family-ui); letter-spacing: 0.06em; text-transform: uppercase; color: var(--kite-theme-text-secondary); }
    .empty { padding: 4px 12px 10px; font-size: 13px; color: var(--kite-theme-text-secondary); }
    .title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  `];

  private emit(action: string) {
    this.dispatchEvent(new CustomEvent('menu-action', { detail: action, bubbles: true, composed: true }));
  }

  private toggleSub(id: string, row: HTMLElement, focusFirst = false) {
    this.open = this.open === id && !focusFirst ? '' : id;
    this.openTop = row.offsetTop - 6;
    if (focusFirst) this.updateComplete.then(() => (this.renderRoot.querySelector('.sub .item') as HTMLElement | null)?.focus());
  }

  private hover(id: string, e: PointerEvent) {
    clearTimeout(this.hoverTimer);
    const row = e.currentTarget as HTMLElement;
    this.hoverTimer = window.setTimeout(() => { if (this.open !== id) { this.open = id; this.openTop = row.offsetTop - 6; } }, id ? 140 : 260);
  }

  private onKey(e: KeyboardEvent) {
    const target = e.composedPath()[0] as HTMLElement;
    const inSub = Boolean(target.closest?.('.sub'));
    const list = [...this.renderRoot.querySelectorAll<HTMLElement>(inSub ? '.sub .item' : '.main > .item')];
    const i = list.indexOf(target);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus();
    } else if (inSub && (e.key === 'ArrowRight' || e.key === 'Escape')) {
      e.preventDefault();
      e.stopPropagation();
      const id = this.open;
      this.open = '';
      this.updateComplete.then(() => (this.renderRoot.querySelector(`[data-sub="${id}"]`) as HTMLElement | null)?.focus());
    }
  }

  firstUpdated() {
    (this.renderRoot.querySelector('.main > .item') as HTMLElement | null)?.focus();
  }

  private item(entry: MenuEntry) {
    return html`<button class="item" role="menuitem" @click=${() => entry.action && this.emit(entry.action)}>
      <kite-icon name=${entry.icon} size="18"></kite-icon><span class="title">${entry.label}</span>${entry.keys ? html`<span class="end">${entry.keys}</span>` : nothing}
    </button>`;
  }

  private parent(id: string, icon: string, label: string) {
    return html`<button class="item" role="menuitem" aria-haspopup="menu" aria-expanded=${String(this.open === id)} data-sub=${id}
      @pointerenter=${(e: PointerEvent) => this.hover(id, e)} @click=${(e: Event) => this.toggleSub(id, e.currentTarget as HTMLElement)}
      @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); this.toggleSub(id, e.currentTarget as HTMLElement, true); } }}>
      <kite-icon name=${icon} size="18"></kite-icon>${label}<span class="end"><kite-icon name="chevron-right" size="16"></kite-icon></span>
    </button>`;
  }

  private plain(e: PointerEvent) { this.hover('', e); }

  private renderSub() {
    if (!this.open) return nothing;
    if (this.open === 'containers') {
      return html`<div class="sub" role="menu" style="top:${this.openTop}px" @pointerenter=${() => clearTimeout(this.hoverTimer)} @keydown=${this.onKey}>
        ${this.containers.map((c) => html`<button class="item" role="menuitem" @click=${() => this.emit(`container-tab:${c.id}`)}><kite-icon name=${c.icon} size="18" style="color:${CONTAINER_COLORS[c.color]}"></kite-icon><span class="title">${c.name}</span></button>`)}
        <hr />${this.item({ icon: 'settings', label: 'Manage containers', action: 'kite://settings#tabs' })}
      </div>`;
    }
    let entries = SUBMENUS[this.open] ?? [];
    if (this.open === 'history') {
      entries = [{ icon: 'history', label: 'Show all history', keys: 'Ctrl H', action: 'kite://history' }, { icon: 'trash', label: 'Delete browsing data…', keys: 'Ctrl Shift Del', action: 'kite://settings#privacy' }];
    }
    return html`<div class="sub" role="menu" style="top:${this.openTop}px" @pointerenter=${() => clearTimeout(this.hoverTimer)} @keydown=${this.onKey}>
      ${entries.map((e) => this.item(e))}
      ${this.open === 'history' ? html`<hr /><div class="heading">Recently closed</div>
        ${this.closed.length ? this.closed.slice(0, 8).map((c, i) => html`<button class="item" role="menuitem" @click=${() => this.emit(`reopen:${i}`)}><kite-icon name=${c.icon} size="18"></kite-icon><span class="title">${c.title}</span>${i === 0 ? html`<span class="end">Ctrl Shift T</span>` : nothing}</button>`) : html`<div class="empty">Tabs you close show up here.</div>`}` : nothing}
    </div>`;
  }

  render() {
    const vpnLabel = this.vpn === 'on' ? 'Protected' : this.vpn === 'connecting' ? 'Connecting' : 'Off';
    const modes: Array<[SidebarMode, string]> = [['on', 'On'], ['autohide', 'Autohide'], ['off', 'Off']];
    return html`<div class="main" role="menu" aria-label="Kite menu" @keydown=${this.onKey}>
      <button class="item" role="menuitem" @pointerenter=${this.plain} @click=${() => this.emit('new-tab')}><kite-icon name="tab-new" size="18"></kite-icon>New tab<span class="end">Ctrl T</span></button>
      <button class="item" role="menuitem" @pointerenter=${this.plain} @click=${() => this.emit('new-window')}><kite-icon name="window" size="18"></kite-icon>New window<span class="end">Ctrl N</span></button>
      <button class="item" role="menuitem" @pointerenter=${this.plain} @click=${() => this.emit('private')}><kite-icon name="private" size="18"></kite-icon>New private window<span class="end">Ctrl Shift N</span></button>
      ${this.containers.length ? this.parent('containers', 'tab-new', 'New container tab') : nothing}
      <button class="item" role="menuitem" @pointerenter=${this.plain} @click=${() => this.emit('workspaces')}><kite-icon name="layers" size="18"></kite-icon>Workspaces</button>
      <hr />
      <button class="item" role="menuitem" @pointerenter=${this.plain} @click=${() => this.emit('vpn')}><kite-icon name="vpn" size="18"></kite-icon>VPN<span class="end"><span class="state ${this.vpn === 'on' ? 'on' : ''}">${vpnLabel}</span></span></button>
      <hr />
      <div class="row" @pointerenter=${this.plain}><kite-icon name="sidebar" size="18"></kite-icon>Sidebar
        <div class="seg" role="radiogroup" aria-label="Sidebar">${modes.map(([id, label]) => html`<button role="radio" aria-checked=${String(this.sidebar === id)} aria-pressed=${String(this.sidebar === id)} @click=${() => this.emit(`sidebar:${id}`)}>${label}</button>`)}</div>
      </div>
      <hr />
      ${this.parent('passwords', 'key', 'Passwords and autofill')}
      ${this.parent('history', 'history', 'History')}
      ${this.parent('bookmarks', 'bookmarks', 'Bookmarks and lists')}
      <button class="item" role="menuitem" @pointerenter=${this.plain} @click=${() => this.emit('kite://downloads')}><kite-icon name="downloads" size="18"></kite-icon>Downloads<span class="end">Ctrl J</span></button>
      ${this.parent('extensions', 'extensions', 'Extensions')}
      <button class="item" role="menuitem" @pointerenter=${this.plain} @click=${() => this.emit('kite://settings#privacy')}><kite-icon name="trash" size="18"></kite-icon>Delete browsing data…<span class="end">Ctrl Shift Del</span></button>
      <hr />
      <div class="row" @pointerenter=${this.plain}><kite-icon name="zoom" size="18"></kite-icon>Zoom
        <div class="zoom">
          <button aria-label="Zoom out" @click=${() => this.emit('zoom-out')}><kite-icon name="minus" size="16"></kite-icon></button>
          <output aria-live="polite" @dblclick=${() => this.emit('zoom-reset')} title="Double-click to reset">${Math.round(this.zoom * 100)}%</output>
          <button aria-label="Zoom in" @click=${() => this.emit('zoom-in')}><kite-icon name="plus" size="16"></kite-icon></button>
          <span class="split"></span>
          <button aria-label="Full screen" @click=${() => this.emit('fullscreen')}><kite-icon name="fullscreen" size="16"></kite-icon></button>
        </div>
      </div>
      <hr />
      <button class="item" role="menuitem" @pointerenter=${this.plain} @click=${() => this.emit('print')}><kite-icon name="printer" size="18"></kite-icon>Print…<span class="end">Ctrl P</span></button>
      ${this.parent('find', 'find', 'Find and edit')}
      ${this.parent('share', 'share', 'Save and share')}
      ${this.parent('tools', 'tools', 'More tools')}
      <hr />
      ${this.parent('help', 'help', 'Help')}
      <button class="item" role="menuitem" @pointerenter=${this.plain} @click=${() => this.emit('kite://settings')}><kite-icon name="settings" size="18"></kite-icon>Settings<span class="end">Ctrl ,</span></button>
      <button class="item" role="menuitem" @pointerenter=${this.plain} @click=${() => this.emit('exit')}><kite-icon name="exit" size="18"></kite-icon>Exit<span class="end">Ctrl Shift Q</span></button>
    </div>
    ${this.renderSub()}`;
  }
}

export class DownloadsBubble extends LitElement {
  static properties = { items: { state: true } };
  items: DownloadItem[] = [];
  private off?: () => void;
  static styles = [...panelBase, css`
    .item { padding: 10px 0; }
    .item + .item { border-top: 1px solid var(--kite-theme-border-subtle); }
    .name { font: 500 14px/1.3 var(--kite-font-family-ui); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .bar { height: 4px; margin: 6px 0 4px; border-radius: 2px; background: var(--kite-theme-bg-surface-sunken); overflow: hidden; }
    .bar span { display: block; height: 100%; background: linear-gradient(90deg, var(--kite-theme-accent-default), #F3A6C8); transition: width 250ms linear; }
    .speed { font: 600 12px/1 var(--kite-font-family-mono); color: var(--kite-theme-accent-default); }
  `];
  async connectedCallback() {
    super.connectedCallback();
    this.items = await bridge().getDownloads();
    this.off = bridge().onDownloadsChanged((d) => (this.items = d));
  }
  disconnectedCallback() { super.disconnectedCallback(); this.off?.(); }
  render() {
    const recent = [...this.items].sort((a, b) => b.startTime - a.startTime).slice(0, 4);
    return html`<div class="row"><h2 class="grow">Downloads</h2><button class="link" @click=${() => this.dispatchEvent(new CustomEvent('menu-action', { detail: 'kite://downloads', bubbles: true, composed: true }))}>Show all</button></div>
      ${recent.map((d) => {
        const pct = d.totalBytes ? (d.receivedBytes / d.totalBytes) * 100 : 0;
        const active = d.state === 'in_progress';
        return html`<div class="item"><div class="name">${d.fileName}</div>
          ${active ? html`<div class="bar"><span style="width:${pct}%"></span></div><div class="row muted"><span class="speed">${formatSpeed(d.bytesPerSecond)}</span><span>${formatBytes(d.receivedBytes)} of ${formatBytes(d.totalBytes)}</span><span>${formatEta((d.totalBytes - d.receivedBytes) / Math.max(1, d.bytesPerSecond))}</span></div>`
            : html`<div class="muted">${d.state === 'complete' ? `${formatBytes(d.totalBytes)} · Done` : d.reason ?? d.state}</div>`}</div>`;
      })}`;
  }
}

export function extensionTile(ext: Extension, size = 28) {
  return html`<span class="xt" style="width:${size}px;height:${size}px;border-radius:${Math.round(size / 3.2)}px;font-size:${Math.round(size * 0.45)}px;background:${ext.iconUrl ? 'transparent' : ext.color}" aria-hidden="true">${ext.iconUrl ? html`<img src=${ext.iconUrl} alt="" />` : ext.glyph}</span>`;
}

export const tileStyles = css`
  .xt { display: grid; place-items: center; flex: none; overflow: hidden; color: #0E1A33; font-weight: 600; font-family: var(--kite-font-family-ui); }
  .xt img { width: 100%; height: 100%; object-fit: contain; }
`;

export class ExtensionsPanel extends LitElement {
  static properties = { items: { attribute: false }, host: { type: String } };
  items: Extension[] = [];
  host = '';
  static styles = [...panelBase, tileStyles, css`
    :host { width: 340px; padding: 16px; }
    ul { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
    li { display: flex; align-items: center; gap: 12px; padding: 8px 8px 8px 10px; border-radius: 14px; }
    li:hover { background: var(--kite-theme-bg-surface-sunken); }
    li.off { opacity: 0.55; }
    .name { font: 500 14px/1.3 var(--kite-font-family-ui); }
    .access { font: 400 12px/1.3 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); }
    .pin { all: unset; cursor: pointer; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 10px; color: var(--kite-theme-text-secondary); }
    .pin:hover { background: var(--kite-theme-bg-surface-strong); color: var(--kite-theme-text-primary); }
    .pin[aria-pressed='true'] { color: var(--kite-theme-accent-default); }
    .pin:focus-visible { box-shadow: inset 0 0 0 2px var(--kite-theme-focus-ring); }
    .empty { margin: 14px 0 4px; font-size: 14px; color: var(--kite-theme-text-secondary); }
    .manage { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px; border-radius: 14px; font: 500 14px/1 var(--kite-font-family-ui); }
    .manage:hover { background: var(--kite-theme-bg-surface-sunken); }
  `];

  private access(ext: Extension) {
    if (!ext.enabled) return 'Turned off';
    if (ext.siteAccess === 'all') return `Can read and change ${this.host || 'this site'}`;
    if (ext.siteAccess === 'specific' && ext.sites.some((s) => this.host.endsWith(s))) return `Can read and change ${this.host}`;
    return ext.siteAccess === 'click' ? 'Asks before reading this site' : 'Can’t read this site';
  }

  private manage() { this.dispatchEvent(new CustomEvent('menu-action', { detail: 'kite://extensions', bubbles: true, composed: true })); }

  render() {
    return html`<div class="row"><h2 class="grow">Extensions</h2></div>
      ${this.items.length ? html`<ul>${this.items.map((ext) => html`<li class=${ext.enabled ? '' : 'off'}>
        ${extensionTile(ext)}
        <div class="grow"><div class="name">${ext.name}</div><div class="access">${this.access(ext)}</div></div>
        <button class="pin" aria-pressed=${String(ext.pinned)} aria-label=${ext.pinned ? `Unpin ${ext.name}` : `Pin ${ext.name}`} title=${ext.pinned ? 'Unpin from toolbar' : 'Pin to toolbar'}
          @click=${() => bridge().updateExtension(ext.id, { pinned: !ext.pinned })}><kite-icon name=${ext.pinned ? 'pin' : 'pin-off'} size="18"></kite-icon></button>
      </li>`)}</ul>` : html`<p class="empty">No extensions yet.</p>`}
      <hr />
      <button class="manage" @click=${this.manage}><kite-icon name="settings" size="18"></kite-icon>Manage extensions</button>`;
  }
}

export class ExtensionPopup extends LitElement {
  static properties = { ext: { attribute: false }, host: { type: String } };
  ext?: Extension;
  host = '';
  static styles = [...panelBase, tileStyles, css`
    :host { width: 300px; }
    .body { margin-top: 14px; padding: 18px; border-radius: 18px; background: var(--kite-theme-bg-surface-sunken); font-size: 14px; line-height: 1.5; color: var(--kite-theme-text-secondary); }
  `];
  render() {
    const ext = this.ext;
    if (!ext) return nothing;
    return html`<div class="row">${extensionTile(ext, 32)}<h2 class="grow">${ext.name}</h2></div>
      <div class="body">${ext.enabled ? html`${ext.name} opens its own window here.${ext.siteAccess === 'click' && this.host ? html`<br />Clicking it lets it read <strong>${this.host}</strong> for this visit only.` : nothing}` : 'This extension is turned off.'}</div>`;
  }
}

customElements.define('kite-shield-panel', ShieldPanel);
customElements.define('kite-vpn-panel', VpnPanel);
customElements.define('kite-main-menu', MainMenu);
customElements.define('kite-downloads-bubble', DownloadsBubble);
customElements.define('kite-extensions-panel', ExtensionsPanel);
customElements.define('kite-extension-popup', ExtensionPopup);
