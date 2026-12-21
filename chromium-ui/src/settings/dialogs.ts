import { LitElement, css, nothing } from 'lit';
import { html, t as say, texts } from '../lib/i18n';
import { bridge, type ClearRange, type ClearType, type ImportItem, type ImportProgress, type ImportResult, type ImportSource } from '../lib/bridge';
import { formatBytes } from '../lib/format';
import { widgetStyles } from './widgets';

const dialogStyles = [widgetStyles, css`
  dialog {
    width: min(560px, calc(100vw - 32px)); max-height: calc(100vh - 64px); padding: 0; border: none; border-radius: calc(28px * var(--kite-corner));
    background: var(--kite-theme-bg-surface-strong); color: var(--kite-theme-text-primary);
    box-shadow: 0 24px 64px -12px var(--kite-theme-shadow-color), 0 0 0 1px var(--kite-theme-border-luminous);
  }
  dialog[open] { animation: rise var(--kite-motion-duration-slow) cubic-bezier(0.34, 1.3, 0.64, 1); }
  dialog::backdrop { background: rgb(7 11 28 / 0.35); backdrop-filter: blur(6px); }
  @keyframes rise { from { opacity: 0; transform: translateY(16px) scale(0.94); filter: blur(12px); } }
  .body { padding: 28px 32px 8px; display: flex; flex-direction: column; gap: 6px; }
  h2 { margin: 0 0 4px; font: 600 22px/1.25 var(--kite-font-family-ui); }
  footer { display: flex; justify-content: flex-end; gap: 8px; padding: 16px 32px 24px; }
  .check { display: flex; gap: 14px; align-items: flex-start; padding: 10px 0; cursor: pointer; }
  .check input { width: 18px; height: 18px; margin-top: 2px; accent-color: var(--kite-ui-accent-strong); }
  progress { width: 100%; height: 8px; border-radius: 4px; overflow: hidden; appearance: none; }
  progress::-webkit-progress-bar { background: var(--kite-theme-bg-surface-sunken); }
  progress::-webkit-progress-value { background: linear-gradient(90deg, var(--kite-ui-accent), #F3A6C8); transition: width var(--kite-motion-duration-fast); }
`];

abstract class KiteDialog extends LitElement {
  protected get dialog() { return this.renderRoot.querySelector('dialog')!; }
  open() { this.requestUpdate(); this.updateComplete.then(() => this.dialog.showModal()); }
  close() { this.dialog.close(); }
}

const CLEAR_ITEMS: Array<[ClearType, string, string]> = texts([
  ['history', 'Browsing history', 'Pages you’ve visited, on this device'],
  ['downloads', 'Download history', 'The list of downloads. Files stay on your computer.'],
  ['cookies', 'Cookies and site data', 'Signs you out of most sites'],
  ['cache', 'Cached images and files', ''],
  ['passwords', 'Saved passwords', ''],
  ['autofill', 'Autofill form data', 'Addresses and other form entries'],
  ['siteSettings', 'Site settings', 'Permissions and per-site Shield choices'],
  ['hostedApps', 'Installed web apps data', ''],
]);

export class ClearDataDialog extends KiteDialog {
  static properties = { range: { state: true }, types: { state: true }, busy: { state: true }, result: { state: true }, cacheBytes: { state: true } };
  range: ClearRange = 'hour';
  types = new Set<ClearType>(['history', 'cookies', 'cache']);
  busy = false;
  result = '';
  cacheBytes = 0;
  static styles = dialogStyles;
  open() { this.result = ''; bridge().estimateCacheSize().then((b) => (this.cacheBytes = b)); super.open(); }
  private toggle(t: ClearType, on: boolean) { const next = new Set(this.types); if (on) next.add(t); else next.delete(t); this.types = next; }
  private async clear() {
    this.busy = true;
    const r = await bridge().clearBrowsingData(this.range, [...this.types]);
    this.busy = false;
    const parts = [r.cacheBytes ? say('{0} of cache', formatBytes(r.cacheBytes)) : '', r.sites ? say('data from {0} sites', r.sites) : '', r.historyItems ? say('{0} history entries', r.historyItems.toLocaleString()) : ''].filter(Boolean);
    this.result = parts.length ? say('Deleted {0}.', parts.join(', ')) : say('Done.');
  }
  render() {
    return html`<dialog aria-labelledby="t" @close=${() => (this.result = '')}>
      <div class="body">
        <h2 id="t">Delete browsing data</h2>
        <div class="row"><span class="grow label">Time range</span>
          <kite-select label="Time range" .value=${this.range} .options=${[{ value: 'hour', label: 'Last hour' }, { value: 'day', label: 'Last 24 hours' }, { value: 'week', label: 'Last 7 days' }, { value: 'month', label: 'Last 4 weeks' }, { value: 'all', label: 'All time' }]} @change=${(e: CustomEvent) => (this.range = e.detail)}></kite-select></div>
        ${CLEAR_ITEMS.map(([t, label, sub]) => html`<label class="check"><input type="checkbox" .checked=${this.types.has(t)} @change=${(e: Event) => this.toggle(t, (e.target as HTMLInputElement).checked)} />
          <span><div class="label">${label}</div><div class="muted">${t === 'cache' ? say('Frees up to {0}. Some sites may load a little slower next time.', formatBytes(this.cacheBytes)) : sub}</div></span></label>`)}
        ${this.result ? html`<div class="card" role="status"><kite-icon name="check" size="20"></kite-icon><span>${this.result}</span></div>` : nothing}
      </div>
      <footer><kite-button tone="ghost" @click=${() => this.close()}>${this.result ? 'Close' : 'Cancel'}</kite-button>
        ${this.result ? nothing : html`<kite-button tone="primary" icon="trash" ?disabled=${this.busy || this.types.size === 0} @click=${this.clear}>${this.busy ? 'Deleting…' : 'Delete data'}</kite-button>`}</footer>
    </dialog>`;
  }
}

