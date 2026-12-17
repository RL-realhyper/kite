import { LitElement, css, html as plain, nothing, type TemplateResult } from 'lit';
import { focusRing } from '../components/controls';
import { formatBytes } from '../lib/format';
import { html, t, texts } from '../lib/i18n';
import { fileKind, parseInline, parseMarkdown, parseTable, readText, type FileKind } from '../lib/local-files';

const KIND_NAMES: Record<FileKind, string> = texts({ image: 'Image', audio: 'Audio', video: 'Video', pdf: 'PDF', markdown: 'Markdown', json: 'JSON', table: 'Table', text: 'Text', unknown: 'File' });
const MEDIA: FileKind[] = ['image', 'audio', 'video', 'pdf'];

export class FilePreview extends LitElement {
  static properties = { file: { attribute: false }, name: { type: String }, text: { state: true }, cut: { state: true }, raw: { state: true }, size: { state: true }, over: { state: true } };
  file?: File;
  name = '';
  text = '';
  cut = false;
  raw = false;
  size = '';
  over = false;
  private url = '';
  private kind: FileKind = 'unknown';

  static styles = [focusRing, css`
    :host { display: flex; flex-direction: column; height: 100%; min-height: 0; color: var(--kite-theme-text-primary); font-family: var(--kite-font-family-ui); background: var(--kite-theme-bg-canvas); }
    header { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding: 18px 24px; flex: none; }
    .badge { display: grid; place-items: center; width: 42px; height: 42px; flex: none; border-radius: 14px; background: var(--kite-theme-accent-lavender); color: var(--kite-theme-accent-default); }
    h1 { margin: 0; font: 600 17px/1.3 var(--kite-font-family-ui); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .grow { flex: 1 1 220px; min-width: 0; }
    .meta { font-size: 13px; color: var(--kite-theme-text-secondary); }
    .stage { flex: 1; min-height: 0; overflow: auto; padding: 8px 24px 40px; }
    .center { display: grid; place-items: center; min-height: 100%; }
    img, video { max-width: 100%; max-height: calc(100vh - 240px); border-radius: 16px; box-shadow: 0 24px 60px -36px var(--kite-theme-shadow-color); }
    img { background: repeating-conic-gradient(var(--kite-theme-bg-surface-sunken) 0 25%, var(--kite-theme-bg-surface-strong) 0 50%) 0 0 / 24px 24px; }
    audio { width: min(520px, 100%); }
    object { width: 100%; height: 100%; min-height: 480px; border-radius: 16px; }
    .code { display: grid; grid-template-columns: auto minmax(0, 1fr); border-radius: 18px; background: var(--kite-theme-bg-surface-strong); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); font: 400 13px/1.7 var(--kite-font-family-mono); }
    .nums, pre { margin: 0; font: inherit; white-space: pre; }
    .nums { padding: 16px 14px 16px 18px; text-align: right; color: var(--kite-theme-text-secondary); user-select: none; border-right: 1px solid var(--kite-theme-border-subtle); }
    pre { padding: 16px 18px; overflow-x: auto; tab-size: 2; }
    .doc { max-width: 720px; margin: 0 auto; font-size: 16.5px; line-height: 1.7; }
    .doc .h { margin: 28px 0 10px; font-weight: 600; line-height: 1.2; }
    .doc .h1 { font: 400 40px/1.1 var(--kite-font-family-display); }
    .doc .h2 { font-size: 24px; }
    .doc .h3 { font-size: 19px; }
    .doc pre { border-radius: 14px; background: var(--kite-theme-bg-surface-sunken); font: 400 13px/1.7 var(--kite-font-family-mono); }
    .doc code { padding: 2px 6px; border-radius: 7px; background: var(--kite-theme-bg-surface-sunken); font: 400 0.88em/1.5 var(--kite-font-family-mono); }
    .doc blockquote { margin: 16px 0; padding: 4px 18px; border-radius: 12px; background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-secondary); }
    .doc hr { border: none; border-top: 1px solid var(--kite-theme-border-subtle); margin: 28px 0; }
    .sheet { overflow: auto; border-radius: 18px; background: var(--kite-theme-bg-surface-strong); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); }
    table { border-collapse: collapse; font-size: 13.5px; font-variant-numeric: tabular-nums; }
    th, td { padding: 9px 16px; text-align: left; border-bottom: 1px solid var(--kite-theme-border-subtle); white-space: nowrap; }
    th { font-weight: 600; }
    .drop { display: flex; flex-direction: column; align-items: center; gap: 14px; width: min(560px, 100%); padding: 56px 28px; border-radius: 28px; text-align: center; background: var(--kite-theme-bg-surface); box-shadow: inset 0 0 0 2px var(--kite-theme-border-subtle); transition: box-shadow 200ms; }
    .drop.over { box-shadow: inset 0 0 0 2px var(--kite-ui-accent); }
    .drop h2 { margin: 0; font: 400 34px/1.1 var(--kite-font-family-display); overflow-wrap: anywhere; }
    .drop p { margin: 0; max-width: 42ch; color: var(--kite-theme-text-secondary); font-size: 15px; }
  `];

  disconnectedCallback() { super.disconnectedCallback(); this.release(); }

  private release() {
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = '';
  }

  protected willUpdate(changed: Map<string, unknown>) {
    if (changed.has('file')) void this.show();
  }

  private async show() {
    this.release();
    this.text = '';
    this.cut = false;
    this.raw = false;
    const { file } = this;
    if (!file) return;
    this.kind = fileKind(file.name, file.type);
    if (MEDIA.includes(this.kind)) { this.url = URL.createObjectURL(file); return; }
    const { text, cut } = await readText(file);
    if (this.file !== file) return;
    if (this.kind === 'unknown' && !text.includes('\u0000')) this.kind = 'text';
    this.text = text;
    this.cut = cut;
    this.requestUpdate();
  }

