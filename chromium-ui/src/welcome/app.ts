import { LitElement, css, nothing } from 'lit';
import { html, t } from '../lib/i18n';
import { keyed } from 'lit/directives/keyed.js';
import { bridge, nativeSettings, type ImportSource } from '../lib/bridge';
import type { ImportDialog } from '../settings/dialogs';
import { applyAppearance, watchSystemAppearance } from '../lib/theme';
import { focusRing } from '../components/controls';
import { engineName } from '../lib/native-prefs';
import { insideKite } from '../lib/runtime';
import type { PrefValue, Prefs } from '../lib/prefs';
import { openTab } from '../lib/embed';
import { luminance } from '../lib/color';
import { LONGEST_NAME, PROFILE_COLORS, initial } from '../lib/profile-list';
import type { PreviewPart } from './preview';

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
const STEPS = ['welcome', 'you', 'import', 'look', 'home', 'tabs', 'search', 'privacy', 'ready'] as const;
type Step = (typeof STEPS)[number];

const LIT: Partial<Record<Step, PreviewPart>> = { search: 'search', privacy: 'shield' };
const GIVEN_NAME = /^(me|your kite.*|person \d+|profile \d+)$/i;
const OWN_FILES = ['image', 'solid', 'plain'];

interface Guard { key: string; on: PrefValue; off: PrefValue; label: string; note: string }

const GUARDS: Guard[] = [
  { key: 'shield.fingerprinting', on: 'randomize', off: 'off', label: 'Make fingerprinting harder', note: 'Sites get slightly different answers about your device, so it is harder to recognise.' },
  { key: 'shield.stripTrackingParams', on: true, off: false, label: 'Clean tracking out of links', note: 'Removes the parts of an address that only follow you around.' },
  { key: 'shield.httpsMode', on: 'only', off: 'upgrade', label: 'Warn me before sites without encryption', note: 'Kite asks before it opens a page others on your network could read.' },
];

const EXIT_MS = 220;

