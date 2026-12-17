import { LitElement, css } from 'lit';
import { html } from '../lib/i18n';
import '../styles/base.css';
import '../components/controls';
import '../browser/file-preview';
import { bridge } from '../lib/bridge';
import { applyAppearance, watchSystemAppearance } from '../lib/theme';

class FilesPage extends LitElement {
  static properties = { file: { state: true } };
  file?: File;
  static styles = css`:host { display: block; height: 100vh; }`;

  async connectedCallback() {
    super.connectedCallback();
    addEventListener('dragover', (event) => event.preventDefault());
    addEventListener('drop', (event) => { event.preventDefault(); const file = event.dataTransfer?.files[0]; if (file) this.show(file); });
    const apply = async () => applyAppearance(await bridge().getPrefs());
    await apply();
    watchSystemAppearance(apply);
    bridge().onPrefsChanged((prefs) => applyAppearance(prefs));
  }

  private show(file: File) { this.file = file; document.title = file.name; }

  render() { return html`<kite-file-preview .file=${this.file} @file-chosen=${(event: CustomEvent) => this.show(event.detail as File)}></kite-file-preview>`; }
}

customElements.define('kite-files-page', FilesPage);
