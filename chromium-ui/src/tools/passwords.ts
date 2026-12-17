import { css, nothing } from 'lit';
import { html, t } from '../lib/i18n';
import { addNativeListener, sendMessage, sendWithPromise } from '../lib/native-prefs';
import { KitePage, pageStyles } from './page';

type State = 'unknown' | 'off' | 'locked' | 'open';
type Action = 'unlock' | 'lock' | 'set' | 'change' | 'remove' | 'erase';
interface Lock { state: State; wanted: boolean }

const SHORTEST = 8;
const size = (text: string) => new TextEncoder().encode(text).length;

class PasswordsPage extends KitePage {
  static properties = { compact: { type: Boolean, reflect: true }, lock: { state: true }, asking: { state: true }, busy: { state: true }, problem: { state: true }, done: { state: true }, erasing: { state: true }, fresh: { state: true } };
  static styles = [pageStyles, css`
    form { display: grid; gap: 10px; }
    label { display: grid; gap: 6px; font-size: 13.5px; font-weight: 600; color: var(--kite-theme-text-secondary); }
    input { width: 100%; }
    .end { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 6px; }
    .good { margin-top: 14px; color: var(--kite-theme-text-primary); }
    .fine { margin-top: 18px; font-size: 13px; }
    .badge { display: grid; place-items: center; flex: none; width: 46px; height: 46px; border-radius: 50%; background: var(--kite-theme-bg-surface-sunken); color: var(--kite-ui-accent-strong); }
  `];
  compact = false;
  lock: Lock | null = null;
  asking: 'change' | 'remove' | null = null;
  busy = false;
  problem = '';
  done = '';
  erasing = false;
  fresh = false;
  private stopListening?: () => void;

  connectedCallback() {
    this.stopListening = addNativeListener('kite-password-lock-changed', (lock) => (this.lock = lock as Lock));
    sendWithPromise<Lock>('kiteGetPasswordLock').then((lock) => (this.lock = lock), () => (this.problem = t('This page works inside Kite.')));
    return super.connectedCallback();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stopListening?.();
  }

  private value(name: string) { return this.renderRoot.querySelector<HTMLInputElement>(`input[name='${name}']`)?.value ?? ''; }

  private async run(action: Action, password = '', fresh = '', done = '') {
    this.busy = true;
    this.problem = this.done = '';
    this.erasing = this.fresh = false;
    const worked = await sendWithPromise<boolean>('kiteRunPasswordLock', action, password, fresh).catch(() => false);
    this.busy = false;
    if (worked) {
      this.renderRoot.querySelectorAll('input').forEach((input) => (input.value = ''));
      this.asking = null;
      this.done = done;
      this.fresh = action === 'unlock';
    } else this.problem = action === 'set' || action === 'lock' || action === 'erase' ? t('Kite couldn’t save that. Try again.') : t('That isn’t the right password.');
  }

  private async pick(action: 'set' | 'change') {
    const fresh = this.value('fresh');
    if (size(fresh) < SHORTEST) { this.problem = t('Use at least 8 characters.'); return; }
    if (fresh !== this.value('again')) { this.problem = t('The two passwords aren’t the same.'); return; }
    await (action === 'set' ? this.run('set', fresh, '', t('Your passwords now have their own lock.')) : this.run('change', this.value('current'), fresh, t('Your master password is changed.')));
  }

  private field(name: 'current' | 'fresh' | 'again', label: string) {
    return html`<label>${label}<input type="password" name=${name} autocomplete=${`${name === 'current' ? name : 'new'}-password`} maxlength="256" required /></label>`;
  }

  private form(submit: () => void, label: string, fields: unknown, cancel = false) {
    return html`<form @submit=${(event: Event) => { event.preventDefault(); if (!this.busy) submit(); }}>${fields}
      <div class="end"><kite-button tone="primary" ?disabled=${this.busy} @click=${() => { if (!this.busy) submit(); }}>${this.busy ? t('One moment…') : label}</kite-button>${cancel ? html`<kite-button tone="ghost" @click=${() => { this.asking = null; this.problem = ''; }}>Cancel</kite-button>` : nothing}</div></form>`;
  }

  private renderOff() {
    return html`<p>Your saved passwords are already encrypted for this device. A master password adds a second lock that only you can open, even if someone else uses your computer account.</p>
      <section class="card"><h2>Choose a master password</h2>
        ${this.form(() => this.pick('set'), t('Turn on'), html`${this.field('fresh', t('Master password'))}${this.field('again', t('Type it again'))}`)}</section>
      <p class="fine">Write it down somewhere safe. Nobody can reset it, not even Kite: without it, your saved passwords are gone.</p>`;
  }

  private renderLocked() {
    return html`<p>${this.lock?.wanted ? t('This page has a sign-in. Unlock your passwords to fill it in.') : t('Kite asks once, and again after you close it.')}</p>
      <section class="card"><div class="row"><span class="badge"><kite-icon name="lock" size="22"></kite-icon></span><div class="grow"><h2>Your passwords are locked</h2></div></div>
        ${this.form(() => this.run('unlock', this.value('current'), '', this.compact ? t('Unlocked. Reload the page to fill in your sign-in.') : t('Unlocked.')), t('Unlock'), this.field('current', t('Master password')))}</section>
      <p class="fine">Forgot it? You can start again, but your saved passwords are deleted.</p>
      <div class="end"><kite-button tone="ghost" ?disabled=${this.busy} @click=${() => { if (this.erasing) this.run('erase'); else this.erasing = true; }}>${this.erasing ? 'Delete all saved passwords?' : 'Start again'}</kite-button>${this.erasing ? html`<kite-button tone="ghost" @click=${() => (this.erasing = false)}>Cancel</kite-button>` : nothing}</div>`;
  }

  private renderOpen() {
    return html`<p>Your passwords are unlocked until you close Kite.</p>
      <section class="card"><div class="row"><span class="badge"><kite-icon name="unlock" size="22"></kite-icon></span><div class="grow"><h2>Unlocked</h2></div><kite-button tone="secondary" ?disabled=${this.busy} @click=${() => this.run('lock')}>Lock now</kite-button></div>
        ${this.asking === 'change' ? this.form(() => this.pick('change'), t('Change it'), html`${this.field('current', t('Current master password'))}${this.field('fresh', t('New master password'))}${this.field('again', t('Type it again'))}`, true)
          : this.asking === 'remove' ? this.form(() => this.run('remove', this.value('current'), '', t('The master password is off.')), t('Turn off'), this.field('current', t('Master password')), true)
          : html`<div class="end"><kite-button tone="ghost" @click=${() => { this.asking = 'change'; this.done = ''; }}>Change password</kite-button><kite-button tone="ghost" @click=${() => { this.asking = 'remove'; this.done = ''; }}>Turn off</kite-button></div>`}</section>`;
  }

  render() {
    const state = this.lock?.state;
    return html`<h1>Master password</h1>
      ${state === 'off' ? this.renderOff() : state === 'locked' ? this.renderLocked() : state === 'open' ? this.renderOpen() : html`<p>${this.problem || 'Loading…'}</p>`}
      ${state && this.problem ? html`<p class="warn" role="alert">${this.problem}</p>` : nothing}
      ${this.done ? html`<p class="good" role="status">${this.done}</p>` : nothing}
      ${this.fresh && this.compact && state === 'open' ? html`<div class="end"><kite-button tone="secondary" icon="reload" @click=${() => sendMessage('kitePanelReload')}>Reload page</kite-button></div>` : nothing}`;
  }
}

customElements.define('kite-passwords-page', PasswordsPage);
