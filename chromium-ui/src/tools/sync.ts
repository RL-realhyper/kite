import { css, nothing } from 'lit';
import { html, phrase, t } from '../lib/i18n';
import { addNativeListener, sendWithPromise } from '../lib/native-prefs';
import { SYNC_KINDS, codeWords, safeTabs, seenText, syncProblem, syncStatus, type SyncDevice, type SyncOptions, type SyncSnapshot } from '../lib/sync';
import { KitePage, pageStyles } from './page';

class SyncPage extends KitePage {
  static properties = { sync: { state: true }, joining: { state: true }, code: { state: true }, problem: { state: true }, busy: { state: true }, leaving: { state: true } };
  static styles = [pageStyles, css`
    .row + .row { margin-top: 0; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
    textarea { width: 100%; min-height: 92px; margin-top: 16px; padding: 14px 16px; box-sizing: border-box; border: none; border-radius: 16px; resize: vertical; background: var(--kite-theme-bg-surface-sunken); color: inherit; font: 500 15px/1.6 var(--kite-font-family-mono); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); }
    textarea:focus-visible { outline: 2px solid var(--kite-ui-focus); outline-offset: 2px; }
    .words { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 8px; margin: 16px 0 0; padding: 0; list-style: none; counter-reset: word; }
    .words li { counter-increment: word; padding: 10px 14px; border-radius: 12px; background: var(--kite-theme-bg-surface-sunken); font: 500 15px/1.3 var(--kite-font-family-mono); }
    .words li::before { content: counter(word) '. '; color: var(--kite-theme-text-secondary); }
    .device { display: flex; align-items: center; gap: 14px; }
    .orb { display: grid; place-items: center; flex: none; width: 42px; height: 42px; border-radius: 14px; background: var(--kite-theme-accent-lavender); color: var(--kite-theme-accent-default); }
    strong { font-weight: 600; }
    details { margin: 4px 0 8px 56px; font-size: 14px; }
    summary { cursor: pointer; color: var(--kite-theme-text-link); }
    details ul { margin: 8px 0 0; padding: 0; list-style: none; }
    details a { display: block; overflow: hidden; padding: 6px 0; color: inherit; text-decoration: none; text-overflow: ellipsis; white-space: nowrap; }
    details a:hover { text-decoration: underline; }
    .fine { margin-top: 18px; font-size: 13px; }
  `];
  sync: SyncSnapshot | null = null;
  joining = false;
  leaving = false;
  code = '';
  problem = '';
  busy = false;
  private stopListening?: () => void;

  connectedCallback() {
    this.stopListening = addNativeListener('kite-sync-changed', (sync) => (this.sync = sync as SyncSnapshot));
    this.load();
    return super.connectedCallback();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stopListening?.();
  }

  private async load() {
    try { this.sync = await sendWithPromise<SyncSnapshot>('kiteSyncGet'); }
    catch { this.problem = 'This page works inside Kite.'; }
  }

  private async send<T>(message: string, ...args: unknown[]): Promise<T | undefined> {
    this.busy = true;
    this.problem = '';
    try { return await sendWithPromise<T>(message, ...args); }
    catch (problem) { this.problem = syncProblem(String(problem)); return undefined; }
    finally { this.busy = false; }
  }

  private async start() {
    await this.send('kiteSyncCreate');
    if (!this.problem) await this.showCode();
  }

  private async join(event: Event) {
    event.preventDefault();
    const field = (event.currentTarget as HTMLFormElement).elements.namedItem('code') as HTMLTextAreaElement;
    const words = codeWords(field.value);
    if (words.length !== 12) { this.problem = t('A sync code has 12 words. You’ve typed {0}.', words.length); return; }
    await this.send('kiteSyncJoin', words.join(' '));
    if (!this.problem) { field.value = ''; this.joining = false; }
  }

  private async showCode() { this.code = (await this.send<string>('kiteSyncCode')) ?? ''; }

  private async leave() {
    await this.send('kiteSyncLeave');
    this.leaving = false;
    this.code = '';
  }

  private set(options: Partial<SyncOptions>) { this.send('kiteSyncOptions', options); }

  private submit(event: Event) { (event.currentTarget as HTMLElement).closest('form')?.requestSubmit(); }

  private renderStart() {
    return html`
      <section class="card">
        <h2>${this.joining ? 'Enter your code' : 'Start with this device'}</h2>
        ${this.joining ? html`
          <p>${phrase('On a device that already syncs, open this page and choose {0}. Type its 12 words here.', html`<strong>Add a device</strong>`)}</p>
          <form @submit=${this.join}>
            <textarea name="code" aria-label="12-word sync code" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="First word, second word …"></textarea>
            <kite-button tone="primary" ?disabled=${this.busy} @click=${this.submit}>Join</kite-button>
            <kite-button tone="ghost" @click=${() => { this.joining = false; this.problem = ''; }}>Cancel</kite-button>
          </form>` : html`
          <p>Kite makes a private 12-word code. Type it on your other devices and they’ll share what you choose.</p>
          <div class="actions"><kite-button tone="primary" icon="plus" ?disabled=${this.busy} @click=${this.start}>Start syncing</kite-button>
            <kite-button @click=${() => { this.joining = true; this.problem = ''; }}>I have a code</kite-button></div>`}
      </section>`;
  }

