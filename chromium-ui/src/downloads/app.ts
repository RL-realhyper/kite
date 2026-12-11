import { LitElement, css, html, nothing } from 'lit';
import { bridge, type DownloadItem } from '../lib/bridge';
import { applyAppearance, watchSystemAppearance } from '../lib/theme';
import { dayLabel, formatBytes, formatEta, formatSpeed, SpeedMeter } from '../lib/format';
import { focusRing } from '../components/controls';
import type { Prefs } from '../lib/prefs';

const EXT_ICON: Record<string, string> = { pdf: 'reader', zip: 'copy', csv: 'reader', exe: 'warning', dmg: 'downloads', png: 'camera', jpg: 'camera', mp4: 'pip' };

export class DownloadsApp extends LitElement {
  static properties = { items: { state: true }, query: { state: true }, prefs: { state: true } };
  items: DownloadItem[] = [];
  query = '';
  prefs: Prefs = {};
  private meters = new Map<string, SpeedMeter>();
  private smoothed = new Map<string, number>();

  static styles = [focusRing, css`
    :host { display: block; min-height: 100vh; padding: 32px clamp(16px, 4vw, 48px) 96px; font-family: var(--kite-font-family-ui); color: var(--kite-theme-text-primary); }
    .wrap { max-width: 860px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
    header { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; margin-bottom: 12px; }
    h1 { flex: 1; margin: 0; font: 400 44px/1.1 var(--kite-font-family-display); }
    .search { display: flex; align-items: center; gap: 8px; height: 42px; padding: 0 16px; border-radius: 999px; background: var(--kite-theme-bg-surface-sunken); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); color: var(--kite-theme-text-secondary); }
    .search input { border: none; background: none; outline: none; width: 200px; color: var(--kite-theme-text-primary); font: 400 14px/1 var(--kite-font-family-ui); }
    .summary { display: flex; gap: 18px; flex-wrap: wrap; padding: 14px 18px; border-radius: var(--kite-radius-card); background: color-mix(in srgb, var(--kite-theme-accent-lavender) 45%, transparent); font: 500 14px/1.3 var(--kite-font-family-ui); }
    .summary strong { font: 600 22px/1 var(--kite-font-family-mono); color: var(--kite-ui-accent); }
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
    .bar span { display: block; height: 100%; border-radius: 3px; background: linear-gradient(90deg, var(--kite-ui-accent), #F3A6C8); transition: width 250ms linear; }
    .bar.paused span { background: var(--kite-theme-text-secondary); }
    .actions { display: flex; gap: 4px; flex: none; }
    .icon-btn { all: unset; cursor: pointer; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 12px; color: var(--kite-theme-text-secondary); }
    .icon-btn:hover { background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-primary); }
    .text-btn { all: unset; cursor: pointer; padding: 6px 12px; border-radius: 999px; font: 500 13px/1 var(--kite-font-family-ui); color: var(--kite-theme-text-link); }
    .text-btn:hover { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 60%, transparent); }
    .empty { text-align: center; padding: 72px 0; color: var(--kite-theme-text-secondary); }
  `];

  async connectedCallback() {
    super.connectedCallback();
    this.prefs = await bridge().getPrefs();
    applyAppearance(this.prefs);
    watchSystemAppearance(() => applyAppearance(this.prefs));
    bridge().onPrefsChanged((p) => { this.prefs = p; applyAppearance(p); });
    this.update_(await bridge().getDownloads());
    bridge().onDownloadsChanged((items) => this.update_(items));
  }

  private update_(items: DownloadItem[]) {
    for (const item of items) {
      if (item.state !== 'in_progress') { this.meters.delete(item.id); this.smoothed.delete(item.id); continue; }
      const meter = this.meters.get(item.id) ?? new SpeedMeter();
      this.meters.set(item.id, meter);
      const measured = meter.push(item.receivedBytes);
      const reported = item.bytesPerSecond || measured;
      const previous = this.smoothed.get(item.id);
      this.smoothed.set(item.id, previous === undefined ? reported : previous * 0.7 + reported * 0.3);
    }
    this.items = items;
  }

  private speed(item: DownloadItem) { return this.smoothed.get(item.id) ?? 0; }

  private isActive(item: DownloadItem) { return item.state === 'in_progress' || item.state === 'paused'; }