function motionAllowed(): boolean {
  const motion = document.documentElement.dataset.motion;
  if (motion === 'off' || motion === 'reduced') return false;
  return !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class WelcomeApp extends LitElement {
  static properties = { prefs: { state: true }, step: { state: true }, engines: { state: true }, leaving: { state: true }, closing: { state: true }, note: { state: true }, asked: { state: true }, isDefault: { state: true }, canBeDefault: { state: true } };
  prefs: Prefs = {};
  step: Step = 'welcome';
  engines: Choice[] = FALLBACK_ENGINES;
  leaving = false;
  closing = false;
  note = '';
  asked = false;
  isDefault = false;
  canBeDefault = true;

  static styles = [focusRing, css`
    :host { display: grid; place-items: center; min-height: 100vh; padding: 32px 16px; box-sizing: border-box; font-family: var(--kite-font-family-ui);
      color: var(--kite-theme-text-primary); background: linear-gradient(180deg, var(--kite-theme-bg-sky-top) 0, var(--kite-theme-bg-sky-bottom) 60%, var(--kite-theme-bg-canvas) 100%); }
    .panel { width: min(1080px, 100%); display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.12fr); gap: clamp(28px, 4vw, 52px); align-items: center; padding: clamp(22px, 3.4vw, 44px); border-radius: calc(var(--kite-radius-card) * 1.25);
      background: var(--kite-glass-bg, var(--kite-theme-bg-surface)); backdrop-filter: var(--kite-glass-filter, blur(28px)); -webkit-backdrop-filter: var(--kite-glass-filter, blur(28px));
      box-shadow: 0 0 0 1px var(--kite-theme-border-luminous), 0 30px 70px -40px var(--kite-theme-shadow-color);
      animation: enter var(--kite-motion-duration-slow) var(--kite-motion-easing-emphasized) both; }
    :host-context([data-reduce-transparency='true']) .panel { backdrop-filter: none; background: var(--kite-theme-bg-surface-strong); }
    @keyframes enter { from { opacity: 0; transform: translateY(16px) scale(0.97); filter: blur(12px); } }
    @keyframes rise { from { opacity: 0; transform: translateX(22px); filter: blur(10px); } }
    @keyframes drift { 0%, 100% { transform: translateY(0) rotate(0deg); } 50% { transform: translateY(-5px) rotate(-4deg); } }
    @keyframes glow { 0%, 100% { opacity: 0.35; transform: scale(0.9); } 50% { opacity: 0.7; transform: scale(1.08); } }
    @keyframes close { to { opacity: 0; transform: translateY(-10px) scale(0.96); filter: blur(14px); } }
    .side { display: flex; flex-direction: column; justify-content: space-between; gap: 26px; min-width: 0; min-height: 532px; }
    @media (max-width: 900px) { .panel { grid-template-columns: minmax(0, 1fr); width: min(600px, 100%); } kite-welcome-preview { display: none; } .side { min-height: 0; } }
    .step { display: flex; flex-direction: column; gap: 20px; transition: opacity ${EXIT_MS}ms var(--kite-motion-easing-standard), transform ${EXIT_MS}ms var(--kite-motion-easing-standard), filter ${EXIT_MS}ms var(--kite-motion-easing-standard); }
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
    h2 { margin: 0 0 -8px; font: 600 13px/1.3 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); }
    .me { display: flex; align-items: center; gap: 18px; }
    .face { display: grid; place-items: center; flex: none; width: 72px; height: 72px; border-radius: 50%; font: 600 28px/1 var(--kite-font-family-ui); box-shadow: inset 0 0 0 2px rgb(255 255 255 / 0.35), 0 16px 32px -18px var(--kite-theme-shadow-color); transition: background-color 420ms, color 420ms; }
    .field { flex: 1; min-width: 0; padding: 13px 18px; border-radius: 16px; border: 1px solid var(--kite-theme-border-subtle); background: var(--kite-theme-bg-surface-strong); color: var(--kite-theme-text-primary); font: 500 17px/1.3 var(--kite-font-family-ui); }
    .colors { display: flex; flex-wrap: wrap; gap: 14px; }
    .sw { all: unset; width: 34px; height: 34px; border-radius: 50%; cursor: pointer; box-shadow: inset 0 0 0 2px rgb(255 255 255 / 0.45); transition: transform var(--kite-motion-duration-fast) cubic-bezier(0.34, 1.56, 0.64, 1); }
    .sw:hover { transform: scale(1.12); }
    .sw[aria-pressed='true'] { outline: 3px solid var(--kite-ui-focus); outline-offset: 3px; }
    .pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .way { all: unset; box-sizing: border-box; display: grid; gap: 10px; padding: 14px; border-radius: 18px; cursor: pointer; background: var(--kite-theme-bg-surface-strong); box-shadow: 0 0 0 1px var(--kite-theme-border-subtle);
      transition: box-shadow var(--kite-motion-duration-fast), transform var(--kite-motion-duration-fast) var(--kite-motion-easing-standard); }
    .way:hover { transform: translateY(-2px); }
    .way[aria-pressed='true'] { box-shadow: 0 0 0 2px var(--kite-theme-accent-default); }
    .way kite-icon { color: var(--kite-theme-accent-default); }
    .set { display: flex; align-items: center; gap: 16px; padding: 13px 16px; border-radius: 16px; background: var(--kite-theme-bg-surface-strong); box-shadow: 0 0 0 1px var(--kite-theme-border-subtle); }
    .set > :first-child { flex: 1; min-width: 0; }
    .sets { display: grid; gap: 10px; }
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
    .dot { flex: none; width: 8px; height: 8px; border-radius: 999px; background: var(--kite-theme-border-subtle);
      transition: width 420ms var(--kite-motion-easing-emphasized), background-color 420ms var(--kite-motion-easing-standard); }
    .dot[data-on] { width: 24px; background: var(--kite-theme-accent-default); }
    .buttons { display: flex; gap: 10px; }
  `];

  async connectedCallback() {
    super.connectedCallback();
    this.addEventListener('settings-action', (event) => this.bring((event as CustomEvent).detail));
    this.addEventListener('pref-change', (event) => { const { key, value } = (event as CustomEvent).detail; this.set(key, value); });
    this.prefs = await bridge().getPrefs();
    applyAppearance(this.prefs);
    watchSystemAppearance(() => applyAppearance(this.prefs));
    bridge().onPrefsChanged((prefs) => { this.prefs = prefs; applyAppearance(prefs); });
    const native = nativeSettings();
    native?.loadProfile().then((state) => { this.isDefault = state.isDefault; this.canBeDefault = state.canBeDefault; }).catch(() => undefined);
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

  private back() {
    const index = STEPS.indexOf(this.step);
    if (index > 0) this.go(STEPS[index - 1]);
  }

  private set(key: string, value: PrefValue) { bridge().setPref(key, value); }

  private offers(key: string): boolean { return nativeSettings()?.isAvailable(key) ?? true; }

  private get profileName(): string {
    const name = String(this.prefs['profile.name'] ?? '').trim();
    return GIVEN_NAME.test(name) ? '' : name;
  }

  private get greetingName(): string { return String(this.prefs['ntp.name'] ?? '').trim(); }

  private rename(name: string) {
    if (!name.trim()) return;
    this.set('profile.name', name.trim());
    this.set('ntp.name', name.trim());
  }

  private async makeDefault() {
    this.asked = true;
    const state = await nativeSettings()?.makeDefaultBrowser().catch(() => undefined);
    if (state?.isDefault) this.isDefault = true;
  }

  private setting(label: string, note: string, on: boolean, change: (on: boolean) => void) {
    return html`<div class="set"><div><div class="name">${label}</div><div class="note">${note}</div></div>
      <kite-switch label=${label} ?checked=${on} @change=${(e: CustomEvent) => change(e.detail)}></kite-switch></div>`;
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
          </ul>
          <p>Let’s set it up together. It takes about a minute, and you can change all of it later.</p>`;
      case 'you': {
        const color = String(this.prefs['profile.color'] || PROFILE_COLORS[0]).toUpperCase();
        const name = this.profileName;
        return html`<h1>Who’s flying?</h1>
          <p>Kite greets you with this name. It never leaves this device.</p>
          <div class="me"><span class="face" aria-hidden="true" style="background-color:${color};color:${luminance(color) > 0.32 ? '#0E1A33' : '#FFFFFF'}">${name ? initial(name) : html`<kite-icon name="profile" size="30"></kite-icon>`}</span>
            <input class="field" type="text" maxlength=${LONGEST_NAME} placeholder="Your name" aria-label="Your name" .value=${name} @change=${(e: Event) => this.rename((e.target as HTMLInputElement).value)} /></div>
          <h2>Your colour</h2>
          <div class="colors" role="group" aria-label="Your colour">${PROFILE_COLORS.map((c) => html`<button class="sw" style="background:${c}" aria-label=${c} aria-pressed=${String(c === color)} @click=${() => { this.set('profile.color', c); this.set('appearance.accent', c); }}></button>`)}</div>
          <p class="note">Sharing this computer? You can add more profiles in Settings, each with its own bookmarks, history and passwords.</p>`;
      }
      case 'look':
        return html`<h1>Choose your light</h1>
          <p>Pick a theme. Kite keeps text easy to read in every one of them.</p>
          <kite-theme-picker .prefs=${this.prefs}></kite-theme-picker>
          <h2>Accent colour</h2>
          <kite-accent-picker .prefs=${this.prefs}></kite-accent-picker>`;
      case 'home':
        return html`<h1>Your new tab page</h1>
          <p>The sky you see each time you open a tab.</p>
          <kite-sky-picker .prefs=${this.prefs} .skip=${OWN_FILES}></kite-sky-picker>`;
      case 'tabs': {
        const upright = this.prefs['tabs.layout'] === 'vertical';
        return html`<h1>Where do tabs go?</h1>
          <p>Along the top, or down the side when you keep many open.</p>
          <div class="pair">
            <button class="way" aria-pressed=${String(!upright)} @click=${() => this.set('tabs.layout', 'horizontal')}><kite-icon name="tabs-horizontal" size="26"></kite-icon><span><div class="name">Along the top</div><div class="note">The classic way.</div></span></button>
            <button class="way" aria-pressed=${String(upright)} @click=${() => this.set('tabs.layout', 'vertical')}><kite-icon name="tabs-vertical" size="26"></kite-icon><span><div class="name">Down the side</div><div class="note">Room for full titles.</div></span></button>
          </div>
          <div class="sets">
            ${this.offers('tabs.groups.autoGroup') ? this.setting(t('Group related tabs'), t('Tabs you open from the same page stay together.'), this.prefs['tabs.groups.autoGroup'] !== false, (on) => this.set('tabs.groups.autoGroup', on)) : nothing}
            ${this.offers('startup.mode') ? this.setting(t('Continue where I left off'), t('Your tabs come back the next time you open Kite.'), this.prefs['startup.mode'] === 'restore', (on) => this.set('startup.mode', on ? 'restore' : 'ntp')) : nothing}
          </div>`;
      }
      case 'privacy':
        return html`<h1>Your Shield is up</h1>
          <p>Ads, trackers and third-party cookies are already blocked. These are yours to decide.</p>
          <div class="sets">
            ${GUARDS.filter((guard) => this.offers(guard.key)).map((guard) => this.setting(t(guard.label), t(guard.note), this.prefs[guard.key] === guard.on, (on) => this.set(guard.key, on ? guard.on : guard.off)))}
            <div class="set"><div><div class="name">Have a Mullvad account?</div><div class="note">Works with Mullvad VPN. Kite is not affiliated with or endorsed by Mullvad VPN AB.</div></div>
              <kite-button icon="vpn" @click=${() => openTab(insideKite ? 'chrome://kite/vpn' : 'settings.html#vpn')}>Set up VPN</kite-button></div>
          </div>`;
      case 'ready':
        return html`<div class="mark"><kite-icon name="kite" size="48"></kite-icon></div>
          <h1>${this.greetingName ? t('You’re ready, {0}', this.greetingName) : t('You’re ready')}</h1>
          <ul>
            <li><kite-icon name="shield" size="20"></kite-icon>Click the shield in the address bar to see what Kite blocked on a page.</li>
            <li><kite-icon name="camera" size="20"></kite-icon>Right-click a page to take a screenshot or remove something you don’t want to see.</li>
            <li><kite-icon name="layers" size="20"></kite-icon>Containers, workspaces and profiles in the menu keep parts of your life apart.</li>
          </ul>
          ${this.canBeDefault ? html`<div class="set"><div><div class="name">${this.isDefault ? 'Kite is your default browser' : 'Open links with Kite'}</div><div class="note">${this.isDefault ? 'Links from other apps open here.' : this.asked ? 'Your system asks you to confirm.' : 'Make Kite your default browser. You can undo this any time.'}</div></div>
            ${this.isDefault ? html`<kite-icon name="check" size="22"></kite-icon>` : html`<kite-button @click=${() => this.makeDefault()}>Make default</kite-button>`}</div>` : nothing}`;
      case 'import':
        return html`<kite-icon name="downloads" size="40"></kite-icon>
          <h1>Bring your stuff</h1>
          <p>Nothing leaves your device, and your other browser isn’t changed.</p>
          <kite-import-card></kite-import-card>
          ${this.note ? html`<p role="status">${this.note}</p>` : nothing}`;
      case 'search': {
        const current = String(this.prefs['search.engine'] ?? 'duckduckgo');
        return html`<h1>Pick your search engine</h1>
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
    const index = STEPS.indexOf(this.step);
    const last = index === STEPS.length - 1;
    const engine = this.engines.find((e) => e.value === String(this.prefs['search.engine'] ?? 'duckduckgo')) ?? this.engines[0];
    return html`<main class="panel ${this.closing ? 'closing' : ''}">
      <kite-welcome-preview .prefs=${this.prefs} .lit=${LIT[this.step] ?? ''} .name=${this.greetingName} .engine=${t('Search with {0}', engine?.label ?? '')}></kite-welcome-preview>
      <div class="side" aria-live="polite">
        ${keyed(this.step, html`<div class="step ${this.leaving ? 'leaving' : ''}">${this.body()}</div>`)}
        <div class="actions">
          <div class="dots" role="img" aria-label=${t('Step {0} of {1}', index + 1, STEPS.length)}>${STEPS.map((s) => html`<span class="dot" ?data-on=${s === this.step}></span>`)}</div>
          <div class="buttons">
            ${index ? html`<kite-button tone="ghost" @click=${() => this.back()}>Back</kite-button>` : html`<kite-button tone="ghost" @click=${() => this.finish()}>Skip</kite-button>`}
            <kite-button tone="primary" @click=${() => this.next()}>${last ? 'Start browsing' : index ? 'Next' : 'Get started'}</kite-button>
          </div>
        </div>
      </div>
    </main>
    <kite-import-dialog></kite-import-dialog>`;
  }
}

customElements.define('kite-welcome-app', WelcomeApp);
