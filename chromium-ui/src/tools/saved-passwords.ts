import { css, nothing } from 'lit';
import { html, phrase, t } from '../lib/i18n';
import { addNativeListener, sendWithPromise } from '../lib/native-prefs';
import { inPageWindow, openAsTab } from '../lib/page-window';
import { readPasswords, writePasswords } from '../lib/password-files';
import { KitePage, pageStyles } from './page';

interface Login { id: string; site: string; address: string; username: string; through: string }
interface NeverSaved { id: string; site: string }
interface Saved { loaded: boolean; failed: boolean; screenLock: boolean; undo: boolean; items: Login[]; never: NeverSaved[] }
interface Draft { id: string; address: string; username: string; password: string; seen: boolean }
interface Imported { added: number; skipped: number; unreadable: number }

const LARGEST_FILE = 20 * 1024 * 1024;
const HIDE_AFTER = 30_000;

const plainSite = (site: string) => site.replace(/^www\./, '');

class SavedPasswordsPage extends KitePage {
  static properties = {
    saved: { state: true }, open: { state: true }, shown: { state: true }, draft: { state: true }, search: { state: true },
    deleting: { state: true }, exporting: { state: true }, busy: { state: true }, problem: { state: true }, done: { state: true },
  };
  static styles = [pageStyles, css`
    .bar { display: flex; gap: 10px; margin-top: 20px; }
    .bar input { height: 48px; border-radius: 999px; padding: 0 20px; font-size: 16px; }
    .item { border-top: 1px solid var(--kite-theme-border-subtle); }
    .item:first-child { border-top: none; }
    .head { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 14px; width: 100%; min-height: 64px; padding: 10px 0; cursor: pointer; }
    .head:focus-visible { outline: 2px solid var(--kite-ui-focus); outline-offset: 2px; border-radius: 14px; }
    .letter { display: grid; place-items: center; flex: none; width: 40px; height: 40px; border-radius: 13px; background: color-mix(in srgb, var(--kite-ui-accent) 18%, transparent); color: var(--kite-theme-text-primary); font: 600 16px/1 var(--kite-font-family-ui); text-transform: uppercase; }
    strong { display: block; font: 600 15.5px/1.35 var(--kite-font-family-ui); overflow-wrap: anywhere; }
    small { display: block; color: var(--kite-theme-text-secondary); font: 400 13.5px/1.4 var(--kite-font-family-ui); overflow-wrap: anywhere; }
    .head kite-icon { flex: none; color: var(--kite-theme-text-secondary); transition: rotate var(--kite-motion-duration-fast) var(--kite-motion-easing-standard); }
    .head[aria-expanded='true'] kite-icon { rotate: 180deg; }
    .inside { display: flex; flex-direction: column; gap: 12px; padding: 2px 0 16px; }
    .secret { display: flex; align-items: center; gap: 10px; min-height: 48px; padding: 6px 8px 6px 16px; border-radius: 16px; background: var(--kite-theme-bg-surface-sunken); }
    .secret code { flex: 1; min-width: 0; font: 500 15px/1.4 var(--kite-font-family-mono); overflow-wrap: anywhere; user-select: text; }
    .tools { display: flex; flex-wrap: wrap; gap: 8px; }
    .fields { flex-direction: column; flex-wrap: nowrap; }
    .fields label { display: flex; flex-direction: column; gap: 6px; color: var(--kite-theme-text-secondary); font: 500 13.5px/1.4 var(--kite-font-family-ui); }
    .fields input { flex: none; width: 100%; height: 48px; font-size: 16px; }
    .end { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 6px; }
    .note { display: flex; align-items: center; gap: 12px; margin-top: 14px; padding: 12px 16px; border-radius: 18px; background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-primary); font-size: 14.5px; }
    .note span { flex: 1; min-width: 0; }
    .empty { padding: 26px 8px; text-align: center; }
    .empty strong { font-size: 17px; }
    .fine { margin-top: 18px; font-size: 13px; }
    @media (prefers-reduced-motion: reduce) { .head kite-icon { transition: none; } }
  `];
  saved: Saved | null = null;
  open = '';
  shown = '';
  draft: Draft | null = null;
  search = '';
  deleting = '';
  exporting = false;
  busy = false;
  problem = '';
  done = '';
  private stopListening?: () => void;
  private hiding = 0;

  connectedCallback() {
    this.stopListening = addNativeListener('kite-saved-passwords-changed', (saved) => { this.saved = saved as Saved; });
    document.addEventListener('visibilitychange', this.hideWhenAway);
    sendWithPromise<Saved>('kiteGetSavedPasswords').then((saved) => (this.saved ??= saved), () => (this.problem = t('Passwords can’t be opened in a private tab.')));
    return super.connectedCallback();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stopListening?.();
    document.removeEventListener('visibilitychange', this.hideWhenAway);
    this.hide();
  }

  private hideWhenAway = () => { if (document.hidden) this.hide(); };

  private hide() {
    clearTimeout(this.hiding);
    this.shown = '';
  }