const BRINGING: Record<ImportItem, string> = texts({
  bookmarks: 'Bringing your bookmarks over…',
  history: 'Bringing your history over…',
  searchEngines: 'Bringing your search engines over…',
  passwords: 'Bringing your passwords over…',
});

const ITEM_LABELS: Record<ImportItem, [string, string]> = texts({
  bookmarks: ['Bookmarks and folders', 'Including your bookmarks bar order'],
  history: ['Browsing history', ''],
  searchEngines: ['Search engines', 'Your default engine won’t change unless you choose it'],
  passwords: ['Saved passwords', 'You’ll be asked to confirm with your system sign-in'],
});

export class ImportDialog extends KiteDialog {
  static properties = { source: { state: true }, items: { state: true }, step: { state: true }, progress: { state: true }, result: { state: true } };
  source: ImportSource | null = null;
  items = new Set<ImportItem>(['bookmarks']);
  step: 'choose' | 'working' | 'done' | 'failed' = 'choose';
  progress: ImportProgress | null = null;
  result: ImportResult | null = null;
  static styles = dialogStyles;
  openFor(source: ImportSource) { this.source = source; this.items = new Set(['bookmarks']); this.step = 'choose'; this.result = null; this.open(); }
  private toggle(i: ImportItem, on: boolean) { const next = new Set(this.items); if (on) next.add(i); else next.delete(i); this.items = next; }
  private async run() {
    if (!this.source) return;
    this.step = 'working';
    this.progress = null;
    try {
      this.result = await bridge().importData(this.source.id, [...this.items], (p) => (this.progress = p));
      this.step = 'done';
    } catch { this.step = 'failed'; }
  }
  private async undo() { if (this.result) await bridge().undoImport(this.result.importId); this.close(); }
  render() {
    const s = this.source;
    return html`<dialog aria-labelledby="t">
      <div class="body">
        ${!s ? nothing : this.step === 'choose' ? html`
          <h2 id="t">${say('Import from {0}', s.name)}</h2>
          <p class="muted">${s.profile ? `${say('Profile: {0}.', s.profile)} ` : ''}${s.path ? html`<span class="mono">${s.path}</span> · ` : ''}${say('Kite reads a copy and never changes the original. If {0} is open, you may be asked to close it.', s.name)}</p>
          ${s.available.map((i) => html`<label class="check"><input type="checkbox" .checked=${this.items.has(i)} @change=${(e: Event) => this.toggle(i, (e.target as HTMLInputElement).checked)} />
            <span><div class="label">${ITEM_LABELS[i][0]}</div>${ITEM_LABELS[i][1] ? html`<div class="muted">${ITEM_LABELS[i][1]}</div>` : nothing}</span></label>`)}`
        : this.step === 'working' ? html`
          <h2 id="t">${this.progress ? BRINGING[this.progress.item] : 'Bringing your data over…'}</h2>
          <progress max=${this.progress?.total ?? 1} value=${this.progress?.done ?? 0}></progress>
          <p class="muted">${this.progress ? say('{0} of {1}', this.progress.done.toLocaleString(), this.progress.total.toLocaleString()) : ''}</p>`
        : this.step === 'failed' ? html`
          <h2 id="t">That didn’t work</h2>
          <p class="muted">Kite couldn’t read these bookmarks. In the other browser, export them to a file and choose “From a file”.</p>`
        : html`
          <h2 id="t">All set</h2>
          <div class="card"><kite-icon name="check" size="22"></kite-icon><div>
            ${this.result!.bookmarks ? html`<div>${this.result!.folders ? say('{0} bookmarks in {1} folders, under “Imported from {2}”.', this.result!.bookmarks, this.result!.folders, s.name) : say('Bookmarks added: {0}.', this.result!.bookmarks)}</div>` : nothing}
            ${this.result!.others?.map((item) => html`<div>${ITEM_LABELS[item][0]}</div>`)}
            ${this.result!.history ? html`<div>${say('{0} history entries.', this.result!.history.toLocaleString())}</div>` : nothing}
            ${this.result!.searchEngines ? html`<div>${say('{0} search engines.', this.result!.searchEngines)}</div>` : nothing}
            ${this.result!.skippedDuplicates ? html`<div class="muted">${say('{0} duplicates skipped.', this.result!.skippedDuplicates)}</div>` : nothing}
          </div></div>`}
      </div>
      <footer>
        ${this.step === 'choose' ? html`<kite-button tone="ghost" @click=${() => this.close()}>Cancel</kite-button><kite-button tone="primary" ?disabled=${this.items.size === 0} @click=${this.run}>Import</kite-button>` : nothing}
        ${this.step === 'failed' ? html`<kite-button tone="primary" @click=${() => this.close()}>Close</kite-button>` : nothing}
        ${this.step === 'done' ? html`${this.result?.importId ? html`<kite-button tone="ghost" icon="back" @click=${this.undo}>Undo import</kite-button>` : nothing}<kite-button tone="primary" @click=${() => this.close()}>Done</kite-button>` : nothing}
      </footer>
    </dialog>`;
  }
}

customElements.define('kite-clear-data-dialog', ClearDataDialog);
customElements.define('kite-import-dialog', ImportDialog);
