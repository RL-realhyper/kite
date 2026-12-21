import { LitElement, css, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { html, phrase, t } from '../lib/i18n';
import { bridge, type DownloadItem } from '../lib/bridge';
import { applyAppearance, watchSystemAppearance } from '../lib/theme';
import { DownloadSpeeds, iconOf, isActive, newestFirst, percentOf, secondsLeft } from '../lib/downloads';
import { dayLabel, formatBytes, formatEta, formatSpeed } from '../lib/format';
import { focusRing } from '../components/controls';
import type { Prefs } from '../lib/prefs';

export class DownloadsApp extends LitElement {
  static properties = { items: { state: true }, query: { state: true }, prefs: { state: true } };
  items: DownloadItem[] = [];
  query = '';
  prefs: Prefs = {};
  private speeds = new DownloadSpeeds();

  static styles = [focusRing, css`
    :host { display: block; min-height: 100vh; padding: 32px clamp(16px, 4vw, 48px) 96px; font-family: var(--kite-font-family-ui); color: var(--kite-theme-text-primary); }
    .wrap { max-width: 860px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
    header { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; margin-bottom: 12px; }
    h1 { flex: 1; margin: 0; font: 400 44px/1.1 var(--kite-font-family-display); }
    .search { display: flex; align-items: center; gap: 8px; height: 42px; padding: 0 16px; border-radius: 999px; background: var(--kite-theme-bg-surface-sunken); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); color: var(--kite-theme-text-secondary); }
    .search input { border: none; background: none; outline: none; width: 200px; color: var(--kite-theme-text-primary); font: 400 14px/1 var(--kite-font-family-ui); }
    .summary { display: flex; align-items: baseline; gap: 18px; flex-wrap: wrap; padding: 14px 18px; border-radius: var(--kite-radius-card); background: color-mix(in srgb, var(--kite-theme-accent-lavender) 45%, transparent); font: 500 14px/1.3 var(--kite-font-family-ui); }
    .summary strong { font: 600 22px/1 var(--kite-font-family-mono); color: var(--kite-ui-accent); }
    .summary .text-btn { margin-left: auto; }
    .group { margin: 18px 4px 2px; font: 600 12px/1 var(--kite-font-family-ui); letter-spacing: 0.08em; text-transform: uppercase; color: var(--kite-theme-text-secondary); }
    .item { display: flex; gap: 16px; align-items: center; padding: 16px 18px; border-radius: var(--kite-radius-card); background: var(--kite-glass-bg, var(--kite-theme-bg-surface)); backdrop-filter: var(--kite-glass-filter, none); -webkit-backdrop-filter: var(--kite-glass-filter, none);
      box-shadow: 0 0 0 1px var(--kite-theme-border-luminous), 0 12px 32px -26px var(--kite-theme-shadow-color); animation: lift var(--kite-motion-duration-slow) var(--kite-motion-easing-emphasized) both; }
    @keyframes lift { from { opacity: 0; transform: translateY(8px); filter: blur(8px); } }
    :host-context([data-reduce-transparency='true']) .item { backdrop-filter: none; background: var(--kite-theme-bg-surface-strong); }
    .badge { display: grid; place-items: center; width: 46px; height: 46px; flex: none; border-radius: 14px; background: var(--kite-theme-accent-lavender); color: var(--kite-ui-accent); }
    .badge.warn { background: var(--kite-theme-accent-halo); color: #0E1A33; }
    .info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
    .name { font: 600 15px/1.3 var(--kite-font-family-ui); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .name.dim { text-decoration: line-through; color: var(--kite-theme-text-secondary); }
    .meta { font: 400 13px/1.4 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); display: flex; gap: 10px; flex-wrap: wrap; }
    .speed { font: 600 13px/1.4 var(--kite-font-family-mono); color: var(--kite-ui-accent); }
    .bar { height: 6px; border-radius: 3px; background: var(--kite-theme-bg-surface-sunken); overflow: hidden; }
    .bar span { display: block; height: 100%; border-radius: 3px; background: linear-gradient(90deg, var(--kite-ui-accent), #F3A6C8); transform-origin: left; transition: transform 250ms linear; }
    .bar.unknown span { width: 40%; animation: drift 1.4s var(--kite-motion-easing-standard) infinite alternate; }
    @keyframes drift { from { transform: translateX(-20%); } to { transform: translateX(170%); } }
    .bar.paused span { background: var(--kite-theme-text-secondary); }
    .actions { display: flex; align-items: center; gap: 4px; flex: none; }
    .icon-btn { all: unset; cursor: pointer; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 12px; color: var(--kite-theme-text-secondary); }
    .icon-btn:hover { background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-primary); }
    .text-btn { all: unset; cursor: pointer; padding: 6px 12px; border-radius: 999px; font: 500 13px/1 var(--kite-font-family-ui); color: var(--kite-theme-text-link); }
    .text-btn:hover { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 60%, transparent); }
    .icon-btn:focus-visible, .text-btn:focus-visible { outline: 2px solid var(--kite-ui-focus); outline-offset: 1px; }
    @media (max-width: 640px) { .item { flex-wrap: wrap; } .actions { width: 100%; justify-content: flex-end; } }
    .empty { text-align: center; padding: 72px 0; color: var(--kite-theme-text-secondary); }
  `];

  async connectedCallback() {
    super.connectedCallback();
    this.prefs = await bridge().getPrefs();
    applyAppearance(this.prefs);
    watchSystemAppearance(() => applyAppearance(this.prefs));
    bridge().onPrefsChanged((p) => { this.prefs = p; applyAppearance(p); });
    this.show(await bridge().getDownloads());
    bridge().onDownloadsChanged((items) => this.show(items));
  }

  private show(items: DownloadItem[]) {
    this.speeds.update(items);
    this.items = items;
  }

  private act(icon: string, label: string, run: () => void) {
    return html`<button class="icon-btn" aria-label=${label} title=${label} @click=${run}><kite-icon name=${icon} size="18"></kite-icon></button>`;
  }

  private renderActive(item: DownloadItem) {
    const running = item.state === 'in_progress';
    const known = item.totalBytes > 0;
    const speed = this.speeds.of(item);
    return html`
      <div class="bar ${running ? '' : 'paused'} ${known ? '' : 'unknown'}" role="progressbar" aria-label=${item.fileName} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${known ? Math.round(percentOf(item)) : nothing}><span style=${known ? `transform:scaleX(${percentOf(item) / 100})` : ''}></span></div>
      <div class="meta">
        ${running ? (this.prefs['downloads.showSpeed'] === false ? nothing : html`<span class="speed">${formatSpeed(speed)}</span>`) : html`<span>Paused</span>`}
        <span>${known ? phrase('{0} of {1}', formatBytes(item.receivedBytes), formatBytes(item.totalBytes)) : formatBytes(item.receivedBytes)}</span>
        ${running && known ? html`<span>${formatEta(secondsLeft([item], speed))}</span>` : nothing}
        <span>${item.host}</span>
      </div>`;
  }

  private renderFinished(item: DownloadItem) {
    const seconds = item.endTime ? Math.max(1, (item.endTime - item.startTime) / 1000) : 0;
    const note = item.missing ? t('Moved or deleted') : item.state === 'cancelled' ? t('Cancelled') : item.state === 'complete' ? '' : item.reason ?? t('Didn’t finish');
    return html`<div class="meta"><span>${item.host}</span>${item.totalBytes > 0 ? html`<span>${formatBytes(item.totalBytes)}</span>` : nothing}
      ${item.state === 'complete' && seconds ? html`<span>${phrase('{0} average', formatSpeed(item.totalBytes / seconds))}</span>` : nothing}
      ${note ? html`<span>${note}</span>` : nothing}</div>`;
  }

  private renderActions(item: DownloadItem) {
    const kite = bridge();
    const { id, fileName } = item;
    if (isActive(item)) return html`
      <button class="text-btn" aria-pressed=${String(Boolean(item.openWhenDone))} @click=${() => kite.openDownloadWhenDone(id, !item.openWhenDone)}>${item.openWhenDone ? 'Opens when done ✓' : 'Open when done'}</button>
      ${item.state === 'paused' ? this.act('play', t('Resume {0}', fileName), () => kite.resumeDownload(id)) : this.act('pause', t('Pause {0}', fileName), () => kite.pauseDownload(id))}
      ${this.act('close', t('Cancel {0}', fileName), () => kite.cancelDownload(id))}`;
    if (item.state === 'blocked') return html`<button class="text-btn" @click=${() => kite.keepDownload(id)}>Keep anyway</button>${this.act('trash', t('Delete {0}', fileName), () => kite.removeDownload(id))}`;
    const ready = item.state === 'complete' && !item.missing;
    return html`
      ${ready ? html`<button class="text-btn" @click=${() => kite.openDownload(id)}>Open</button>` : html`<button class="text-btn" @click=${() => kite.retryDownload(id)}>Download again</button>`}
      ${this.act('copy', t('Copy the link of {0}', fileName), () => navigator.clipboard.writeText(item.url).catch(() => undefined))}
      ${ready ? this.act('folder', t('Show {0} in its folder', fileName), () => kite.showDownloadInFolder(id)) : nothing}
      ${this.act('trash', t('Remove {0} from the list', fileName), () => kite.removeDownload(id))}`;
  }

  private renderItem(item: DownloadItem) {
    const gone = item.missing || item.state === 'cancelled';
    return html`<div class="item">
      <div class="badge ${item.state === 'blocked' || item.state === 'failed' ? 'warn' : ''}"><kite-icon name=${iconOf(item)} size="22"></kite-icon></div>
      <div class="info"><div class="name ${gone ? 'dim' : ''}" title=${item.fileName}>${item.fileName}</div>${isActive(item) ? this.renderActive(item) : this.renderFinished(item)}</div>
      <div class="actions">${this.renderActions(item)}</div>
    </div>`;
  }

  private renderSummary() {
    const running = this.items.filter((item) => item.state === 'in_progress');
    if (!running.length) return nothing;
    const speed = this.speeds.total();
    const remaining = running.reduce((sum, item) => sum + Math.max(0, item.totalBytes - item.receivedBytes), 0);
    return html`<div class="summary"><span>${phrase('{0} total', html`<strong>${formatSpeed(speed)}</strong>`)}</span>
      <span>${t('{0} downloading', running.length)}</span>
      <span>${[t('{0} to go', formatBytes(remaining)), formatEta(secondsLeft(running, speed))].filter(Boolean).join(' · ')}</span>
      <button class="text-btn" @click=${() => running.forEach((item) => bridge().pauseDownload(item.id))}>Pause all</button></div>`;
  }

  render() {
    const wanted = this.query.trim().toLowerCase();
    const shown = newestFirst(this.items.filter((item) => `${item.fileName} ${item.host}`.toLowerCase().includes(wanted)));
    const groups = new Map<string, DownloadItem[]>();
    for (const item of shown) {
      const name = isActive(item) ? t('In progress') : t(dayLabel(item.startTime));
      groups.set(name, [...(groups.get(name) ?? []), item]);
    }
    return html`<div class="wrap">
      <header>
        <h1>Downloads</h1>
        <label class="search"><kite-icon name="search" size="16"></kite-icon><input type="search" placeholder="Search downloads" aria-label="Search downloads" @input=${(event: Event) => (this.query = (event.target as HTMLInputElement).value)} /></label>
        <kite-button tone="ghost" icon="folder" @click=${() => bridge().openDownloadsFolder()}>Open folder</kite-button>
        <kite-button tone="ghost" @click=${() => bridge().clearDownloads()}>Clear list</kite-button>
      </header>
      ${this.renderSummary()}
      ${shown.length ? [...groups].map(([name, items]) => html`<div class="group">${name}</div>${repeat(items, (item) => item.id, (item) => this.renderItem(item))}`) : html`<div class="empty">${wanted ? 'No downloads match your search.' : 'Files you download appear here.'}</div>`}
    </div>`;
  }
}

customElements.define('kite-downloads-app', DownloadsApp);
