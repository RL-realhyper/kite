import { LitElement, css } from 'lit';
import '../styles/base.css';
import '../components/controls';
import { bridge } from '../lib/bridge';
import { inPageWindow, showBackArrow } from '../lib/page-window';
import { applyAppearance, watchSystemAppearance } from '../lib/theme';

export const pageStyles = css`
  :host { display: block; box-sizing: border-box; max-width: 760px; margin: 0 auto; padding: 48px 24px 64px; color: var(--kite-theme-text-primary); font-family: var(--kite-font-family-ui); }
  h1 { margin: 0 0 10px; font: 400 44px/1.1 var(--kite-font-family-display); }
  h2 { margin: 0 0 4px; font: 600 17px/1.3 var(--kite-font-family-ui); }
  p { margin: 0; color: var(--kite-theme-text-secondary); font-size: 14.5px; line-height: 1.55; }
  .card { margin-top: 22px; padding: 20px 22px; border-radius: 22px; background: var(--kite-theme-bg-surface); box-shadow: 0 0 0 1px var(--kite-theme-border-subtle), 0 18px 44px -34px var(--kite-theme-shadow-color); }
  .row { display: flex; align-items: center; gap: 14px; }
  .grow { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .list { display: flex; flex-direction: column; margin-top: 14px; }
  .list .row { padding: 10px 0; border-top: 1px solid var(--kite-theme-border-subtle); font-size: 14.5px; }
  form { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 16px; }
  input { flex: 1; min-width: 180px; box-sizing: border-box; height: 42px; padding: 0 16px; border: none; border-radius: 14px; background: var(--kite-theme-bg-surface-sunken); color: inherit; font: 500 14.5px/1.2 var(--kite-font-family-ui); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); }
  input:focus-visible { outline: 2px solid var(--kite-ui-focus); outline-offset: 2px; }
  :host([compact]) { max-width: none; padding: 4px 16px 24px; }
  :host([compact]) h1 { font-size: 32px; }
  :host([compact]) .card { margin-top: 14px; padding: 16px 18px; }
  :host([embedded]) { max-width: none; padding: 0; }
  :host([embedded]) h1 { display: none; }
  .warn { margin-top: 14px; color: var(--kite-theme-text-primary); }
  :host([windowed]) { padding: 12px 18px 48px; }
  :host([windowed]) h1 { display: flex; align-items: center; min-height: 48px; margin-bottom: 12px; padding-left: 54px; font-size: 34px; }
`;

export class KitePage extends LitElement {
  async connectedCallback() {
    super.connectedCallback();
    if (inPageWindow && !this.hasAttribute('embedded')) {
      this.toggleAttribute('windowed', true);
      showBackArrow();
    }
    const apply = async () => applyAppearance(await bridge().getPrefs());
    await apply();
    watchSystemAppearance(apply);
    bridge().onPrefsChanged((prefs) => applyAppearance(prefs));
  }
}