  private async ask<T>(message: string, ...args: unknown[]): Promise<T | undefined> {
    if (this.busy) return undefined;
    this.busy = true;
    this.problem = this.done = '';
    try { return await sendWithPromise<T>(message, ...args); }
    catch (reason) { this.problem = this.explain(reason); return undefined; }
    finally { this.busy = false; }
  }

  private explain(reason: unknown): string {
    switch (reason) {
      case 'locked': return t('Your phone didn’t unlock, so nothing was shown.');
      case 'taken': return t('You already saved a password for that site and username.');
      case 'invalid': return t('Check the website and the password, then try again.');
      default: return t('Kite couldn’t do that. Try again.');
    }
  }

  private toggle(id: string) {
    this.hide();
    this.draft = null;
    this.deleting = '';
    this.open = this.open === id ? '' : id;
  }

  private async show(login: Login) {
    if (this.shown) { this.hide(); return; }
    const secret = await this.ask<string>('kiteShowPassword', login.id);
    if (secret === undefined || this.open !== login.id) return;
    this.shown = secret;
    clearTimeout(this.hiding);
    this.hiding = window.setTimeout(() => this.hide(), HIDE_AFTER);
  }

  private async copy(login: Login) {
    if (await this.ask<boolean>('kiteCopyPassword', login.id)) this.done = t('Password copied.');
  }

  private async save(event: Event) {
    event.preventDefault();
    const { draft } = this;
    if (!draft) return;
    const saved = draft.id
      ? await this.ask<boolean>('kiteEditPassword', draft.id, draft.username, draft.password)
      : await this.ask<boolean>('kiteAddPassword', draft.address.trim(), draft.username, draft.password);
    if (!saved) return;
    this.draft = null;
    this.hide();
    this.done = draft.id ? t('Your change is saved.') : t('Password saved.');
  }

  private async erase(id: string) {
    if (this.deleting !== id) { this.deleting = id; return; }
    this.deleting = '';
    if (await this.ask<boolean>('kiteRemovePassword', id)) { this.hide(); this.open = ''; this.done = ''; }
  }

