import { LitElement, css, nothing } from 'lit';
import { html } from '../lib/i18n';
import { keyed } from 'lit/directives/keyed.js';
import { bridge, nativeSettings, type ImportSource } from '../lib/bridge';
import type { ImportDialog } from '../settings/dialogs';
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

const EXIT_MS = 220;

function motionAllowed(): boolean {
  const motion = document.documentElement.dataset.motion;
  if (motion === 'off' || motion === 'reduced') return false;
  return !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class WelcomeApp extends LitElement {
  static properties = { prefs: { state: true }, step: { state: true }, engines: { state: true }, leaving: { state: true }, closing: { state: true }, note: { state: true } };
  prefs: Prefs = {};
  step: Step = 'welcome';
  engines: Choice[] = FALLBACK_ENGINES;
  leaving = false;
  closing = false;
  note = '';

  static styles = [focusRing, css`
    :host { display: grid; place-items: center; min-height: 100vh; padding: 32px 16px; box-sizing: border-box; font-family: var(--kite-font-family-ui);
      color: var(--kite-theme-text-primary); background: linear-gradient(180deg, var(--kite-theme-bg-sky-top) 0, var(--kite-theme-bg-sky-bottom) 60%, var(--kite-theme-bg-canvas) 100%); }
    .panel { width: min(560px, 100%); display: flex; flex-direction: column; gap: 22px; padding: 36px clamp(20px, 5vw, 44px); border-radius: var(--kite-radius-card);
      background: var(--kite-glass-bg, var(--kite-theme-bg-surface)); backdrop-filter: var(--kite-glass-filter, blur(28px)); -webkit-backdrop-filter: var(--kite-glass-filter, blur(28px));
      box-shadow: 0 0 0 1px var(--kite-theme-border-luminous), 0 30px 70px -40px var(--kite-theme-shadow-color);
      animation: enter var(--kite-motion-duration-slow) var(--kite-motion-easing-emphasized) both; }
    :host-context([data-reduce-transparency='true']) .panel { backdrop-filter: none; background: var(--kite-theme-bg-surface-strong); }
    @keyframes enter { from { opacity: 0; transform: translateY(16px) scale(0.97); filter: blur(12px); } }
    @keyframes rise { from { opacity: 0; transform: translateX(22px); filter: blur(10px); } }
    @keyframes drift { 0%, 100% { transform: translateY(0) rotate(0deg); } 50% { transform: translateY(-5px) rotate(-4deg); } }
    @keyframes glow { 0%, 100% { opacity: 0.35; transform: scale(0.9); } 50% { opacity: 0.7; transform: scale(1.08); } }
    @keyframes close { to { opacity: 0; transform: translateY(-10px) scale(0.96); filter: blur(14px); } }
    .step { display: flex; flex-direction: column; gap: 22px; transition: opacity ${EXIT_MS}ms var(--kite-motion-easing-standard), transform ${EXIT_MS}ms var(--kite-motion-easing-standard), filter ${EXIT_MS}ms var(--kite-motion-easing-standard); }
    .step.leaving { opacity: 0; transform: translateX(-22px); filter: blur(10px); }
    .step > *, li, label.choice { animation: rise 560ms var(--kite-motion-easing-emphasized) both; }
    .step > :nth-child(2) { animation-delay: 70ms; } .step > :nth-child(3) { animation-delay: 140ms; } .step > :nth-child(4) { animation-delay: 210ms; }
    li:nth-child(1), label.choice:nth-child(1) { animation-delay: 260ms; } li:nth-child(2), label.choice:nth-child(2) { animation-delay: 330ms; }
    li:nth-child(3), label.choice:nth-child(3) { animation-delay: 400ms; } label.choice:nth-child(4) { animation-delay: 470ms; } label.choice:nth-child(5) { animation-delay: 540ms; }
    .mark { position: relative; width: max-content; }
    .mark kite-icon { display: block; animation: drift 6s ease-in-out infinite; }
    .mark::before { content: ''; position: absolute; inset: -14px; border-radius: 50%; background: radial-gradient(closest-side, var(--kite-theme-accent-soft), transparent); animation: glow 6s ease-in-out infinite; z-index: -1; }
    .panel.closing { animation: close ${EXIT_MS + 120}ms var(--kite-motion-easing-standard) forwards; }
    :host-context([data-motion='off']) *, :host-context([data-motion='off']) *::before,
    :host-context([data-motion='reduced']) *, :host-context([data-motion='reduced']) *::before { animation: none !important; transition: none !important; }
    @media (prefers-reduced-motion: reduce) { *, *::before { animation: none !important; transition: none !important; } }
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
    label.choice.also { background: none; }
    .name { font-weight: 600; }
    .note { font-size: 13px; color: var(--kite-theme-text-secondary); }
    .actions { display: flex; gap: 10px; justify-content: space-between; align-items: center; flex-wrap: wrap; }
    .dots { display: flex; gap: 6px; }
    .dot { width: 8px; height: 8px; border-radius: 999px; background: var(--kite-theme-border-subtle);
      transition: width 420ms var(--kite-motion-easing-emphasized), background-color 420ms var(--kite-motion-easing-standard); }
    .dot[data-on] { width: 24px; background: var(--kite-theme-accent-default); }
    .buttons { display: flex; gap: 10px; }
  `];

  async connectedCallback() {
    super.connectedCallback();
    this.addEventListener('settings-action', (event) => this.bring((event as CustomEvent).detail));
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

  private async go(step: Step) {
    if (this.leaving || step === this.step) return;
    if (motionAllowed()) {
      this.leaving = true;
      await pause(EXIT_MS);
    }
    this.step = step;
    this.leaving = false;
  }

  private next() {
    const index = STEPS.indexOf(this.step);
    if (index < STEPS.length - 1) this.go(STEPS[index + 1]);
    else this.finish();
  }

  private async finish() {
    if (this.closing) return;
    if (motionAllowed()) {
      this.closing = true;
      await pause(EXIT_MS + 120);
    }
    if (insideKite) location.assign('chrome://newtab');
    else location.href = 'newtab.html';
  }

  private async bring({ name, detail }: { name: string; detail: unknown }) {
    this.note = '';
    try {
      const source = name === 'import-pick' ? await bridge().pickImportPath(detail as 'file' | 'folder') : detail as ImportSource;
      if (source) (this.renderRoot.querySelector('kite-import-dialog') as ImportDialog).openFor(source);
    } catch { this.note = 'Kite found no bookmarks there'; }
  }

  private pick(value: string) {
    bridge().setPref('search.engine', value);
  }

  private body() {
    switch (this.step) {
      case 'welcome':
        return html`<div class="mark"><kite-icon name="kite" size="48"></kite-icon></div>
          <h1>Welcome to Kite</h1>
          <p>A calm browser that keeps what you do to yourself.</p>
          <ul>
            <li><kite-icon name="shield" size="20"></kite-icon>No telemetry, no crash reports, no usage stats. Kite sends nothing about you.</li>
            <li><kite-icon name="lock" size="20"></kite-icon>Ads, trackers and cross-site cookies are blocked, and tracking is cleaned out of links.</li>
            <li><kite-icon name="sparkle" size="20"></kite-icon>Your theme, your new tab page, your rules. Everything stays on this device.</li>
          </ul>`;
      case 'import':
        return html`<kite-icon name="downloads" size="40"></kite-icon>
          <h1>Bring your stuff</h1>
          <p>Nothing leaves your device, and your other browser isn’t changed.</p>
          <kite-import-card></kite-import-card>
          ${this.note ? html`<p role="status">${this.note}</p>` : nothing}`;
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
          </div>
          <label class="choice also">
            <input type="checkbox" .checked=${this.prefs['search.suggestions'] !== false} @change=${(e: Event) => bridge().setPref('search.suggestions', (e.target as HTMLInputElement).checked)} />
            <span><div class="name">Suggest searches as I type</div><div class="note">Your search engine sees what you type while you type it, without cookies. Never in private windows.</div></span>
          </label>`;
      }
    }
  }

  render() {
    const last = this.step === STEPS[STEPS.length - 1];
    return html`<main class="panel ${this.closing ? 'closing' : ''}" aria-live="polite">
      ${keyed(this.step, html`<div class="step ${this.leaving ? 'leaving' : ''}">${this.body()}</div>`)}
      <div class="actions">
        <div class="dots" aria-hidden="true">${STEPS.map((s) => html`<span class="dot" ?data-on=${s === this.step}></span>`)}</div>
        <div class="buttons">
          ${last || this.step === 'welcome' ? nothing : html`<kite-button tone="ghost" @click=${() => this.finish()}>Skip</kite-button>`}
          <kite-button tone="primary" @click=${() => this.next()}>${last ? 'Start browsing' : 'Next'}</kite-button>
        </div>
      </div>
    </main>
    <kite-import-dialog></kite-import-dialog>`;
  }
}

customElements.define('kite-welcome-app', WelcomeApp);