  private choose() {
    const input = Object.assign(document.createElement('input'), { type: 'file' });
    input.onchange = () => { const file = input.files?.[0]; if (file) this.pass(file); };
    input.click();
  }

  private pass(file: File) { this.dispatchEvent(new CustomEvent('file-chosen', { detail: file, bubbles: true, composed: true })); }

  private lines(text: string) {
    const numbers = Array.from({ length: text.split('\n').length }, (_, i) => i + 1).join('\n');
    return plain`<div class="code"><div class="nums" aria-hidden="true">${numbers}</div><pre tabindex="0">${text}</pre></div>`;
  }

  private inline(text: string) {
    return parseInline(text).map((part) => (part.kind === 'bold' ? plain`<strong>${part.text}</strong>` : part.kind === 'italic' ? plain`<em>${part.text}</em>` : part.kind === 'code' ? plain`<code>${part.text}</code>` : part.text));
  }

  private markdown(): TemplateResult {
    return plain`<div class="doc">${parseMarkdown(this.text).map((block) => {
      if (block.kind === 'heading') return plain`<div class="h h${block.level}" role="heading" aria-level=${block.level}>${this.inline(block.text)}</div>`;
      if (block.kind === 'code') return plain`<pre>${block.text}</pre>`;
      if (block.kind === 'list') { const items = block.items.map((item) => plain`<li>${this.inline(item)}</li>`); return block.ordered ? plain`<ol>${items}</ol>` : plain`<ul>${items}</ul>`; }
      if (block.kind === 'rule') return plain`<hr />`;
      return block.kind === 'quote' ? plain`<blockquote>${this.inline(block.text)}</blockquote>` : plain`<p>${this.inline(block.text)}</p>`;
    })}</div>`;
  }

  private json() {
    try { return this.lines(JSON.stringify(JSON.parse(this.text), null, 2)); } catch { return this.lines(this.text); }
  }

  private table(name: string) {
    const [head = [], ...rows] = parseTable(this.text, /\.tsv$/i.test(name) ? '\t' : ',');
    return plain`<div class="sheet"><table><thead><tr>${head.map((cell) => plain`<th>${cell}</th>`)}</tr></thead><tbody>${rows.map((row) => plain`<tr>${row.map((cell) => plain`<td>${cell}</td>`)}</tr>`)}</tbody></table></div>`;
  }

  private message(title: string, body: string) {
    return html`<div class="center"><div class="drop"><kite-icon name="file" size="36"></kite-icon><h2>${title}</h2><p>${body}</p></div></div>`;
  }

  private body(file: File) {
    if (this.raw) return this.lines(this.text);
    switch (this.kind) {
      case 'image': return html`<div class="center"><img src=${this.url} alt=${file.name} @load=${(event: Event) => { const image = event.target as HTMLImageElement; this.size = `${image.naturalWidth} × ${image.naturalHeight}`; }} /></div>`;
      case 'audio': return html`<div class="center"><audio controls src=${this.url}></audio></div>`;
      case 'video': return html`<div class="center"><video controls src=${this.url}></video></div>`;
      case 'pdf': return html`<object data=${this.url} type="application/pdf" aria-label=${file.name}>${this.message('This PDF can’t show here', 'Drag the file onto the tab strip to open it in the PDF viewer.')}</object>`;
      case 'markdown': return this.markdown();
      case 'json': return this.json();
      case 'table': return this.table(file.name);
      case 'text': return this.lines(this.text);
      default: return this.message('No preview for this type', 'Kite can show images, audio, video, PDF, Markdown, JSON, tables and plain text.');
    }
  }

  private renderEmpty() {
    const drop = (event: DragEvent) => { event.preventDefault(); event.stopPropagation(); this.over = false; const file = event.dataTransfer?.files[0]; if (file) this.pass(file); };
    return html`<div class="stage"><div class="center"><div class="drop ${this.over ? 'over' : ''}" @dragover=${(event: DragEvent) => { event.preventDefault(); this.over = true; }} @dragleave=${() => (this.over = false)} @drop=${drop}>
      <kite-icon name="file" size="40"></kite-icon>
      <h2>${this.name ? t('Choose {0} again', this.name) : 'Look inside a file'}</h2>
      <p>${this.name ? 'Kite doesn’t keep a copy of files you preview, so it needs you to pick this one again.' : 'Drop a file here or choose one. It opens on this device and is never uploaded.'}</p>
      <kite-button tone="primary" @click=${() => this.choose()}>Choose a file</kite-button>
    </div></div></div>`;
  }

  render() {
    const { file } = this;
    if (!file) return this.renderEmpty();
    const formatted = this.kind === 'markdown' || this.kind === 'json' || this.kind === 'table';
    return html`<header><span class="badge"><kite-icon name="file" size="22"></kite-icon></span>
      <div class="grow">${plain`<h1>${file.name}</h1>`}<div class="meta">${KIND_NAMES[this.kind]} · ${formatBytes(file.size)}${this.size && this.kind === 'image' ? ` · ${this.size}` : ''} <span>· stays on this device</span>${this.cut ? ' · showing the first 2 MB' : ''}</div></div>
      ${formatted ? html`<kite-button tone="secondary" @click=${() => (this.raw = !this.raw)}>${this.raw ? 'Show formatted' : 'Show source'}</kite-button>` : nothing}
      <kite-button tone="ghost" @click=${() => this.choose()}>Open another</kite-button></header>
      <div class="stage">${this.body(file)}</div>`;
  }
}

customElements.define('kite-file-preview', FilePreview);
