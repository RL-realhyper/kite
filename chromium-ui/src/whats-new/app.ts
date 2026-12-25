import { LitElement, css, nothing } from 'lit';
import { html, t, texts } from '../lib/i18n';
import { bridge } from '../lib/bridge';
import { applyAppearance, isDarkTheme, watchSystemAppearance } from '../lib/theme';
import { focusRing } from '../components/controls';
import { kiteDrawing } from '../components/kite-drawing';
import { CHANNEL_NAMES, currentChannel } from '../lib/channel';
import { openInBrowser, openTab } from '../lib/embed';
import { insideKite } from '../lib/runtime';
import type { Prefs } from '../lib/prefs';
import { showBackArrow } from '../lib/page-window';
import { changelog, type ChangeKind } from '../../../website/src/data/changelog';
import { cssGradient, paletteFor } from '../../../motion/sky';
import { KINDS, changeDays, countKinds, pick, type ChangeDay } from './changes';
import { STORIES, storyStyles, type Story } from './stories';

const FULL_LIST = 'https://getkite.pages.dev/changelog/';
const DAYS_AT_FIRST = 2;
const DAYS_PER_PRESS = 4;
const KIND_NAMES: Record<ChangeKind, string> = { Added: 'New', Changed: 'Better', Fixed: 'Fixed', Security: 'Safer' };
const KIND_LABELS = texts(KINDS.map((kind) => [kind, KIND_NAMES[kind]] as [ChangeKind, string]));

const SHADE = 'linear-gradient(78deg, rgb(7 11 28 / 0.72), rgb(7 11 28 / 0.38) 46%, transparent 78%)';

const onAndroid = navigator.userAgent.includes('Android');

function longDate(iso: string) {
  const { lang } = document.documentElement;
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString(lang === 'en' ? undefined : lang, { day: 'numeric', month: 'long', timeZone: 'UTC' });
}

function openSettings(place: string) {
  if (insideKite) openTab(`chrome://kite/settings#${place}`);
  else if (!openInBrowser(`kite://settings#${place}`)) location.href = `settings.html#${place}`;
}

export class WhatsNewApp extends LitElement {
  static properties = { prefs: { state: true }, version: { state: true }, kind: { state: true }, area: { state: true }, words: { state: true }, shown: { state: true }, theme: { state: true } };
  prefs: Prefs = {};
  version = 0;
  kind: ChangeKind | '' = '';
  area = '';
  words = '';
  shown = DAYS_AT_FIRST;
  theme = '';

