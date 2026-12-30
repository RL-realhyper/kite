import { css, nothing } from 'lit';
import { openTab } from '../lib/embed';
import { html, t } from '../lib/i18n';
import { addNativeListener, hasNativeSettings, sendWithPromise } from '../lib/native-prefs';
import { NO_VANE, demoVane, initials, vaneProblem, type VaneSnapshot } from '../lib/vane';
import { PrefWidget, widgetStyles } from './widgets';

const mark = html`<svg viewBox="0 0 64 64" width="30" height="30" aria-hidden="true"><g fill="currentColor"><path d="M6 9.48h31.2l5.2 9.007H11.2z"/><path d="M16.4 27.493l5.2-9.006L32 36.5 47.6 9.48H58L32 54.513z"/></g></svg>`;

class VaneAccount extends PrefWidget {
  static properties = { ...PrefWidget.properties, vane: { state: true }, removing: { state: true } };
  static styles = [...widgetStyles, css`
    .head { display: flex; align-items: center; gap: 16px; }
    .orb { display: grid; place-items: center; flex: none; width: 56px; height: 56px; border-radius: 18px; background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-primary); font: 600 20px/1 var(--kite-font-family-ui); }
    .orb.person { border-radius: 50%; background: var(--kite-theme-accent-lavender); }
    h3 { margin: 0 0 2px; font: 600 17px/1.3 var(--kite-font-family-ui); }
    p { margin: 0; }
    ul { display: grid; gap: 8px; margin: 18px 0 0; padding: 0; list-style: none; }
    li { display: flex; align-items: center; gap: 10px; font: 400 14px/1.45 var(--kite-font-family-ui); }
    li kite-icon { flex: none; color: var(--kite-theme-text-link); }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 20px; }
    .code { display: block; margin: 18px 0 0; padding: 18px; border-radius: var(--kite-radius-control); background: var(--kite-theme-bg-surface-sunken); font: 600 30px/1 var(--kite-font-family-mono); letter-spacing: 0.12em; text-align: center; user-select: all; }
    .warn { margin-top: 14px; font: 500 14px/1.45 var(--kite-font-family-ui); color: var(--kite-theme-text-danger, var(--kite-theme-text-primary)); }
  `];
  vane: VaneSnapshot = NO_VANE;
  removing = false;
  private adding = false;
  private stopListening?: () => void;

  connectedCallback() {
    super.connectedCallback();
    this.stopListening = addNativeListener('kite-vane-changed', (vane) => this.show(vane as VaneSnapshot));
    sendWithPromise<VaneSnapshot>('kiteVaneGet').then((vane) => (this.vane = vane), () => undefined);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stopListening?.();
  }

  private show(vane: VaneSnapshot) {
    this.vane = vane;
    if (vane.state === 'starting') return;
    if (this.adding && vane.state === 'waiting') this.open();
    this.adding = false;
  }

  private open() {
    if (hasNativeSettings()) openTab(this.vane.page);
    else this.vane = demoVane('kiteVaneOpen');
  }

  private ask(message: string) {
    this.adding = message === 'kiteVaneAdd';
    this.removing = false;
    if (!hasNativeSettings()) { this.vane = demoVane(message); return; }
    sendWithPromise<VaneSnapshot>(message).then((vane) => (this.vane = vane), () => undefined);
  }

  private renderNone() {
    return html`<div class="head"><span class="orb">${mark}</span>
        <div><h3>Add your Vane account</h3><p class="muted">One account for everything made by Vane. Kite works the same without it.</p></div></div>
      <ul>
        <li><kite-icon name="lock" size="18"></kite-icon>You sign in on Vane’s own page. Kite never sees your password.</li>
        <li><kite-icon name="eye-off" size="18"></kite-icon>Nothing you browse, search or save is sent.</li>
        <li><kite-icon name="exit" size="18"></kite-icon>You can remove it again at any time.</li>
      </ul>
      <div class="actions"><kite-button tone="primary" icon="plus" ?disabled=${this.vane.state === 'starting'} @click=${() => this.ask('kiteVaneAdd')}>Add account</kite-button></div>`;
  }

  private renderWaiting() {
    return html`<div class="head"><span class="orb">${mark}</span>
        <div><h3>Finish in the other tab</h3><p class="muted">Sign in there and check that it shows the same code.</p></div></div>
      <output class="code" aria-label=${t('Your code: {0}', this.vane.code)}>${this.vane.code}</output>
      <div class="actions"><kite-button icon="external-link" @click=${() => this.open()}>Open the page again</kite-button>
        <kite-button tone="ghost" @click=${() => this.ask('kiteVaneCancel')}>Cancel</kite-button></div>`;
  }

  private renderAdded() {
    const { name, email } = this.vane;
    return html`<div class="head"><span class="orb person">${initials(name, email)}</span>
        <div><h3>${name || email}</h3><p class="muted">${name ? email : nothing}</p></div></div>
      ${this.removing ? html`<p class="warn">Kite forgets the account on this device. Your Vane account itself stays.</p>` : nothing}
      <div class="actions">${this.removing
        ? html`<kite-button tone="danger" @click=${() => this.ask('kiteVaneRemove')}>Remove from Kite</kite-button><kite-button tone="ghost" @click=${() => (this.removing = false)}>Keep it</kite-button>`
        : html`<kite-button icon="external-link" @click=${() => this.open()}>Open your account</kite-button><kite-button tone="ghost" @click=${() => (this.removing = true)}>Remove from Kite</kite-button>`}</div>`;
  }

  render() {
    const problem = vaneProblem(this.vane.problem);
    const card = this.vane.state === 'waiting' ? this.renderWaiting() : this.vane.state === 'added' ? this.renderAdded() : this.renderNone();
    return html`${card}${problem ? html`<p class="warn" role="alert">${problem}</p>` : nothing}`;
  }
}

customElements.define('kite-vane-account', VaneAccount);
