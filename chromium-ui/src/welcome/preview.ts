import { LitElement, css, nothing } from 'lit';
import { html } from '../lib/i18n';
import { greeting } from '../lib/greeting';
import type { Prefs } from '../lib/prefs';
import { skyPreview } from '../settings/widgets';
import { cssGradient, paletteFor } from '../../../motion/sky';

export type PreviewPart = 'tabs' | 'search' | 'shield' | 'home' | '';

const TABS = ['#6FB1FF', '#F3A6C8', '#FFD98A'];
const SHORTCUTS = ['#6FB1FF', '#7C5CFF', '#E0579B', '#F2994A', '#2DA37A'];

export class WelcomePreview extends LitElement {
  static properties = { prefs: { attribute: false }, lit: { type: String }, name: { type: String }, engine: { type: String } };
  prefs: Prefs = {};
  lit: PreviewPart = '';
  name = '';
  engine = '';

  static styles = css`
    :host { display: block; --ease: var(--kite-motion-easing-emphasized); }
    .window { position: relative; display: grid; grid-template: auto 1fr / 0 1fr; aspect-ratio: 4 / 3.3; overflow: hidden; border-radius: 22px; background: var(--kite-theme-bg-surface-strong);
      box-shadow: 0 0 0 1px var(--kite-theme-border-luminous), 0 34px 70px -34px var(--kite-theme-shadow-color); transition: grid-template-columns 620ms var(--ease), background-color 420ms; }
    .window.side { grid-template-columns: 27% 1fr; }
    .bar { grid-column: 1 / -1; display: grid; gap: 7px; padding: 10px 12px; }
    .strip { display: flex; gap: 6px; height: 20px; transition: height 620ms var(--ease), opacity 320ms; }
    .side .strip { height: 0; opacity: 0; }
    .tab { flex: 0 1 26%; display: flex; align-items: center; gap: 6px; padding: 0 8px; border-radius: 8px; background: color-mix(in srgb, var(--kite-theme-text-primary) 5%, transparent); }
    .tab:first-child { background: color-mix(in srgb, var(--kite-ui-accent) 20%, transparent); }
    .dot { flex: none; width: 8px; height: 8px; border-radius: 50%; }
    .line { flex: 1; height: 4px; border-radius: 4px; background: color-mix(in srgb, var(--kite-theme-text-primary) 22%, transparent); }
    .address { display: flex; align-items: center; gap: 8px; height: 26px; padding: 0 6px 0 12px; border-radius: 999px; background: var(--kite-theme-bg-surface-sunken); }
    .address .line { flex: 0 1 34%; }
    .address kite-icon { margin-left: auto; padding: 3px; border-radius: 50%; color: var(--kite-ui-accent); }
    .list { display: grid; align-content: start; gap: 6px; padding: 4px 0 10px 10px; overflow: hidden; opacity: 0; transform: translateX(-16px); transition: opacity 420ms, transform 620ms var(--ease); }
    .side .list { opacity: 1; transform: none; }
    .list .tab { height: 24px; }
    .page { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; min-width: 0; margin: 0 6px 6px; overflow: hidden; border-radius: 16px; }
    .sky { position: absolute; inset: 0; }
    @keyframes sky { from { opacity: 0; } }
    .sky { animation: sky 620ms ease-out both; }
    .hello { position: relative; max-width: 90%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 4px; font: 400 23px/1.2 var(--kite-font-family-display); color: #FFFFFF; text-shadow: 0 1px 14px rgb(7 11 28 / 0.55), 0 1px 3px rgb(7 11 28 / 0.35); }
    .find { position: relative; display: flex; align-items: center; gap: 8px; width: min(74%, 260px); height: 30px; padding: 0 12px; border-radius: 999px; font: 500 11px/1 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary);
      background: color-mix(in srgb, var(--kite-theme-bg-surface-strong) 86%, transparent); box-shadow: 0 0 0 1px var(--kite-theme-border-luminous); }
    .find kite-icon { color: var(--kite-ui-accent); }
    .find span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .marks { position: relative; display: flex; gap: 10px; }
    .marks i { width: 24px; height: 24px; border-radius: 9px; background: color-mix(in srgb, var(--kite-theme-bg-surface-strong) 82%, transparent); display: grid; place-items: center; }
    .marks i::before { content: ''; width: 10px; height: 10px; border-radius: 4px; background: var(--c); }
    @keyframes ring { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--kite-ui-accent) 70%, transparent); } 70%, 100% { box-shadow: 0 0 0 12px transparent; } }
    .now { animation: ring 1.9s ease-out infinite; }
    :host-context([data-motion='off']) *, :host-context([data-motion='reduced']) * { animation: none !important; transition: none !important; }
    @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
  `;

  private tabs() {
    return TABS.map((color) => html`<div class="tab"><span class="dot" style="background:${color}"></span><span class="line"></span></div>`);
  }

  render() {
    const sky = String(this.prefs['ntp.sky'] ?? 'clock');
    const oled = this.prefs['appearance.theme'] === 'oled';
    const now = (part: PreviewPart) => (this.lit === part ? 'now' : '');
    return html`<div class="window ${this.prefs['tabs.layout'] === 'vertical' ? 'side' : ''}" aria-hidden="true">
      <div class="bar"><div class="strip">${this.tabs()}</div>
        <div class="address"><span class="line"></span><kite-icon class=${now('shield')} name="shield" size="16"></kite-icon></div></div>
      <div class="list">${this.tabs()}</div>
      <div class="page">
        <div class="sky" style="background:${sky === 'clock' ? cssGradient(paletteFor('clock', new Date(), oled)) : skyPreview(sky, oled)}"></div>
        ${this.prefs['ntp.greeting'] === false ? nothing : html`<div class="hello">${greeting(new Date().getHours())}${this.name ? `, ${this.name}` : ''}</div>`}
        <div class="find ${now('search')}"><kite-icon name="search" size="14"></kite-icon><span>${this.engine}</span></div>
        ${this.prefs['ntp.shortcuts'] === false ? nothing : html`<div class="marks">${SHORTCUTS.map((color) => html`<i style="--c:${color}"></i>`)}</div>`}
      </div>
    </div>`;
  }
}

customElements.define('kite-welcome-preview', WelcomePreview);