  private renderDevice(device: SyncDevice) {
    const tabs = safeTabs(device);
    return html`
      <div class="row"><span class="orb"><kite-icon name="browser" size="22"></kite-icon></span>
        <span class="grow"><strong>${device.name || 'A device'}</strong>${device.self ? ' (this device)' : ''}<p>${[device.system, device.self ? '' : seenText(device.seen)].filter(Boolean).join(' · ')}</p></span></div>
      ${tabs.length ? html`<details><summary>${t(tabs.length === 1 ? '{0} open tab' : '{0} open tabs', tabs.length)}</summary><ul>${tabs.map((tab) => html`<li><a href=${tab.url} target="_blank" rel="noopener noreferrer" title=${tab.url}>${tab.title || tab.url}</a></li>`)}</ul></details>` : nothing}`;
  }

  private renderSync(sync: SyncSnapshot) {
    const { options } = sync;
    const problem = syncProblem(sync.problem);
    return html`
      <section class="card">
        <h2>Your devices</h2>
        <p role="status">${syncStatus(sync)}</p>
        ${problem ? html`<p class="warn" role="alert">${problem}</p>` : nothing}
        <div class="list">${sync.devices.map((device) => this.renderDevice(device))}</div>
        ${this.code ? html`<h2 style="margin-top:22px">Your sync code</h2>
          <ol class="words">${codeWords(this.code).map((word) => html`<li>${word}</li>`)}</ol>
          <p class="fine">Anyone with these words can join your devices. Keep them private, and write them down somewhere safe.</p>` : nothing}
        <div class="actions">${this.code
          ? html`<kite-button @click=${() => (this.code = '')}>Hide the code</kite-button>`
          : html`<kite-button tone="primary" icon="plus" ?disabled=${this.busy} @click=${this.showCode}>Add a device</kite-button>`}</div>
      </section>
      <section class="card">
        <h2>What to sync from this device</h2>
        <div class="list">${SYNC_KINDS.map(({ key, label }) => html`<div class="row"><span class="grow">${label}</span><kite-switch label=${label} ?checked=${options[key]} @change=${(event: CustomEvent) => this.set({ [key]: Boolean(event.detail) })}></kite-switch></div>`)}</div>
      </section>
      <section class="card">
        <h2>How your devices reach each other</h2>
        <div class="list">
          <div class="row"><span class="grow">On the same network<p>Directly, for example over your home Wi‑Fi.</p></span><kite-switch label="Sync on the same network" ?checked=${options.nearby} @change=${(event: CustomEvent) => this.set({ nearby: Boolean(event.detail) })}></kite-switch></div>
          ${sync.folders === false ? nothing : html`<div class="row"><span class="grow">Through a shared folder<p>${options.folder || 'Pick a folder that another app already keeps the same on your devices. It only ever holds encrypted files.'}</p></span>
            ${options.folder ? html`<kite-button tone="ghost" @click=${() => this.set({ folder: '' })}>Stop using</kite-button>` : nothing}
            <kite-button @click=${() => this.send('kiteSyncChooseFolder')}>${options.folder ? 'Change' : 'Choose'}</kite-button></div>`}
        </div>
      </section>
      <section class="card">
        <div class="row"><span class="grow"><h2>Stop syncing here</h2><p>${this.leaving ? 'What’s on this device stays. It just stops sharing.' : 'This device leaves the group and forgets the code.'}</p></span>
          ${this.leaving ? html`<kite-button tone="ghost" @click=${() => (this.leaving = false)}>Cancel</kite-button><kite-button tone="danger" ?disabled=${this.busy} @click=${this.leave}>Stop syncing</kite-button>`
            : html`<kite-button tone="ghost" @click=${() => (this.leaving = true)}>Stop syncing</kite-button>`}</div>
      </section>`;
  }

  render() {
    const { sync } = this;
    return html`
      <h1>Sync</h1>
      <p>Share things between your devices without an account. Everything is encrypted with AES-256 before it leaves this device, and there’s no Kite server.</p>
      ${this.problem ? html`<p class="warn" role="alert">${this.problem}</p>` : nothing}
      ${!sync?.ready ? nothing : sync.unavailable ? html`<p class="card">Sync isn’t available in private or guest windows. Open this page in a normal window.</p>` : sync.on ? this.renderSync(sync) : this.renderStart()}`;
  }
}

customElements.define('kite-sync-page', SyncPage);