  static styles = [focusRing, css`
    :host { display: block; min-height: 100vh; padding: 20px clamp(14px, 3vw, 40px) 96px; font-family: var(--kite-font-family-ui); color: var(--kite-theme-text-primary); }
    .wrap { display: grid; gap: 56px; max-width: 1080px; margin: 0 auto; }
    @keyframes lift { from { opacity: 0; transform: translateY(18px); filter: blur(10px); } }
    @keyframes drift { 0%, 100% { transform: translate(0, 0) rotate(9deg); } 50% { transform: translate(-14px, -18px) rotate(3deg); } }
    @keyframes sway { 0%, 100% { transform: rotate(-7deg); } 50% { transform: rotate(8deg); } }
    @keyframes twinkle { 50% { opacity: 0.45; } }

    .hero { position: relative; display: grid; align-content: end; min-height: 372px; padding: clamp(26px, 4vw, 48px); overflow: hidden; border-radius: 34px; color: #0E1A33; box-shadow: 0 0 0 1px var(--kite-theme-border-luminous), 0 40px 80px -56px var(--kite-theme-shadow-color); animation: lift 620ms var(--kite-motion-easing-emphasized) both; }
    .hero.dark { color: #F5F7FF; }
    .hero.dark::before { content: ''; position: absolute; inset: 0; animation: twinkle 7s ease-in-out infinite; background: radial-gradient(1.5px 1.5px at 12% 22%, #fff, transparent), radial-gradient(1px 1px at 27% 12%, #cfd9ff, transparent), radial-gradient(1px 1px at 41% 30%, #fff, transparent), radial-gradient(2px 2px at 58% 16%, #fff, transparent), radial-gradient(1px 1px at 70% 40%, #cfd9ff, transparent), radial-gradient(1.5px 1.5px at 92% 18%, #fff, transparent), radial-gradient(1px 1px at 84% 62%, #fff, transparent); }
    .words-side { position: relative; display: grid; gap: 14px; justify-items: start; max-width: 620px; }
    .pill { padding: 6px 14px; border-radius: 999px; background: rgb(255 255 255 / 0.42); font: 600 13px/1.4 var(--kite-font-family-ui); }
    .dark .pill { background: rgb(255 255 255 / 0.14); }
    h1 { margin: 0; font: 400 clamp(44px, 7vw, 76px)/0.98 var(--kite-font-family-display); letter-spacing: -0.01em; }
    .lead { margin: 0; font-size: 17px; line-height: 1.5; }
    .totals { display: flex; flex-wrap: wrap; gap: 6px 22px; margin-top: 4px; font: 500 14px/1.4 var(--kite-font-family-ui); }
    .totals b { font: 400 25px/1 var(--kite-font-family-display); margin-right: 6px; }
    .fly { position: absolute; right: clamp(20px, 9vw, 120px); top: 34px; width: clamp(96px, 15vw, 164px); animation: drift 8s ease-in-out infinite; }
    .fly svg { display: block; width: 100%; filter: drop-shadow(0 22px 26px rgb(14 26 51 / 0.28)); }
    .fly .tail { transform-origin: 50% 0; transform-box: fill-box; animation: sway 3.4s ease-in-out infinite; }

    h2 { margin: 0 0 20px; font: 400 clamp(30px, 4vw, 40px)/1.1 var(--kite-font-family-display); }
    .stories { display: grid; gap: 16px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .story { animation: lift 620ms var(--kite-motion-easing-emphasized) both; animation-delay: calc(90ms + var(--i) * 60ms); }
    @media (max-width: 960px) { .stories { grid-template-columns: repeat(2, minmax(0, 1fr)); } .story:last-child:nth-child(odd) { grid-column: 1 / -1; } }
    @media (max-width: 759px) { .stories { grid-template-columns: minmax(0, 1fr); } .fly { top: 20px; right: 16px; width: 82px; } }

    .tools { display: grid; gap: 14px; margin-bottom: 12px; }
    .line { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
    .find { position: relative; flex: 1 1 240px; }
    .find kite-icon { position: absolute; left: 16px; top: 50%; margin-top: -9px; color: var(--kite-theme-text-secondary); pointer-events: none; }
    .find input { box-sizing: border-box; width: 100%; padding: 12px 18px 12px 44px; border: 0; border-radius: 999px; background: var(--kite-theme-bg-surface-strong); box-shadow: 0 0 0 1px var(--kite-theme-border-subtle); color: inherit; font: 500 15px/1.4 var(--kite-font-family-ui); }
    .kinds { display: flex; padding: 4px; border-radius: 999px; background: var(--kite-theme-bg-surface-sunken); }
    .kinds button, .areas button { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; gap: 7px; cursor: pointer; border-radius: 999px; font: 600 13px/1.4 var(--kite-font-family-ui); transition: background var(--kite-motion-duration-fast), box-shadow var(--kite-motion-duration-fast); }
    .kinds button { padding: 8px 15px; color: var(--kite-theme-text-secondary); }
    .kinds button[aria-pressed='true'] { background: var(--kite-theme-bg-surface-strong); color: var(--kite-theme-text-primary); box-shadow: 0 4px 12px -6px var(--kite-theme-shadow-color), 0 0 0 1px var(--kite-theme-border-subtle); }
    .areas { display: flex; flex-wrap: wrap; gap: 8px; }
    .areas button { padding: 7px 14px 7px 11px; box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); }
    .areas button:hover { background: var(--kite-theme-bg-surface); }
    .areas button kite-icon { color: var(--kite-theme-text-link); }
    .areas button[aria-pressed='true'] { background: color-mix(in srgb, var(--kite-ui-accent) 18%, transparent); box-shadow: inset 0 0 0 1.5px var(--kite-ui-accent); }

    .day { display: grid; grid-template-columns: 148px minmax(0, 1fr); gap: 24px; padding-top: 28px; }
    .day h3 { position: sticky; top: 20px; align-self: start; margin: 0; padding-top: 15px; font: 400 24px/1.15 var(--kite-font-family-display); }
    .day h3 small { display: block; margin-top: 4px; font: 500 13px/1.4 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); }
    ul { list-style: none; margin: 0; padding: 6px 20px; border-radius: 24px; background: var(--kite-theme-bg-surface-strong); box-shadow: 0 0 0 1px var(--kite-theme-border-subtle); }
    li { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto; gap: 14px; align-items: start; padding: 14px 0; font-size: 15px; line-height: 1.55; }
    li + li { border-top: 1px solid var(--kite-theme-border-subtle); }
    li kite-icon { margin-top: 2px; color: var(--kite-theme-text-link); }
    .kind { padding: 2px 10px; border-radius: 999px; font: 600 12px/1.6 var(--kite-font-family-ui); }
    .Added { background: color-mix(in srgb, var(--kite-ui-accent) 20%, transparent); }
    .Changed { background: var(--kite-theme-accent-lavender); }
    .Fixed { background: color-mix(in srgb, var(--kite-theme-accent-halo) 46%, transparent); }
    .Security { background: color-mix(in srgb, #2DA37A 28%, transparent); }
    .more { display: flex; justify-content: center; margin-top: 24px; }
    .none { padding: 44px 20px; text-align: center; color: var(--kite-theme-text-secondary); }
    @media (max-width: 759px) { .day { grid-template-columns: minmax(0, 1fr); gap: 10px; } .day h3 { position: static; } li { grid-template-columns: minmax(0, 1fr) auto; } li kite-icon { display: none; } .kinds { overflow-x: auto; } }

    footer { display: flex; flex-wrap: wrap; gap: 10px 22px; align-items: center; justify-content: space-between; padding: 20px 24px; border-radius: 24px; background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-secondary); font-size: 14px; }
    .link { all: unset; cursor: pointer; color: var(--kite-theme-text-link); font-weight: 600; }
    :host-context([data-motion='off']) *, :host-context([data-motion='reduced']) *, :host-context([data-motion='off']) .hero::before, :host-context([data-motion='reduced']) .hero::before { animation: none !important; transition: none !important; }
    @media (prefers-reduced-motion: reduce) { *, .hero::before { animation: none !important; transition: none !important; } }
  `, storyStyles];

