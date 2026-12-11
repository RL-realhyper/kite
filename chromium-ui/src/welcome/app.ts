import { LitElement, css, html, nothing } from 'lit';
import { bridge, nativeSettings } from '../lib/bridge';
import { applyAppearance, watchSystemAppearance } from '../lib/theme';
import { focusRing } from '../components/controls';
import { engineName } from '../lib/native-prefs';
import { insideKite } from '../lib/runtime';
import type { Prefs } from '../lib/prefs';

interface Choice {
  value: string;
  label: string;
  note: string;
}

const FALLBACK_ENGINES: Choice[] = [
  { value: 'duckduckgo', label: 'DuckDuckGo', note: 'Private search, no profile of you.' },
  { value: 'brave', label: 'Brave Search', note: 'Its own independent index.' },
  { value: 'startpage', label: 'Startpage', note: 'Google results, without the tracking.' },
  { value: 'mojeek', label: 'Mojeek', note: 'A small independent index with no tracking.' },
];

const NOTES = Object.fromEntries(FALLBACK_ENGINES.map((c) => [c.value, c.note]));
const STEPS = ['welcome', 'import', 'search'] as const;
type Step = (typeof STEPS)[number];

export class WelcomeApp extends LitElement {
  static properties = { prefs: { state: true }, step: { state: true }, engines: { state: true } };
  prefs: Prefs = {};
  step: Step = 'welcome';
  engines: Choice[] = FALLBACK_ENGINES;

  static styles = [focusRing, css`
    :host { display: grid; place-items: center; min-height: 100vh; padding: 32px 16px; box-sizing: border-box; font-family: var(--kite-font-family-ui);
      color: var(--kite-theme-text-primary); background: linear-gradient(180deg, var(--kite-theme-bg-sky-top) 0, var(--kite-theme-bg-sky-bottom) 60%, var(--kite-theme-bg-canvas) 100%); }
    .panel { width: min(560px, 100%); display: flex; flex-direction: column; gap: 22px; padding: 36px clamp(20px, 5vw, 44px); border-radius: var(--kite-radius-card);
      background: var(--kite-glass-bg, var(--kite-theme-bg-surface)); backdrop-filter: var(--kite-glass-filter, blur(28px)); -webkit-backdrop-filter: var(--kite-glass-filter, blur(28px));
      box-shadow: 0 0 0 1px var(--kite-theme-border-luminous), 0 30px 70px -40px var(--kite-theme-shadow-color);
      animation: enter var(--kite-motion-duration-slow) var(--kite-motion-easing-emphasized) both; }
    :host-context([data-reduce-transparency='true']) .panel { backdrop-filter: none; background: var(--kite-theme-bg-surface-strong); }
    @keyframes enter { from { opacity: 0; transform: translateY(12px) scale(0.98); filter: blur(8px); } }
    h1 { margin: 0; font: 400 clamp(34px, 6vw, 48px)/1.05 var(--kite-font-family-display); }
    p { margin: 0; font-size: 15px; line-height: 1.55; color: var(--kite-theme-text-secondary); }
    ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 10px; }
    li { display: flex; gap: 12px; align-items: flex-start; font-size: 15px; line-height: 1.45; }
    li kite-icon { flex: none; color: var(--kite-theme-accent-default); }
    .choices { display: grid; gap: 10px; }
    label.choice { display: flex; gap: 14px; align-items: center; padding: 14px 16px; border-radius: 16px; cursor: pointer;
      background: var(--kite-theme-bg-surface-strong); box-shadow: 0 0 0 1px var(--kite-theme-border-subtle);
      transition: box-shadow var(--kite-motion-duration-fast) var(--kite-motion-easing-standard), transform var(--kite-motion-duration-fast) var(--kite-motion-easing-standard); }
    label.choice:hover { transform: translateY(-1px); }
    label.choice[data-on] { box-shadow: 0 0 0 2px var(--kite-theme-accent-default); }
    label.choice input { accent-color: var(--kite-theme-accent-default); width: 18px; height: 18px; margin: 0; }
    .name { font-weight: 600; }
    .note { font-size: 13px; color: var(--kite-theme-text-secondary); }
    .actions { display: flex; gap: 10px; justify-content: space-between; align-items: center; flex-wrap: wrap; }
    .dots { display: flex; gap: 6px; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--kite-theme-border-subtle); }
    .dot[data-on] { background: var(--kite-theme-accent-default); }
    .buttons { display: flex; gap: 10px; }
  `];

