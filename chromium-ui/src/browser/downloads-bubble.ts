import { LitElement, css, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { bridge, type DownloadItem } from '../lib/bridge';
import { DownloadSpeeds, iconOf, isActive, newestFirst, percentOf, secondsLeft } from '../lib/downloads';
import { formatBytes, formatEta, formatSpeed } from '../lib/format';
import { html, phrase, t } from '../lib/i18n';
import { panelBase } from './panels';

const SHOWN = 8;

export class DownloadsBubble extends LitElement {
  static properties = { items: { state: true }, copied: { state: true } };
  items: DownloadItem[] = [];
  copied = '';
  private speeds = new DownloadSpeeds();
  private stop?: () => void;

  static styles = [...panelBase, css`
    :host { width: 400px; padding: 16px; }
    header { display: flex; align-items: center; gap: 4px; padding: 2px 0 2px 6px; }
    .act { all: unset; box-sizing: border-box; display: grid; place-items: center; flex: none; width: 32px; height: 32px; border-radius: 10px; cursor: pointer; color: var(--kite-theme-text-secondary); transition: background var(--kite-motion-duration-fast), color var(--kite-motion-duration-fast); }
    .act:hover { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 60%, transparent); color: var(--kite-theme-text-primary); }
    .act.on { color: var(--kite-theme-accent-default); }
    .act:focus-visible, .open:focus-visible, .pill:focus-visible, .link:focus-visible { outline: 2px solid var(--kite-theme-focus-ring); outline-offset: 1px; }
    .link { padding: 9px 8px; border-radius: 10px; }
    .total { display: flex; align-items: center; gap: 12px; margin: 10px 0 4px; padding: 10px 8px 10px 14px; border-radius: 16px; background: color-mix(in srgb, var(--kite-theme-accent-lavender) 45%, transparent); }
    .total strong { font: 600 18px/1 var(--kite-font-family-mono); color: var(--kite-theme-accent-default); white-space: nowrap; }
    .pill { all: unset; flex: none; cursor: pointer; padding: 8px 12px; border-radius: 999px; font: 600 12.5px/1 var(--kite-font-family-ui); background: var(--kite-theme-bg-surface-strong); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); }
    .pill:hover { box-shadow: inset 0 0 0 1px var(--kite-theme-accent-default); }
    ul { list-style: none; margin: 8px 0 0; padding: 0; max-height: min(560px, calc(100vh - 230px)); overflow-y: auto; }
    :host([framed]) ul { max-height: 470px; }
    ul::-webkit-scrollbar { width: 6px; }
    ul::-webkit-scrollbar-thumb { border-radius: 3px; background: color-mix(in srgb, var(--kite-theme-text-secondary) 45%, transparent); }
    li { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; align-items: center; column-gap: 12px; padding: 8px 4px 8px 6px; border-radius: 16px; transition: background var(--kite-motion-duration-fast); }
    li:hover, li:focus-within { background: color-mix(in srgb, var(--kite-theme-bg-surface-sunken) 80%, transparent); }
    .tile { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 13px; background: var(--kite-theme-accent-lavender); color: var(--kite-theme-accent-default); }
    .tile.warn { background: var(--kite-theme-accent-halo); color: #0E1A33; }
    .open { all: unset; display: block; min-width: 0; border-radius: 8px; }
    button.open { cursor: pointer; }
    .name { font: 600 14px/1.35 var(--kite-font-family-ui); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    button.open:hover .name { color: var(--kite-theme-text-link); }
    .name.gone { color: var(--kite-theme-text-secondary); text-decoration: line-through; }
    .bar { height: 5px; margin: 7px 0 5px; border-radius: 3px; background: var(--kite-theme-bg-surface-sunken); overflow: hidden; box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); }
    .bar span { display: block; height: 100%; border-radius: 3px; transform-origin: left; background: linear-gradient(90deg, var(--kite-theme-accent-default), #F3A6C8); transition: transform 250ms linear; }
    .bar.paused span { background: var(--kite-theme-text-secondary); }
    .bar.unknown span { width: 40%; animation: drift 1.4s var(--kite-motion-easing-standard) infinite alternate; }
    @keyframes drift { from { transform: translateX(-20%); } to { transform: translateX(170%); } }
    .meta { display: flex; flex-wrap: wrap; gap: 2px 10px; font: 400 12.5px/1.45 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); font-variant-numeric: tabular-nums; }
    .speed { font: 600 12px/1.5 var(--kite-font-family-mono); color: var(--kite-theme-accent-default); }
    .acts { display: flex; gap: 2px; }
    li.busy .tile { grid-row: 1 / 3; }
    .run { grid-column: 2 / 4; min-width: 0; padding-right: 8px; }
    .run .bar { margin-top: 2px; }
    .when { all: unset; margin-left: auto; cursor: pointer; border-radius: 6px; color: var(--kite-theme-text-link); }
    .when:hover { text-decoration: underline; }
    .when:focus-visible { outline: 2px solid var(--kite-theme-focus-ring); outline-offset: 1px; }
    .more { grid-column: 2 / 4; display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
    .late { opacity: 0; transition: opacity var(--kite-motion-duration-fast); }
    li:hover .late, li:focus-within .late { opacity: 1; }
    @media (hover: none) { .late { opacity: 1; } }
    footer { display: flex; justify-content: space-between; margin-top: 8px; padding-top: 6px; border-top: 1px solid var(--kite-theme-border-subtle); }
    .empty { display: grid; justify-items: center; gap: 10px; padding: 34px 20px 30px; text-align: center; font-size: 14px; color: var(--kite-theme-text-secondary); }
    .empty .tile { width: 56px; height: 56px; border-radius: 18px; }
  `];

  async connectedCallback() {
    super.connectedCallback();
    this.show(await bridge().getDownloads());
    this.stop = bridge().onDownloadsChanged((items) => this.show(items));
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stop?.();
  }

  private show(items: DownloadItem[]) {
    this.speeds.update(items);
    this.items = items;
  }

  private go(action: string) { this.dispatchEvent(new CustomEvent('menu-action', { detail: action, bubbles: true, composed: true })); }

  private async copyLink(item: DownloadItem) {
    await navigator.clipboard.writeText(item.url).catch(() => undefined);
    this.copied = item.id;
    window.setTimeout(() => { if (this.copied === item.id) this.copied = ''; }, 1600);
  }

  private pauseAll(running: DownloadItem[]) { for (const item of running) bridge().pauseDownload(item.id); }

  private resumeAll(waiting: DownloadItem[]) { for (const item of waiting) bridge().resumeDownload(item.id); }

  private act(icon: string, label: string, run: () => void, look = '') {
    return html`<button class="act ${look}" aria-label=${label} title=${label} @click=${run}><kite-icon name=${icon} size="18"></kite-icon></button>`;
  }

  private renderTotal() {
    const running = this.items.filter((item) => item.state === 'in_progress');
    const waiting = this.items.filter((item) => item.state === 'paused');
    if (!running.length && !waiting.length) return nothing;
    const speed = this.speeds.total();
    return html`<div class="total">
      <strong>${formatSpeed(speed)}</strong>
      <span class="grow muted">${running.length ? [t('{0} downloading', running.length), formatEta(secondsLeft(this.items, speed))].filter(Boolean).join(' · ') : t('Paused')}</span>
      ${running.length ? html`<button class="pill" @click=${() => this.pauseAll(running)}>Pause all</button>` : html`<button class="pill" @click=${() => this.resumeAll(waiting)}>Resume all</button>`}
    </div>`;
  }

  private renderRunning(item: DownloadItem) {
    const running = item.state === 'in_progress';
    const known = item.totalBytes > 0;
    const speed = this.speeds.of(item);
    const percent = Math.round(percentOf(item));
    return html`<div class="run"><div class="bar ${running ? '' : 'paused'} ${known ? '' : 'unknown'}" role="progressbar" aria-label=${item.fileName} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${known ? percent : nothing}><span style=${known ? `transform:scaleX(${percentOf(item) / 100})` : ''}></span></div>
      <div class="meta">${running ? html`<span class="speed">${formatSpeed(speed)}</span>` : html`<span>Paused</span>`}
        <span>${known ? phrase('{0} of {1}', formatBytes(item.receivedBytes), formatBytes(item.totalBytes)) : formatBytes(item.receivedBytes)}</span>
        ${running && known ? html`<span>${formatEta(secondsLeft([item], speed))}</span>` : nothing}
        <button class="when" aria-pressed=${String(Boolean(item.openWhenDone))} @click=${() => bridge().openDownloadWhenDone(item.id, !item.openWhenDone)}>${item.openWhenDone ? 'Opens when done ✓' : 'Open when done'}</button></div></div>`;
  }

  private renderFinished(item: DownloadItem) {
    const ready = item.state === 'complete' && !item.missing;
    const note = item.missing ? t('Moved or deleted') : item.state === 'complete' ? t('Done') : item.state === 'cancelled' ? t('Cancelled') : item.reason ?? t('Didn’t finish');
    const body = html`<div class="name ${item.missing || item.state === 'cancelled' ? 'gone' : ''}" title=${item.fileName}>${item.fileName}</div>
      <div class="meta">${item.totalBytes > 0 && item.state === 'complete' ? html`<span>${formatBytes(item.totalBytes)}</span>` : nothing}<span>${note}</span>${item.host && item.state === 'complete' ? html`<span>${item.host}</span>` : nothing}</div>`;
    return ready ? html`<button class="open" aria-label=${t('Open {0}', item.fileName)} @click=${() => bridge().openDownload(item.id)}>${body}</button>` : html`<div class="open">${body}</div>`;
  }

  private renderActions(item: DownloadItem) {
    const kite = bridge();
    const { id, fileName } = item;
    if (isActive(item)) return html`
      ${item.state === 'paused' ? this.act('play', t('Resume {0}', fileName), () => kite.resumeDownload(id)) : this.act('pause', t('Pause {0}', fileName), () => kite.pauseDownload(id))}
      ${this.act('close', t('Cancel {0}', fileName), () => kite.cancelDownload(id))}`;
    const copied = this.copied === id;
    return html`
      ${this.act(copied ? 'check' : 'copy', copied ? t('Link copied') : t('Copy the link of {0}', fileName), () => this.copyLink(item), copied ? 'on' : 'late')}
      ${item.state === 'complete' && !item.missing ? this.act('folder', t('Show {0} in its folder', fileName), () => kite.showDownloadInFolder(id)) : nothing}
      ${item.state === 'cancelled' || item.state === 'failed' || item.missing ? this.act('reload', t('Download {0} again', fileName), () => kite.retryDownload(id)) : nothing}
      ${item.state === 'blocked' ? nothing : this.act('trash', t('Remove {0} from the list', fileName), () => kite.removeDownload(id), 'late')}`;
  }

  private renderMore(item: DownloadItem) {
    if (item.state === 'blocked') return html`<div class="more"><button class="pill" @click=${() => bridge().removeDownload(item.id)}>Delete it</button><button class="pill" @click=${() => bridge().keepDownload(item.id)}>Keep anyway</button></div>`;
    return nothing;
  }

  render() {
    const shown = newestFirst(this.items).slice(0, SHOWN);
    const finished = this.items.some((item) => !isActive(item));
    return html`
      <header><h2 class="grow">Downloads</h2>${this.act('folder', t('Open the downloads folder'), () => bridge().openDownloadsFolder())}<button class="link" @click=${() => this.go('kite://downloads')}>Show all</button></header>
      ${this.renderTotal()}
      ${shown.length ? html`<ul>${repeat(shown, (item) => item.id, (item) => html`<li class=${isActive(item) ? 'busy' : ''}>
        <span class="tile ${item.state === 'blocked' || item.state === 'failed' ? 'warn' : ''}"><kite-icon name=${iconOf(item)} size="20"></kite-icon></span>
        ${isActive(item) ? html`<div class="name" title=${item.fileName}>${item.fileName}</div>` : this.renderFinished(item)}
        <div class="acts">${this.renderActions(item)}</div>
        ${isActive(item) ? this.renderRunning(item) : this.renderMore(item)}</li>`)}</ul>`
        : html`<div class="empty"><span class="tile"><kite-icon name="downloads" size="26"></kite-icon></span>Files you download appear here.</div>`}
      <footer>${finished ? html`<button class="link" @click=${() => bridge().clearDownloads()}>Clear finished</button>` : html`<span></span>`}<button class="link" @click=${() => this.go('kite://settings#downloads')}>Download settings</button></footer>`;
  }
}

customElements.define('kite-downloads-bubble', DownloadsBubble);