  async connectedCallback() {
    super.connectedCallback();
    this.dress(await bridge().getPrefs());
    watchSystemAppearance(() => this.dress(this.prefs));
    bridge().onPrefsChanged((prefs) => this.dress(prefs));
    document.title = t('What’s new');
    showBackArrow('above');
  }

  private dress(prefs: Prefs) {
    this.prefs = prefs;
    applyAppearance(prefs);
    this.theme = document.documentElement.dataset.theme ?? '';
  }

  private narrow(change: Partial<Pick<WhatsNewApp, 'kind' | 'area' | 'words'>>) {
    Object.assign(this, change);
    this.shown = DAYS_AT_FIRST;
  }

  private hero(days: ChangeDay[]) {
    const release = changelog[this.version];
    const channel = currentChannel();
    const dark = isDarkTheme(this.theme) || this.theme === 'high-contrast';
    const sky = cssGradient(paletteFor(dark ? 'twilight' : 'golden', new Date(), this.theme === 'oled'));
    const counts = countKinds(days);
    return html`<header class="hero ${dark ? 'dark' : ''}" style="background:${dark ? `${SHADE}, ${sky}` : sky}">
      <div class="fly" aria-hidden="true">${kiteDrawing()}</div>
      <div class="words-side">
        <span class="pill">${t(release.status === 'In development' ? 'Version {0}, still being worked on' : 'Version {0}', release.version)}</span>
        <h1>${t('What’s new in {0}', CHANNEL_NAMES[channel])}</h1>
        <div class="totals">${KIND_LABELS.filter(([kind]) => counts[kind]).map(([kind, name]) => html`<span><b>${counts[kind]}</b>${name}</span>`)}</div>
      </div>
    </header>`;
  }