  private pickFile() {
    if (inPageWindow) { openAsTab('passwords'); return; }
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.csv,text/csv,text/comma-separated-values,text/plain' });
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      const rows = file.size > LARGEST_FILE ? null : readPasswords(await file.text());
      if (!rows) { this.done = ''; this.problem = t('Kite found no passwords in that file. Export them from your other browser as a CSV file.'); return; }
      const result = await this.ask<Imported>('kiteImportPasswords', rows);
      if (!result) return;
      const left = result.skipped + result.unreadable;
      this.done = t('Passwords added: {0}.', result.added) + (left ? ` ${t('Left out, because you already have them or they aren’t for a website: {0}.', left)}` : '');
    });
    input.click();
  }

  private async exportAll() {
    if (inPageWindow) { openAsTab('passwords'); return; }
    if (!this.exporting) { this.exporting = true; return; }
    this.exporting = false;
    const rows = await this.ask<string[][]>('kiteExportPasswords');
    if (!rows) return;
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([writePasswords(rows)], { type: 'text/csv' })), download: 'kite-passwords.csv' });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    this.done = t('Saved to your downloads as kite-passwords.csv. Delete the file when you’re finished with it.');
  }

  private renderDraft(draft: Draft) {
    const change = (patch: Partial<Draft>) => { if (this.draft) this.draft = { ...this.draft, ...patch }; };
    const valueOf = (event: Event) => (event.target as HTMLInputElement).value;
    const ready = draft.id ? true : Boolean(draft.address.trim() && draft.password);
    return html`<form class="fields" autocomplete="off" @submit=${this.save}>
      ${draft.id ? nothing : html`<label>Website<input inputmode="url" autocapitalize="none" spellcheck="false" placeholder="example.com" .value=${draft.address} @input=${(event: Event) => change({ address: valueOf(event) })} /></label>`}
      <label>Username or email<input autocapitalize="none" spellcheck="false" .value=${draft.username} @input=${(event: Event) => change({ username: valueOf(event) })} /></label>
      <label>${draft.id ? t('New password') : t('Password')}<input type=${draft.seen ? 'text' : 'password'} autocomplete="new-password" autocapitalize="none" spellcheck="false" placeholder=${draft.id ? t('Leave empty to keep the one you have') : ''} .value=${draft.password} @input=${(event: Event) => change({ password: valueOf(event) })} /></label>
      ${this.problem ? html`<p class="warn" role="alert">${this.problem}</p>` : nothing}
      <div class="end">
        <kite-button tone="primary" ?disabled=${this.busy || !ready} @click=${(event: Event) => { if (ready) this.save(event); }}>Save</kite-button>
        <kite-button tone="secondary" icon=${draft.seen ? 'eye-off' : 'eye'} @click=${() => change({ seen: !draft.seen })}>${draft.seen ? 'Hide' : 'Show'}</kite-button>
        <kite-button tone="ghost" @click=${() => { this.draft = null; this.problem = ''; }}>Cancel</kite-button>
      </div>
    </form>`;
  }

  private renderLogin(login: Login) {
    const isOpen = this.open === login.id;
    const site = plainSite(login.site);
    const username = login.username || t('No username');
    return html`<div class="item">
      <button class="head" aria-expanded=${String(isOpen)} @click=${() => this.toggle(login.id)}><span class="letter" aria-hidden="true">${site.charAt(0)}</span><span class="grow"><strong>${site}</strong><small>${username}</small></span><kite-icon name="chevron-down" size="18"></kite-icon></button>
      ${!isOpen ? nothing : this.draft?.id === login.id ? this.renderDraft(this.draft) : html`<div class="inside">
        ${login.through
          ? html`<p>${phrase('You sign in here through {0}, so there is no password to show.', login.through)}</p>`
          : html`<div class="secret"><code>${this.shown || '••••••••••'}</code><kite-button tone="ghost" icon=${this.shown ? 'eye-off' : 'eye'} @click=${() => this.show(login)}>${this.shown ? 'Hide' : 'Show'}</kite-button></div>`}
        <div class="tools">
          ${login.through ? nothing : html`<kite-button tone="secondary" icon="copy" @click=${() => this.copy(login)}>Copy password</kite-button><kite-button tone="secondary" @click=${() => { this.hide(); this.draft = { id: login.id, address: login.address, username: login.username, password: '', seen: false }; }}>Edit</kite-button>`}
          <kite-button tone="danger" @click=${() => this.erase(login.id)}>${this.deleting === login.id ? 'Delete it?' : 'Delete'}</kite-button>
        </div>
      </div>`}
    </div>`;
  }

  private renderList(saved: Saved) {
    const wanted = this.search.trim().toLowerCase();
    const items = saved.items
      .filter((login) => !wanted || login.site.toLowerCase().includes(wanted) || login.username.toLowerCase().includes(wanted))
      .sort((one, two) => plainSite(one.site).localeCompare(plainSite(two.site)) || one.username.localeCompare(two.username));
    if (!saved.items.length) return html`<section class="card empty"><strong>No passwords yet</strong><p>Sign in to a website and Kite offers to save your password. You can also add one here or bring them from another browser.</p></section>`;
    return html`<section class="card">${items.length ? items.map((login) => this.renderLogin(login)) : html`<p class="empty">${phrase('Nothing found for “{0}”.', this.search.trim())}</p>`}</section>`;
  }

  render() {
    const { saved } = this;
    if (!saved?.loaded) return html`<h1>Passwords</h1><p>${this.problem || 'Loading…'}</p>`;
    return html`
      <h1>Passwords</h1>
      <p>Saved on this phone only, and encrypted with a key that Android keeps for Kite.</p>
      ${saved.failed ? html`<p class="warn" role="alert">Kite couldn’t open your saved passwords. Close Kite, open it again and come back here.</p>` : nothing}
      ${saved.screenLock ? nothing : html`<div class="note"><kite-icon name="warning" size="20"></kite-icon><span>Your phone has no screen lock, so anyone who holds it can see these passwords. Set one up in Android’s settings.</span></div>`}
      <div class="bar"><input type="search" aria-label=${t('Search passwords')} placeholder=${t('Search passwords')} .value=${this.search} @input=${(event: Event) => (this.search = (event.target as HTMLInputElement).value)} /></div>
      ${this.problem && !this.draft ? html`<p class="warn" role="alert">${this.problem}</p>` : nothing}
      ${this.done ? html`<div class="note" role="status"><kite-icon name="check" size="20"></kite-icon><span>${this.done}</span></div>` : nothing}
      ${saved.undo ? html`<div class="note" role="status"><span>Password deleted.</span><kite-button tone="ghost" @click=${() => this.ask('kiteUndoRemovePassword')}>Undo</kite-button></div>` : nothing}
      ${this.renderList(saved)}
      ${this.draft && !this.draft.id ? html`<section class="card"><h2>Add a password</h2>${this.renderDraft(this.draft)}</section>` : html`<div class="end" style="margin-top: 18px">
        <kite-button tone="primary" icon="plus" @click=${() => { this.toggle(''); this.draft = { id: '', address: '', username: '', password: '', seen: false }; }}>Add password</kite-button>
        <kite-button tone="secondary" @click=${() => this.pickFile()}>Bring from a file</kite-button>
        ${saved.items.length ? html`<kite-button tone="ghost" @click=${() => this.exportAll()}>${this.exporting ? 'Save them all, readable by anyone?' : 'Save to a file'}</kite-button>` : nothing}
      </div>`}
      ${saved.never.length ? html`<section class="card"><h2>Never saved</h2><p>Kite doesn’t offer to save passwords for these sites.</p>
        <div class="list">${saved.never.map((site) => html`<div class="row"><span class="grow">${plainSite(site.site)}</span><kite-button tone="ghost" @click=${() => this.ask('kiteRemovePassword', site.id)}>Ask again</kite-button></div>`)}</div></section>` : nothing}
      <p class="fine">Uninstalling Kite or erasing its data deletes these passwords. Save them to a file first if you want to keep them.</p>`;
  }
}

customElements.define('kite-saved-passwords-page', SavedPasswordsPage);
