import { LitElement, css } from 'lit';
import { html } from '../lib/i18n';
import '../styles/base.css';
import '../components/controls';
import '../browser/scratchpad-view';
import { bridge } from '../lib/bridge';
import { applyAppearance, watchSystemAppearance } from '../lib/theme';

class ScratchpadPage extends LitElement {
  static styles = css`
    :host { display: flex; flex-direction: column; box-sizing: border-box; height: 100vh; max-width: 880px; margin: 0 auto; padding: 32px 8px 16px; color: var(--kite-theme-text-primary); font-family: var(--kite-font-family-ui); }
    h1 { margin: 0 24px 18px; font: 400 44px/1.1 var(--kite-font-family-display); }
    kite-scratchpad { flex: 1; min-height: 0; }
  `;

  async connectedCallback() {
    super.connectedCallback();
    const apply = async () => applyAppearance(await bridge().getPrefs());
    await apply();
    watchSystemAppearance(apply);
    bridge().onPrefsChanged((prefs) => applyAppearance(prefs));
  }

  render() { return html`<h1>Scratchpad</h1><kite-scratchpad></kite-scratchpad>`; }
}

customElements.define('kite-scratchpad-page', ScratchpadPage);
