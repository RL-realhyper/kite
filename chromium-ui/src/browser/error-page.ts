import { LitElement, css, html, nothing } from 'lit';
import { focusRing } from '../components/controls';
import { LOAD_ERRORS, olderCopies, type LoadError } from '../lib/load-errors';

export class ErrorPage extends LitElement {
  static properties = { kind: { type: String, reflect: true }, host: { type: String }, url: { type: String }, details: { state: true } };
  kind: LoadError = 'dns';
  host = '';
  url = '';
  details = false;

  static styles = [focusRing, css`
    :host { display: grid; place-items: center; height: 100%; overflow: auto; padding: 32px 24px; color: var(--kite-theme-text-primary); font-family: var(--kite-font-family-ui); background: linear-gradient(180deg, var(--kite-theme-bg-sky-top), var(--kite-theme-bg-sky-bottom) 55%, var(--kite-theme-bg-canvas)); }
    :host([kind='certificate']) { background: linear-gradient(180deg, color-mix(in srgb, var(--kite-theme-accent-halo) 45%, var(--kite-theme-bg-canvas)), var(--kite-theme-bg-canvas) 70%); }
    main { display: grid; grid-template-columns: 190px minmax(0, 460px); align-items: center; gap: 56px; }
    .scene { position: relative; height: 270px; }
    .kite { position: absolute; left: 34px; top: 24px; width: 112px; transform-origin: 50% 35%; transform: rotate(24deg); animation: hang 5s ease-in-out infinite; }
    :host([kind='offline']) .kite, :host([kind='crashed']) .kite { top: 70px; transform: rotate(104deg); animation: none; }
    @keyframes hang { 50% { transform: rotate(14deg) translateY(10px); } }
    h1 { margin: 0 0 12px; font: 400 clamp(34px, 5vw, 48px)/1.05 var(--kite-font-family-display); text-wrap: balance; }
    p { margin: 0 0 18px; font-size: 16.5px; line-height: 1.6; color: var(--kite-theme-text-secondary); overflow-wrap: anywhere; }
    ul { margin: 0 0 24px; padding-left: 20px; font-size: 15px; line-height: 1.8; }
    .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
    .older { margin-top: 22px; padding: 18px 20px; border-radius: 22px; background: color-mix(in srgb, var(--kite-theme-bg-surface) 70%, transparent); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); }
    .older h2 { margin: 0 0 4px; font: 600 16px/1.3 var(--kite-font-family-ui); }
    .older p { margin: 0 0 14px; font-size: 14px; line-height: 1.5; }
    .code { margin-top: 20px; font: 400 12.5px/1.5 var(--kite-font-family-mono); color: var(--kite-theme-text-secondary); }
    @media (max-width: 720px) { main { grid-template-columns: 1fr; gap: 0; } .scene { height: 210px; } }
    :host-context([data-motion='off']) .kite, :host-context([data-motion='reduced']) .kite { animation: none; }
  `];

  private emit(action: string) { this.dispatchEvent(new CustomEvent('error-action', { detail: action, bubbles: true, composed: true })); }

  render() {
    const copy = LOAD_ERRORS[this.kind] ?? LOAD_ERRORS.dns;
    const older = olderCopies(this.url, this.kind);
    const leaves = copy.action === 'Go back';
    return html`<main>
      <div class="scene" aria-hidden="true"><svg class="kite" viewBox="14 4 36 58"><path d="M31.2 5.6 17 19 31.2 42.2z" fill="#6FB1FF"/><path d="M32.8 5.6 47 19 32.8 42.2z" fill="#2F6BFF"/><path d="M32 43c1.2 5-5.2 5.6-3.6 10.2 1.2 3.4 5.6 3.4 5.6 7.8" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/></svg></div>
      <div role="alert">
        <h1>${copy.title}</h1>
        <p>${copy.body.replace('{host}', this.host || 'This site')}</p>
        <ul>${copy.tips.map((tip) => html`<li>${tip}</li>`)}</ul>
        <div class="actions">
          <kite-button tone="primary" icon=${leaves ? 'back' : 'reload'} @click=${() => this.emit(leaves ? 'back' : 'retry')}>${copy.action}</kite-button>
          ${leaves ? html`<kite-button tone="ghost" @click=${() => (this.details = !this.details)}>${this.details ? 'Hide details' : 'Details'}</kite-button>` : html`<kite-button tone="ghost" @click=${() => this.emit('home')}>New tab page</kite-button>`}
          ${leaves && this.details ? html`<kite-button tone="ghost" @click=${() => this.emit('proceed')}>Open ${this.host} anyway</kite-button>` : nothing}
        </div>
        ${older ? html`<section class="older">
          <h2>Look for an older version</h2>
          <p>The Wayback Machine keeps copies of many websites. It only gets this address if you choose one of these.</p>
          <div class="actions">
            <kite-button icon="history" @click=${() => this.emit(older.latest)}>Open the last saved copy</kite-button>
            <kite-button tone="ghost" @click=${() => this.emit(older.all)}>See all saved versions</kite-button>
          </div>
        </section>` : nothing}
        <div class="code">${copy.code}</div>
      </div>
    </main>`;
  }
}

customElements.define('kite-error-page', ErrorPage);
