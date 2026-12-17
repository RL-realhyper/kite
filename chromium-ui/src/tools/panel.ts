import { css, nothing } from 'lit';
import { html, phrase, t } from '../lib/i18n';
import { addNativeListener, sendMessage, sendWithPromise } from '../lib/native-prefs';
import { KitePage, pageStyles } from './page';
import '../browser/scratchpad-view';
import '../components/update-note';
import './containers';
import './passwords';
import './sync';
import './vpn';
import './workspaces';

interface SiteState { site: string; blocked: number; shield: boolean; protected: boolean }

const VIEWS = [
  { id: 'shield', icon: 'shield', label: 'Shield' },
  { id: 'vpn', icon: 'vpn', label: 'VPN' },
  { id: 'scratchpad', icon: 'note', label: 'Notes' },
  { id: 'workspaces', icon: 'layers', label: 'Workspaces' },
  { id: 'containers', icon: 'chip', label: 'Containers' },
  { id: 'sync', icon: 'cloud', label: 'Sync' },
] as const;

type View = (typeof VIEWS)[number]['id'] | 'passwords';

export const viewFrom = (hash: string): View => {
  const name = hash.replace('#', '');
  return name === 'passwords' ? name : VIEWS.find((view) => view.id === name)?.id ?? 'shield';
};

class KitePanel extends KitePage {
  static properties = { view: { state: true }, page: { state: true }, problem: { state: true } };
  static styles = [pageStyles, css`
    :host { display: flex; flex-direction: column; max-width: none; height: 100vh; margin: 0; padding: 0; background: linear-gradient(180deg, var(--kite-theme-bg-sky-top), var(--kite-theme-bg-canvas) 320px); }
    header { display: flex; align-items: center; gap: 4px; flex: none; padding: 12px 12px 10px; }
    nav { display: flex; flex: 1; gap: 2px; padding: 4px; border-radius: 999px; background: var(--kite-theme-bg-surface); box-shadow: 0 0 0 1px var(--kite-theme-border-subtle); }
    .tab, .act { all: unset; display: grid; place-items: center; height: 36px; border-radius: 999px; cursor: pointer; color: var(--kite-theme-text-secondary); transition: background-color var(--kite-motion-duration-fast) var(--kite-motion-easing-standard), color var(--kite-motion-duration-fast) var(--kite-motion-easing-standard); }
    .tab { flex: 1; }
    .act { flex: none; width: 36px; }
    .tab:hover, .act:hover { background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-primary); }
    .tab[aria-selected='true'] { background: var(--kite-ui-accent-strong); color: var(--kite-theme-text-on-accent); }
    .tab:focus-visible, .act:focus-visible { outline: 2px solid var(--kite-ui-focus); outline-offset: 2px; }
    .note { flex: none; padding: 0 12px; --note-gap: 0 0 10px; }
    main { flex: 1; min-height: 0; overflow-y: auto; animation: arrive var(--kite-motion-duration-slow) var(--kite-motion-easing-standard); }
    @keyframes arrive { from { opacity: 0; transform: translateY(10px); } }
    .notes { display: flex; flex-direction: column; overflow: hidden; }
    .notes h1 { margin: 8px 24px 14px; }
    h1 { font-size: 32px; }
    kite-scratchpad { flex: 1; min-height: 0; }
    .shield { padding: 4px 16px 24px; }
    .sky { position: relative; display: grid; justify-items: center; overflow: hidden; padding: 30px 20px 26px; border-radius: 28px; color: var(--kite-color-day-pearl); text-align: center; background: linear-gradient(180deg, var(--kite-color-day-deep-sky-ink) 40%, var(--kite-color-day-deep-sky)); transition: filter var(--kite-motion-duration-slow) var(--kite-motion-easing-standard); }
    .sky.off { background: linear-gradient(180deg, var(--kite-color-twilight-dusk-indigo), var(--kite-color-twilight-violet-haze)); }
    .sky::before, .sky::after { content: ''; position: absolute; border-radius: 50%; background: rgb(255 255 255 / 0.16); filter: blur(18px); }
    .sky::before { width: 220px; height: 90px; left: -50px; bottom: -34px; }
    .sky::after { width: 260px; height: 100px; right: -80px; bottom: -52px; }
    .orb { position: relative; z-index: 1; display: grid; place-items: center; width: 108px; height: 108px; border-radius: 50%; background: rgb(255 255 255 / 0.16); box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.4), 0 18px 40px -18px rgb(7 11 28 / 0.6); font: 400 46px/1 var(--kite-font-family-display); font-variant-numeric: tabular-nums; }
    .sky strong { position: relative; z-index: 1; margin-top: 16px; font: 600 17px/1.35 var(--kite-font-family-ui); overflow-wrap: anywhere; }
    .sky span { position: relative; z-index: 1; margin-top: 4px; font-size: 14px; }
    .more { display: grid; gap: 8px; margin-top: 18px; justify-items: start; }
    @media (prefers-reduced-motion: reduce) { main { animation: none; } }
  `];
  view: View = viewFrom(location.hash);
  page: SiteState | null = null;
  problem = '';
  private stopListening?: () => void;

  connectedCallback() {
    addEventListener('hashchange', this.follow);
    addEventListener('click', this.openOutside, true);
    addEventListener('keydown', this.closeOnEscape);
    this.stopListening = addNativeListener('kite-panel-changed', (page) => (this.page = page as SiteState));
    this.load();
    return super.connectedCallback();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    removeEventListener('hashchange', this.follow);
    removeEventListener('click', this.openOutside, true);
    removeEventListener('keydown', this.closeOnEscape);
    this.stopListening?.();
  }