  async connectedCallback() {
    super.connectedCallback();
    this.prefs = await bridge().getPrefs();
    applyAppearance(this.prefs);
    watchSystemAppearance(() => applyAppearance(this.prefs));
    bridge().onPrefsChanged((prefs) => { this.prefs = prefs; applyAppearance(prefs); });
    const native = nativeSettings();
    const engines = native?.searchEngines() ?? [];
    if (engines.length) {
      this.engines = engines.map((e) => ({ value: engineName(e), label: e.name, note: NOTES[engineName(e)] ?? '' }));
    }
  }

  private go(step: Step) {
    this.step = step;
  }

  private next() {
    const index = STEPS.indexOf(this.step);
    if (index < STEPS.length - 1) this.go(STEPS[index + 1]);
    else this.finish();
  }

  private finish() {
    if (insideKite) location.assign('chrome://newtab');
    else location.href = 'newtab.html';
  }

  private openImport() {
    if (insideKite) window.open('chrome://settings/importData', '_blank');
  }

  private pick(value: string) {
    bridge().setPref('search.engine', value);
  }

  private body() {
    switch (this.step) {
      case 'welcome':
        return html`<kite-icon name="kite" size="48"></kite-icon>
          <h1>Welcome to Kite</h1>
          <p>A calm browser that keeps what you do to yourself.</p>
          <ul>
            <li><kite-icon name="shield" size="20"></kite-icon>No telemetry, no crash reports, no usage stats. Kite sends nothing about you.</li>
            <li><kite-icon name="lock" size="20"></kite-icon>Cross-site cookies are blocked and connections use HTTPS whenever possible.</li>
            <li><kite-icon name="sparkle" size="20"></kite-icon>Your theme, your new tab page, your rules. Everything stays on this device.</li>
          </ul>`;
      case 'import':
        return html`<kite-icon name="downloads" size="40"></kite-icon>
          <h1>Bring your stuff</h1>
          <p>Copy bookmarks, history and passwords from another browser on this computer, or from a bookmarks file. Nothing leaves your device, and your other browser isn’t changed.</p>
          <div><kite-button tone="secondary" icon="downloads" @click=${() => this.openImport()} ?disabled=${!insideKite}>Choose what to import</kite-button></div>`;
      case 'search': {
        const current = String(this.prefs['search.engine'] ?? 'duckduckgo');
        return html`<kite-icon name="search" size="40"></kite-icon>
          <h1>Pick your search engine</h1>
          <p>Kite doesn’t get paid for this choice. You can change it any time in Settings.</p>
          <div class="choices" role="radiogroup" aria-label="Search engine">
            ${this.engines.map((engine) => html`<label class="choice" ?data-on=${engine.value === current}>
              <input type="radio" name="engine" .checked=${engine.value === current} @change=${() => this.pick(engine.value)} />
              <span><div class="name">${engine.label}</div>${engine.note ? html`<div class="note">${engine.note}</div>` : nothing}</span>
            </label>`)}
          </div>`;
      }
    }
  }

  render() {
    const last = this.step === STEPS[STEPS.length - 1];
    return html`<main class="panel" aria-live="polite">
      ${this.body()}
      <div class="actions">
        <div class="dots" aria-hidden="true">${STEPS.map((s) => html`<span class="dot" ?data-on=${s === this.step}></span>`)}</div>
        <div class="buttons">
          ${last ? nothing : html`<kite-button tone="ghost" @click=${() => this.finish()}>Skip</kite-button>`}
          <kite-button tone="primary" @click=${() => this.next()}>${last ? 'Start browsing' : 'Next'}</kite-button>
        </div>
      </div>
    </main>`;
  }
}

customElements.define('kite-welcome-app', WelcomeApp);
