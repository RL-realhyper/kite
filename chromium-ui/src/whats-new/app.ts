import { LitElement, css, nothing } from 'lit';
import { html, t, texts } from '../lib/i18n';
import { bridge } from '../lib/bridge';
import { applyAppearance, watchSystemAppearance } from '../lib/theme';
import { focusRing } from '../components/controls';
import { CHANNEL_NAMES, currentChannel } from '../lib/channel';
import { installedVersion } from '../lib/updates';
import type { Prefs } from '../lib/prefs';
import { changelog, type ChangeKind, type ChangelogCategory, type ChangelogDay, type ChangelogRelease } from '../../../website/src/data/changelog';

const ORDER: ChangeKind[] = texts(['Added', 'Changed', 'Fixed', 'Security']);
const HIGHLIGHTS = 6;

const longDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(document.documentElement.lang === 'en' ? undefined : document.documentElement.lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const entries = (day: ChangelogDay) => ORDER.flatMap((kind) => (day.changes[kind] ?? []).map((text) => ({ kind, text })));
const newestDay = (category: ChangelogCategory) => [...category.days].sort((a, b) => b.date.localeCompare(a.date))[0];
const countOf = (category: ChangelogCategory) => category.days.reduce((n, day) => n + entries(day).length, 0);

function highlights(release: ChangelogRelease) {
  return release.categories
    .map((category) => ({ category, text: newestDay(category)?.changes.Added?.[0] }))
    .filter((item): item is { category: ChangelogCategory; text: string } => Boolean(item.text))
    .slice(0, HIGHLIGHTS);
}

export class WhatsNewApp extends LitElement {
  static properties = { prefs: { state: true } };
  prefs: Prefs = {};

  static styles = [focusRing, css`
    :host { display: block; min-height: 100vh; padding: 40px clamp(16px, 4vw, 48px) 96px; font-family: var(--kite-font-family-ui); color: var(--kite-theme-text-primary);
      background: linear-gradient(180deg, var(--kite-theme-bg-sky-top, var(--kite-theme-bg-canvas)) 0, var(--kite-theme-bg-canvas) 420px); }
    .wrap { max-width: 920px; margin: 0 auto; display: flex; flex-direction: column; gap: 28px; }
    header { display: flex; gap: 20px; align-items: center; animation: lift var(--kite-motion-duration-slow) var(--kite-motion-easing-emphasized) both; }
    header kite-icon { flex: none; }
    h1 { margin: 0; font: 400 clamp(36px, 5vw, 52px)/1.05 var(--kite-font-family-display); }
    .sub { margin: 8px 0 0; font-size: 15px; color: var(--kite-theme-text-secondary); }
    h2 { margin: 0; font: 600 13px/1 var(--kite-font-family-ui); letter-spacing: 0.08em; text-transform: uppercase; color: var(--kite-theme-text-secondary); }
    .grid { display: grid; gap: 14px; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); }
    .card { display: flex; flex-direction: column; gap: 12px; padding: 20px; border-radius: var(--kite-radius-card); background: var(--kite-glass-bg, var(--kite-theme-bg-surface)); backdrop-filter: var(--kite-glass-filter, none); -webkit-backdrop-filter: var(--kite-glass-filter, none);
      box-shadow: 0 0 0 1px var(--kite-theme-border-luminous), 0 16px 40px -30px var(--kite-theme-shadow-color); animation: lift var(--kite-motion-duration-slow) var(--kite-motion-easing-emphasized) both; }
    .card:nth-child(2) { animation-delay: 40ms; } .card:nth-child(3) { animation-delay: 80ms; } .card:nth-child(4) { animation-delay: 120ms; } .card:nth-child(5) { animation-delay: 160ms; } .card:nth-child(6) { animation-delay: 200ms; }
    @keyframes lift { from { opacity: 0; transform: translateY(10px); filter: blur(8px); } }
    :host-context([data-reduce-transparency='true']) .card, :host-context([data-reduce-transparency='true']) details { backdrop-filter: none; background: var(--kite-theme-bg-surface-strong); }
    .badge { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px; background: var(--kite-theme-accent-lavender); color: var(--kite-ui-accent); }
    .card .area { font: 600 14px/1.3 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); }
    .card p { margin: 0; font-size: 15px; line-height: 1.5; }
    details { border-radius: var(--kite-radius-card); background: var(--kite-glass-bg, var(--kite-theme-bg-surface)); backdrop-filter: var(--kite-glass-filter, none); -webkit-backdrop-filter: var(--kite-glass-filter, none); box-shadow: 0 0 0 1px var(--kite-theme-border-subtle); }
    details + details { margin-top: 10px; }
    summary { display: flex; align-items: center; gap: 14px; padding: 16px 18px; cursor: pointer; list-style: none; border-radius: var(--kite-radius-card); }
    summary::-webkit-details-marker { display: none; }
    summary .title { flex: 1; font: 600 16px/1.3 var(--kite-font-family-ui); }
    summary .n { font: 500 13px/1 var(--kite-font-family-mono); color: var(--kite-theme-text-secondary); }
    .chev { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 999px; background: var(--kite-theme-bg-surface-sunken); }
    .chev::before { content: ''; width: 7px; height: 7px; margin-top: -3px; border-right: 2px solid currentColor; border-bottom: 2px solid currentColor; transform: rotate(45deg); transition: transform var(--kite-motion-duration-fast) var(--kite-motion-easing-standard); }
    details:not([open]) > summary .chev::before { margin: 0 0 0 -3px; transform: rotate(-45deg); }
    .body { padding: 0 18px 18px 72px; display: flex; flex-direction: column; gap: 14px; }
    .day h3 { margin: 0 0 8px; font: 600 13px/1.4 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); }
    ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
    li { display: grid; grid-template-columns: 78px minmax(0, 1fr); gap: 10px; align-items: baseline; font-size: 15px; line-height: 1.5; }
    .kind { justify-self: start; padding: 2px 8px; border-radius: 8px; font: 600 12px/1.5 var(--kite-font-family-ui); }
    .added { background: color-mix(in srgb, var(--kite-theme-accent-soft, var(--kite-theme-accent-lavender)) 70%, transparent); }
    .changed { background: var(--kite-theme-accent-lavender); }
    .fixed { background: color-mix(in srgb, var(--kite-theme-accent-halo) 60%, transparent); }
    .security { background: color-mix(in srgb, var(--kite-theme-accent-blush) 80%, transparent); }
    .older summary .title { font-weight: 500; }
    footer { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; color: var(--kite-theme-text-secondary); font-size: 14px; }
    .link { all: unset; cursor: pointer; color: var(--kite-theme-text-link); font-weight: 600; }
    @media (max-width: 560px) { .body { padding-left: 18px; } li { grid-template-columns: minmax(0, 1fr); gap: 2px; } }
    @media (prefers-reduced-motion: reduce) { .card, header { animation: none; } }
  `];

  async connectedCallback() {
    super.connectedCallback();
    this.prefs = await bridge().getPrefs();
    applyAppearance(this.prefs);
    watchSystemAppearance(() => applyAppearance(this.prefs));
    bridge().onPrefsChanged((p) => { this.prefs = p; applyAppearance(p); });
    document.title = t('What’s new');
  }

  private category(category: ChangelogCategory, open: boolean) {
    const days = [...category.days].sort((a, b) => b.date.localeCompare(a.date));
    return html`<details ?open=${open}>
      <summary><span class="badge"><kite-icon name=${category.icon} size="20"></kite-icon></span><span class="title">${category.title}</span><span class="n">${countOf(category)}</span><span class="chev" aria-hidden="true"></span></summary>
      <div class="body">${days.map((day) => html`<div class="day"><h3>${longDate(day.date)}</h3><ul>${entries(day).map((e) => html`<li><span class="kind ${e.kind.toLowerCase()}">${e.kind}</span><span>${e.text}</span></li>`)}</ul></div>`)}</div>
    </details>`;
  }

  private turnOff() {
    bridge().setPref('system.whatsNew', false);
  }

  render() {
    const [latest, ...older] = changelog;
    if (!latest) return html`<div class="wrap"><h1>What’s new</h1><p class="sub">No release notes yet.</p></div>`;
    const channel = currentChannel();
    const top = highlights(latest);
    return html`<div class="wrap">
      <header>
        <kite-icon name="kite" size="64"></kite-icon>
        <div><h1>${t('What’s new in {0}', CHANNEL_NAMES[channel])}</h1><p class="sub">${t(latest.status === 'In development' ? 'You’re on version {0}. These are the changes in {1}, which is still in development.' : 'You’re on version {0}. These are the changes in {1}.', installedVersion(channel), latest.version)}</p></div>
      </header>
      ${top.length ? html`<section class="stack" aria-labelledby="hl"><h2 id="hl">Highlights</h2><div class="grid" style="margin-top:12px">${top.map(({ category, text }) => html`<article class="card"><span class="badge"><kite-icon name=${category.icon} size="20"></kite-icon></span><div class="area">${category.title}</div><p>${text}</p></article>`)}</div></section>` : nothing}
      <section aria-labelledby="all"><h2 id="all" style="margin-bottom:12px">${t('Every change in {0}', latest.version)}</h2>${latest.categories.map((c) => this.category(c, false))}</section>
      ${older.length ? html`<section class="older" aria-labelledby="old"><h2 id="old" style="margin-bottom:12px">Earlier versions</h2>${older.map((r) => html`<details><summary><span class="title">${r.version}</span><span class="n">${longDate(r.date)}</span><span class="chev" aria-hidden="true"></span></summary><div class="body" style="padding-left:18px">${r.categories.map((c) => this.category(c, false))}</div></details>`)}</section>` : nothing}
      <footer>
        ${this.prefs['system.whatsNew'] === false
          ? html`<span>This page won’t open by itself after updates. You can turn that back on in Settings → System.</span>`
          : html`<span>This page opens once after each update.</span><button class="link" @click=${() => this.turnOff()}>Don’t show it after updates</button>`}
      </footer>
    </div>`;
  }
}

customElements.define('kite-whats-new-app', WhatsNewApp);