  private renderItem(item: DownloadItem) {
    const ext = item.fileName.split('.').pop() ?? '';
    const percent = item.totalBytes ? (item.receivedBytes / item.totalBytes) * 100 : 0;
    const active = item.state === 'in_progress';
    const speed = this.speed(item);
    const showSpeed = this.prefs['downloads.showSpeed'] !== false;
    const b = bridge();
    return html`<div class="item">
      <div class="badge ${item.state === 'blocked' || item.state === 'failed' ? 'warn' : ''}"><kite-icon name=${item.state === 'blocked' ? 'warning' : EXT_ICON[ext] ?? 'downloads'} size="22"></kite-icon></div>
      <div class="info">
        <div class="name ${item.state === 'cancelled' ? 'dim' : ''}" title=${item.fileName}>${item.fileName}</div>
        ${active || item.state === 'paused' ? html`
          <div class="bar ${item.state === 'paused' ? 'paused' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.round(percent)}><span style="width:${percent}%"></span></div>
          <div class="meta">
            ${active && showSpeed ? html`<span class="speed">${formatSpeed(speed)}</span>` : nothing}
            <span>${formatBytes(item.receivedBytes)} of ${formatBytes(item.totalBytes)}</span>
            ${active ? html`<span>${formatEta((item.totalBytes - item.receivedBytes) / Math.max(speed, 1))}</span>` : html`<span>Paused</span>`}
          </div>`
        : html`<div class="meta"><span>${item.host}</span><span>${formatBytes(item.totalBytes)}</span>
            ${item.state === 'complete' && item.endTime ? html`<span>${(item.totalBytes / Math.max(1, (item.endTime - item.startTime) / 1000) / 1048576).toFixed(1)} MB/s average</span>` : nothing}
            ${item.state === 'cancelled' ? html`<span>Cancelled</span>` : nothing}${item.reason ? html`<span>${item.reason}</span>` : nothing}</div>`}
      </div>
      <div class="actions">
        ${active ? html`<button class="icon-btn" aria-label="Pause ${item.fileName}" @click=${() => b.pauseDownload(item.id)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><line x1="9" y1="6" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="18"/></svg></button>` : nothing}
        ${item.state === 'paused' ? html`<button class="text-btn" @click=${() => b.resumeDownload(item.id)}>Resume</button>` : nothing}
        ${active || item.state === 'paused' ? html`<button class="icon-btn" aria-label="Cancel ${item.fileName}" @click=${() => b.cancelDownload(item.id)}><kite-icon name="close" size="18"></kite-icon></button>` : nothing}
        ${item.state === 'complete' ? html`<button class="text-btn" @click=${() => b.openDownload(item.id)}>Open</button><button class="icon-btn" aria-label="Show ${item.fileName} in folder" @click=${() => b.showDownloadInFolder(item.id)}><kite-icon name="external-link" size="18"></kite-icon></button>` : nothing}
        ${item.state === 'cancelled' || item.state === 'failed' ? html`<button class="text-btn" @click=${() => b.retryDownload(item.id)}>Retry</button>` : nothing}
        ${item.state !== 'in_progress' && item.state !== 'paused' ? html`<button class="icon-btn" aria-label="Remove ${item.fileName} from list" @click=${() => b.removeDownload(item.id)}><kite-icon name="trash" size="18"></kite-icon></button>` : nothing}
      </div>
    </div>`;
  }

  render() {
    const q = this.query.toLowerCase();
    const shown = this.items.filter((d) => `${d.fileName} ${d.host}`.toLowerCase().includes(q)).sort((a, b) => Number(this.isActive(b)) - Number(this.isActive(a)) || b.startTime - a.startTime);
    const active = this.items.filter((d) => d.state === 'in_progress');
    const total = active.reduce((sum, d) => sum + this.speed(d), 0);
    const remaining = active.reduce((sum, d) => sum + (d.totalBytes - d.receivedBytes), 0);
    let lastGroup = '';
    return html`<div class="wrap">
      <header>
        <h1>Downloads</h1>
        <label class="search"><kite-icon name="search" size="16"></kite-icon><input type="search" placeholder="Search downloads" aria-label="Search downloads" @input=${(e: Event) => (this.query = (e.target as HTMLInputElement).value)} /></label>
        <kite-button tone="ghost" @click=${() => bridge().clearDownloads()}>Clear list</kite-button>
      </header>
      ${active.length ? html`<div class="summary" role="status" aria-live="polite">
        <span><strong>${formatSpeed(total)}</strong> total</span>
        <span>${active.length} downloading</span>
        <span>${formatBytes(remaining)} to go · ${formatEta(remaining / Math.max(total, 1))}</span></div>` : nothing}
      ${shown.length === 0 ? html`<div class="empty">${this.query ? 'No downloads match your search.' : 'Files you download appear here.'}</div>` : shown.map((d) => {
        const group = d.state === 'in_progress' || d.state === 'paused' ? 'In progress' : dayLabel(d.startTime);
        const header = group !== lastGroup ? html`<div class="group">${group}</div>` : nothing;
        lastGroup = group;
        return html`${header}${this.renderItem(d)}`;
      })}
    </div>`;
  }
}

customElements.define('kite-downloads-app', DownloadsApp);
