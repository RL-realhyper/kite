import { LitElement, css, nothing } from 'lit';
import { html } from '../lib/i18n';
import { hasNativeSettings } from '../lib/native-prefs';
import { DOWNLOAD_PAGE, installUpdate, onUpdate, readUpdate, restartForUpdate } from '../lib/native-updates';
import { updateAction, updateText, type UpdateState } from '../lib/update-text';
import './controls';

class UpdateNote extends LitElement {
  static properties = { news: { state: true }, hiddenFor: { state: true } };
  static styles = css`
    :host { display: contents; }
    div { margin: var(--note-gap, 0); display: flex; align-items: center; gap: 12px; box-sizing: border-box; padding: 10px 10px 10px 16px; border-radius: 20px; background: var(--kite-theme-bg-surface-strong); color: var(--kite-theme-text-primary); font: 500 13.5px/1.4 var(--kite-font-family-ui); box-shadow: 0 0 0 1px var(--kite-theme-border-luminous), 0 16px 40px -24px var(--kite-theme-shadow-color); animation: arrive var(--kite-motion-duration-slow) var(--kite-motion-easing-standard); }
    kite-icon { flex: none; color: var(--kite-theme-accent-default); }
    span { flex: 1; min-width: 0; }
    @keyframes arrive { from { opacity: 0; transform: translateY(8px); } }
    @media (prefers-reduced-motion: reduce) { div { animation: none; } }
  `;
  news: UpdateState | null = null;
  hiddenFor = '';
  private stopListening?: () => void;

  async connectedCallback() {
    super.connectedCallback();
    if (!hasNativeSettings()) return;
    this.stopListening = onUpdate((news) => (this.news = news));
    try { this.news = await readUpdate(); } catch { this.news = null; }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stopListening?.();
  }

  render() {
    const { news } = this;
    const action = news && updateAction(news);
    if (!news || !action || this.hiddenFor === news.version) return nothing;
    const button = {
      download: html`<kite-button tone="primary" @click=${() => Object.assign(document.createElement('a'), { href: DOWNLOAD_PAGE, target: '_blank', rel: 'noopener' }).click()}>Get it</kite-button>`,
      install: html`<kite-button tone="primary" @click=${installUpdate}>Install</kite-button>`,
      restart: html`<kite-button tone="primary" @click=${restartForUpdate}>Restart now</kite-button>`,
    }[action];
    return html`<div role="status"><kite-icon name="sparkle" size="18"></kite-icon><span>${updateText(news)}</span><kite-button tone="ghost" @click=${() => (this.hiddenFor = news.version)}>Later</kite-button>${button}</div>`;
  }
}

customElements.define('kite-update-note', UpdateNote);