  private follow = () => { this.view = viewFrom(location.hash); };

  private openOutside = (event: MouseEvent) => {
    const link = event.composedPath().find((node) => node instanceof HTMLAnchorElement && node.href) as HTMLAnchorElement | undefined;
    if (!link || link.hasAttribute('download')) return;
    event.preventDefault();
    sendMessage('kitePanelOpen', link.href);
  };

  private closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented) this.close(); };

  private close = () => {
    this.renderRoot.querySelector('kite-scratchpad')?.remove();
    setTimeout(() => sendMessage('kitePanelClose'), 60);
  };

  private async load() {
    try { this.page = await sendWithPromise<SiteState>('kitePanelGet'); }
    catch { this.problem = 'This page works inside Kite.'; }
  }

  private async change(message: string, ...args: unknown[]) {
    this.problem = '';
    try {
      await sendWithPromise(message, ...args);
      this.page = await sendWithPromise<SiteState>('kitePanelGet');
      sendMessage('kitePanelReload');
    } catch { this.problem = 'Kite couldn’t save that. Try again.'; }
  }

  private steer(event: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = VIEWS[(VIEWS.findIndex((view) => view.id === this.view) + step + VIEWS.length) % VIEWS.length];
    location.hash = next.id;
    this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>(`[data-view='${next.id}']`)?.focus());
  }

  private renderShield() {
    const { page } = this;
    if (!page) return html`<p>${this.problem || 'Loading…'}</p>`;
    const on = page.shield && (page.protected || !page.site);
    return html`
      <div class="sky ${on ? '' : 'off'}" role="status">
        <div class="orb">${on && page.site ? (page.blocked > 999 ? '999+' : page.blocked) : html`<kite-icon name=${on ? 'shield-check' : 'shield'} size="44"></kite-icon>`}</div>
        <strong>${page.site || t(on ? 'Shield is on' : 'Shield is off')}</strong>
        <span>${!page.site ? t('Open a website to see what Shield stops there.') : !on ? t('Shield is off on this site.') : page.blocked === 0 ? t('Nothing to stop on this page so far.') : t(page.blocked === 1 ? '1 ad or tracker stopped while this page loaded' : 'ads and trackers stopped while this page loaded')}</span>
      </div>
      ${this.problem ? html`<p class="warn" role="alert">${this.problem}</p>` : nothing}
      ${page.site && page.shield ? html`<section class="card"><div class="row"><div class="grow"><h2>${phrase('Shield on {0}', page.site)}</h2><p>Turn it off if this site doesn’t work properly. The page reloads.</p></div>
        <kite-switch label="Shield on this site" ?checked=${page.protected} @change=${(event: CustomEvent) => this.change('kiteSetSiteShield', page.site, Boolean(event.detail))}></kite-switch></div></section>` : nothing}
      ${page.shield ? nothing : html`<section class="card"><div class="row"><div class="grow"><h2>Block ads and trackers</h2><p>Shield is off for every site.</p></div>
        <kite-switch label="Block ads and trackers" ?checked=${false} @change=${() => this.change('kiteSetShield', true)}></kite-switch></div></section>`}
      <div class="more"><kite-button tone="ghost" icon="settings" @click=${() => sendMessage('kitePanelOpen', 'chrome://kite/shield')}>All Shield settings</kite-button></div>`;
  }

  private renderView() {
    if (this.view === 'vpn') return html`<main><kite-vpn-page compact></kite-vpn-page></main>`;
    if (this.view === 'workspaces') return html`<main><kite-workspaces-page compact></kite-workspaces-page></main>`;
    if (this.view === 'passwords') return html`<main><kite-passwords-page compact></kite-passwords-page></main>`;
    if (this.view === 'containers') return html`<main><kite-containers-page compact></kite-containers-page></main>`;
    if (this.view === 'sync') return html`<main><kite-sync-page compact></kite-sync-page></main>`;
    if (this.view === 'scratchpad') return html`<main class="notes"><h1>Notes</h1><kite-scratchpad></kite-scratchpad></main>`;
    return html`<main class="shield">${this.renderShield()}</main>`;
  }

  render() {
    return html`
      <header>
        <nav role="tablist" aria-label="Kite panel" @keydown=${this.steer}>${VIEWS.map((view) => html`<button class="tab" role="tab" data-view=${view.id} title=${view.label} aria-label=${view.label} aria-selected=${String(view.id === this.view)} tabindex=${view.id === this.view || (this.view === 'passwords' && view.id === 'shield') ? 0 : -1} @click=${() => (location.hash = view.id)}><kite-icon name=${view.icon} size="18"></kite-icon></button>`)}</nav>
        <button class="act" title="Take a screenshot" aria-label="Take a screenshot" @click=${() => sendMessage('kitePanelScreenshot')}><kite-icon name="camera" size="18"></kite-icon></button>
        <button class="act" title="Close panel" aria-label="Close panel" @click=${this.close}><kite-icon name="close" size="18"></kite-icon></button>
      </header>
      <div class="note"><kite-update-note></kite-update-note></div>
      ${this.renderView()}`;
  }
}

customElements.define('kite-panel', KitePanel);
