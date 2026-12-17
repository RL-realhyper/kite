import { LitElement, css, html as plain, nothing } from 'lit';
import { focusRing } from '../components/controls';
import { html, t } from '../lib/i18n';
import { Scratchpad, noteTitle, type Note } from '../lib/scratchpad';

const SAVE_AFTER_MS = 350;

export class ScratchpadView extends LitElement {
  static properties = { temporary: { type: Boolean }, notes: { state: true }, current: { state: true }, status: { state: true }, confirming: { state: true } };
  temporary = false;
  notes: Note[] = [];
  current = '';
  status: 'ready' | 'saving' | 'saved' | 'failed' = 'ready';
  confirming = false;
  private pad?: Scratchpad;
  private timer = 0;

  static styles = [focusRing, css`
    :host { display: flex; flex-direction: column; min-height: 0; height: 100%; color: var(--kite-theme-text-primary); font-family: var(--kite-font-family-ui); }
    .tabs { display: flex; align-items: center; gap: 6px; padding: 0 16px 10px; overflow-x: auto; flex: none; }
    .tab { all: unset; box-sizing: border-box; flex: none; max-width: 150px; padding: 8px 12px; border-radius: 999px; cursor: pointer; font: 500 13px/1.2 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tab:hover { background: var(--kite-theme-bg-surface); }
    .tab[aria-selected='true'] { background: var(--kite-theme-bg-surface-strong); color: var(--kite-theme-text-primary); box-shadow: inset 0 0 0 1px var(--kite-theme-border-luminous), 0 6px 18px -12px var(--kite-theme-shadow-color); }
    .tab:focus-visible { outline: 2px solid var(--kite-ui-focus); outline-offset: -2px; }
    textarea { flex: 1; min-height: 120px; margin: 0 16px; padding: 18px 20px; border: none; border-radius: 20px; resize: none; background: var(--kite-theme-bg-surface-strong); color: inherit; font: 400 15px/1.65 var(--kite-font-family-ui); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); }
    textarea:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--kite-ui-focus); }
    .foot { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding: 10px 16px 14px; font-size: 12.5px; line-height: 1.35; color: var(--kite-theme-text-secondary); flex: none; }
    .foot .grow { flex: 1 1 150px; display: flex; align-items: center; gap: 8px; }
  `];

  async connectedCallback() {
    super.connectedCallback();
    addEventListener('pagehide', this.flush);
    addEventListener('blur', this.flush);
    this.pad = new Scratchpad(!this.temporary);
    await this.pad.load();
    this.notes = [...this.pad.notes];
    this.current = this.notes[0].id;
    await this.updateComplete;
    this.renderRoot.querySelector('textarea')?.focus();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    removeEventListener('pagehide', this.flush);
    removeEventListener('blur', this.flush);
    this.flush();
  }

  private get note() { return this.notes.find((item) => item.id === this.current); }

  private flush = () => {
    if (!this.timer) return;
    clearTimeout(this.timer);
    this.timer = 0;
    if (this.note) void this.pad?.write(this.note.id, this.note.text);
  };

  private onInput(event: Event) {
    const { note } = this;
    if (!note) return;
    note.text = (event.target as HTMLTextAreaElement).value;
    this.notes = [...this.notes];
    this.status = 'saving';
    this.confirming = false;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(async () => {
      this.timer = 0;
      try { await this.pad?.write(note.id, note.text); this.status = 'saved'; } catch { this.status = 'failed'; }
    }, SAVE_AFTER_MS);
  }

  private select(id: string) { this.flush(); this.current = id; this.confirming = false; }

  private add() {
    this.flush();
    const note = this.pad?.create();
    if (!note || !this.pad) return;
    this.notes = [...this.pad.notes];
    this.current = note.id;
    this.updateComplete.then(() => this.renderRoot.querySelector('textarea')?.focus());
  }

  private async removeNote() {
    if (!this.confirming && this.note?.text.trim()) { this.confirming = true; return; }
    clearTimeout(this.timer);
    this.timer = 0;
    await this.pad?.remove(this.current);
    this.notes = [...(this.pad?.notes ?? [])];
    this.current = this.notes[0]?.id ?? '';
    this.confirming = false;
  }

  private download() {
    const { note } = this;
    if (!note) return;
    const url = URL.createObjectURL(new Blob([note.text], { type: 'text/plain' }));
    Object.assign(document.createElement('a'), { href: url, download: `${noteTitle(note).replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'note'}.txt` }).click();
    URL.revokeObjectURL(url);
  }

  private get state() {
    if (this.temporary) return t('Private window: gone when you close it');
    if (this.status === 'failed') return t('Couldn’t save. Copy your text somewhere safe.');
    return t(this.status === 'saving' ? 'Encrypting…' : 'Encrypted on this device');
  }

  render() {
    const text = this.note?.text ?? '';
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    return html`
      <div class="tabs" role="tablist" aria-label="Notes">
        ${this.notes.map((item) => plain`<button class="tab" role="tab" aria-selected=${String(item.id === this.current)} @click=${() => this.select(item.id)}>${noteTitle(item)}</button>`)}
        <kite-button tone="ghost" icon="plus" @click=${() => this.add()}>New</kite-button>
      </div>
      <textarea aria-label="Note" placeholder="Write anything. It stays here." .value=${text} @input=${this.onInput} @keydown=${(event: KeyboardEvent) => { if (event.key !== 'Escape') event.stopPropagation(); }}></textarea>
      <div class="foot"><span class="grow" role="status"><kite-icon name=${this.status === 'failed' ? 'warning' : 'lock'} size="15"></kite-icon><span>${this.state}${words ? ` · ${t(words === 1 ? '{0} word' : '{0} words', words)}` : nothing}</span></span>
        <kite-button tone="ghost" ?disabled=${!words} @click=${() => this.download()}>Save</kite-button>
        <kite-button tone="ghost" @click=${() => this.removeNote()}>${this.confirming ? 'Delete for good?' : 'Delete'}</kite-button></div>`;
  }
}

customElements.define('kite-scratchpad', ScratchpadView);