  private story(story: Story, index: number) {
    return html`<article class="story ${story.wide ? 'wide' : ''}" style="--i:${index}">
      <div class="art" aria-hidden="true">${story.art()}</div>
      <div class="say"><h3>${t(story.title)}</h3><p>${t(story.text)}</p>
        ${story.place ? html`<button class="go" @click=${() => openSettings(story.place!)}>${t(story.action!)}<kite-icon name="chevron-right" size="16"></kite-icon></button>` : nothing}</div>
    </article>`;
  }

  private filters(days: ChangeDay[]) {
    const areas = new Map(days.flatMap((day) => day.changes).map((change) => [change.area, change]));
    return html`<div class="tools">
      <div class="line">
        <div class="find"><kite-icon name="search" size="18"></kite-icon><input type="search" placeholder="Search the changes" aria-label="Search the changes" .value=${this.words} @input=${(e: Event) => this.narrow({ words: (e.target as HTMLInputElement).value })} /></div>
        <div class="kinds" role="group" aria-label="Kind of change">
          <button aria-pressed=${String(!this.kind)} @click=${() => this.narrow({ kind: '' })}>All</button>
          ${KIND_LABELS.map(([kind, name]) => html`<button aria-pressed=${String(this.kind === kind)} @click=${() => this.narrow({ kind })}>${name}</button>`)}
        </div>
      </div>
      <div class="areas" role="group" aria-label="Part of Kite">${[...areas].map(([area, { areaTitle, icon }]) => html`<button aria-pressed=${String(this.area === area)} @click=${() => this.narrow({ area: this.area === area ? '' : area })}><kite-icon name=${icon} size="16"></kite-icon>${areaTitle}</button>`)}</div>
    </div>`;
  }

  private day({ date, changes }: ChangeDay) {
    const names = new Map(KIND_LABELS);
    return html`<section class="day"><h3>${longDate(date)}<small>${changes.length === 1 ? t('1 change') : t('{0} changes', changes.length)}</small></h3>
      <ul>${changes.map((change) => html`<li><kite-icon name=${change.icon} size="20"></kite-icon><span>${change.text}</span><span class="kind ${change.kind}">${names.get(change.kind)}</span></li>`)}</ul></section>`;
  }

  private turnOff() { bridge().setPref('system.whatsNew', false); }

  render() {
    const release = changelog[this.version];
    if (!release) return html`<div class="wrap"><h1>What’s new</h1><p>No release notes yet.</p></div>`;
    const days = changeDays(release, onAndroid);
    const found = pick(days, this);
    return html`<main class="wrap">
      ${this.hero(days)}
      ${onAndroid || this.version ? nothing : html`<section aria-labelledby="best"><h2 id="best">Worth a try</h2><div class="stories">${STORIES.map((story, i) => this.story(story, i))}</div></section>`}
      <section aria-labelledby="all"><h2 id="all">Every change</h2>
        ${changelog.length > 1 ? html`<div class="areas" role="group" aria-label="Version" style="margin-bottom:14px">${changelog.map(({ version }, i) => html`<button aria-pressed=${String(i === this.version)} @click=${() => { this.version = i; this.narrow({ area: '' }); }}>${version}</button>`)}</div>` : nothing}
        ${this.filters(days)}
        <div aria-live="polite">${found.length ? found.slice(0, this.shown).map((day) => this.day(day)) : html`<p class="none">Nothing matches that.</p>`}</div>
        ${found.length > this.shown ? html`<div class="more"><kite-button @click=${() => (this.shown += DAYS_PER_PRESS)}>Show earlier changes</kite-button></div>` : nothing}
      </section>
      <footer>
        ${this.prefs['system.whatsNew'] === false
          ? html`<span>This page won’t open by itself after updates. You can turn that back on in Settings → System.</span>`
          : html`<span>This page opens once after each update.</span><button class="link" @click=${() => this.turnOff()}>Don’t show it after updates</button>`}
        <button class="link" @click=${() => openTab(FULL_LIST)}>Full list on Kite’s website</button>
      </footer>
    </main>`;
  }
}

customElements.define('kite-whats-new-app', WhatsNewApp);
