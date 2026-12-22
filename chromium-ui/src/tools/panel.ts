import { css } from 'lit';
import '../browser/downloads-bubble';
import '../browser/scratchpad-view';
import '../components/update-note';
import { html } from '../lib/i18n';
import { sendMessage } from '../lib/native-prefs';
import './containers';
import { KitePage, pageStyles } from './page';
import './passwords';
import './shield-popover';
import './sync';
import './vpn';
import './workspaces';

const POPOVERS = ['shield', 'vpn', 'downloads', 'workspaces', 'containers', 'passwords', 'sync'] as const;

type View = (typeof POPOVERS)[number] | 'scratchpad';

export const viewFrom = (hash: string): View => {
  const name = hash.replace('#', '').split('&')[0];
  return name === 'scratchpad' ? name : POPOVERS.find((view) => view === name) ?? 'shield';
};

export const realAddress = (action: string) => action.replace(/^kite:\/\//, 'chrome://kite/');

class KitePanel extends KitePage {
  static properties = { view: { state: true }, docked: { type: Boolean, reflect: true }, glass: { type: Boolean, reflect: true } };
  static styles = [pageStyles, css`
    :host { max-width: none; margin: 0; padding: 0; background: linear-gradient(165deg, color-mix(in srgb, var(--kite-theme-accent-lavender) 55%, var(--kite-theme-bg-surface-strong)), var(--kite-theme-bg-surface-strong) 340px); min-height: 100vh; }
    :host([glass]) { min-height: 0; background: transparent; }
    :host([docked]) { display: flex; flex-direction: column; height: 100vh; }
    main { animation: arrive var(--kite-motion-duration-base, 220ms) var(--kite-motion-easing-standard); }
    @keyframes arrive { from { opacity: 0; transform: translateY(-6px); filter: blur(12px); } }
    header { display: flex; align-items: center; gap: 4px; flex: none; padding: 14px 12px 10px 24px; }
    h1 { flex: 1; margin: 0; font-size: 30px; }
    .act { all: unset; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; cursor: pointer; color: var(--kite-theme-text-secondary); }
    .act:hover { background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-primary); }
    .act:focus-visible { outline: 2px solid var(--kite-ui-focus); outline-offset: 2px; }
    .note { flex: none; padding: 0 12px; --note-gap: 0 0 10px; }
    .notes { display: flex; flex: 1; flex-direction: column; min-height: 0; overflow: hidden; }
    kite-scratchpad { flex: 1; min-height: 0; }
    .page { padding-top: 14px; }
    @media (prefers-reduced-motion: reduce) { main { animation: none; } }
  `];
  view: View = viewFrom(location.hash);
  docked = this.view === 'scratchpad';
  glass = location.hash.endsWith('&glass');
  private size = new ResizeObserver(() => this.tellHeight());

  connectedCallback() {
    if (this.glass) document.documentElement.style.background = 'transparent';
    addEventListener('click', this.openOutside, true);
    addEventListener('keydown', this.closeOnEscape);
    this.addEventListener('menu-action', this.open);
    return super.connectedCallback();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.size.disconnect();
    removeEventListener('click', this.openOutside, true);
    removeEventListener('keydown', this.closeOnEscape);
  }

  firstUpdated() {
    const main = this.renderRoot.querySelector('main');
    if (main && !this.docked) this.size.observe(main);
  }

  private tellHeight() {
    const main = this.renderRoot.querySelector('main');
    if (main) sendMessage('kitePanelHeight', Math.ceil(main.getBoundingClientRect().height));
  }

  private visit(address: string) {
    sendMessage('kitePanelOpen', address);
    if (!this.docked) this.close();
  }

  private open = (event: Event) => this.visit(realAddress(String((event as CustomEvent).detail)));

  private openOutside = (event: MouseEvent) => {
    const link = event.composedPath().find((node) => node instanceof HTMLAnchorElement && node.href) as HTMLAnchorElement | undefined;
    if (!link || link.hasAttribute('download')) return;
    event.preventDefault();
    this.visit(link.href);
  };

  private closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented) this.close(); };

  private close = () => {
    this.renderRoot.querySelector('kite-scratchpad')?.remove();
    setTimeout(() => sendMessage('kitePanelClose', this.docked), 60);
  };

  private renderPopover() {
    if (this.view === 'vpn') return html`<kite-vpn-popover framed></kite-vpn-popover>`;
    if (this.view === 'downloads') return html`<kite-downloads-bubble framed></kite-downloads-bubble>`;
    if (this.view === 'workspaces') return html`<kite-workspaces-popover framed></kite-workspaces-popover>`;
    if (this.view === 'passwords') return html`<kite-passwords-page class="page" compact></kite-passwords-page>`;
    if (this.view === 'containers') return html`<kite-containers-page class="page" compact></kite-containers-page>`;
    if (this.view === 'sync') return html`<kite-sync-page class="page" compact></kite-sync-page>`;
    return html`<kite-shield-popover framed></kite-shield-popover>`;
  }

  render() {
    if (!this.docked) return html`<main>${this.renderPopover()}</main>`;
    return html`
      <header><h1>Scratchpad</h1>
        <button class="act" title="Take a screenshot" aria-label="Take a screenshot" @click=${() => sendMessage('kitePanelScreenshot')}><kite-icon name="camera" size="18"></kite-icon></button>
        <button class="act" title="Close" aria-label="Close" @click=${this.close}><kite-icon name="close" size="18"></kite-icon></button>
      </header>
      <div class="note"><kite-update-note></kite-update-note></div>
      <main class="notes"><kite-scratchpad></kite-scratchpad></main>`;
  }
}

customElements.define('kite-panel', KitePanel);
