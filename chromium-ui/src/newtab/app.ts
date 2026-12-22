import { LitElement, css, nothing } from 'lit';
import { html, t } from '../lib/i18n';
import { CHANNEL_KITES, currentChannel } from '../lib/channel';
import { bridge, type Shortcut } from '../lib/bridge';
import type { PrefValue, Prefs } from '../lib/prefs';
import { applyAppearance } from '../lib/theme';
import { focusRing } from '../components/controls';
import '../components/update-note';
import { demo } from '../lib/runtime';
import { loadPhoto, photoOfTheDay, photoPage, type Photo } from '../lib/photos';
import { cssGradient, isDark, paletteFor, startSky, type SkyHandle } from '../../../motion/sky';

const ENGINES = [
  { value: 'duckduckgo', label: 'DuckDuckGo' }, { value: 'brave', label: 'Brave Search' }, { value: 'startpage', label: 'Startpage' },
  { value: 'mojeek', label: 'Mojeek' }, { value: 'google', label: 'Google' },
];
const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
const IMAGE_KEY = 'kite.ntp.image';

function greeting(hour: number) {
  if (hour < 5) return t('Good night');
  if (hour < 12) return t('Good morning');
  if (hour < 18) return t('Good afternoon');
  return t('Good evening');
}

export class NewTabApp extends LitElement {
  static properties = {
    prefs: { state: true }, shortcuts: { state: true }, blocked: { state: true }, now: { state: true }, customizing: { state: true },
    adding: { state: true }, engineMenu: { state: true }, toast: { state: true }, live: { state: true }, flock: { state: true }, photo: { state: true },
  };
  prefs: Prefs = {};
  shortcuts: Shortcut[] = [];
  blocked: number | null = null;
  now = new Date();
  customizing = false;
  adding = false;
  engineMenu = false;
  toast = '';
  live = false;
  flock = 0;
  photo: { info: Photo; address: string } | null = null;
  private unreachable: Photo | null = null;
  private sky: SkyHandle | null = null;
  private skyName = '';
  private timers: number[] = [];
  private konami: string[] = [];
  private kiteRaf = 0;
  private kiteRunning = false;

  static styles = [focusRing, css`
    :host { position: fixed; inset: 0; overflow: hidden; display: block; color: var(--kite-theme-text-primary); font-family: var(--kite-font-family-ui); }
    .backdrop, canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
    .backdrop { background-size: cover; background-position: center; transition: background 1.2s; }
    .photo { position: absolute; inset: 0; background-size: cover; background-position: center; animation: arrive 1.1s var(--kite-motion-easing-standard); }
    .shade { position: absolute; inset: 0; background: linear-gradient(rgb(7 11 28 / 0.42), rgb(7 11 28 / 0.3) 45%, rgb(7 11 28 / 0.56)); }
    .shade.oled { background: linear-gradient(#000 0, rgb(0 0 0 / 0.52) 26%, rgb(0 0 0 / 0.46) 64%, #000 100%); }
    @keyframes arrive { from { opacity: 0; transform: scale(1.04); filter: blur(14px); } }
    .credit { position: absolute; left: 50%; bottom: 24px; transform: translateX(-50%); display: inline-flex; align-items: center; gap: 4px; height: 40px; padding: 0 4px 0 16px; border-radius: 999px; white-space: nowrap; font: 500 13px/1 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); }
    .credit a { color: var(--kite-theme-text-primary); text-decoration: none; }
    .credit a:hover { text-decoration: underline; }
    .credit .next { display: grid; place-items: center; width: 32px; height: 32px; padding: 0; border: none; border-radius: 50%; background: none; color: inherit; cursor: pointer; }
    .credit .next:hover { background: var(--kite-theme-bg-surface-strong); color: var(--kite-theme-text-primary); }
    canvas { opacity: 0; transition: opacity 1s; }
    canvas.live { opacity: 1; }
    .glass { background: var(--kite-theme-bg-surface); backdrop-filter: blur(24px) saturate(1.2); box-shadow: inset 0 0 0 1px var(--kite-theme-border-luminous); }
    .center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 24px; padding: 24px 24px 12vh; }
    .center.top { justify-content: flex-start; padding-top: 14vh; }
    .clock { font: 400 15px/1 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); letter-spacing: 0.02em; }
    h1 { margin: 0 0 4px; font: 400 clamp(40px, 4.6vw, 64px)/1.1 var(--kite-font-family-display); text-align: center; }
    .search { position: relative; z-index: 4; display: flex; align-items: center; gap: 12px; width: min(640px, 92vw); height: 56px; padding: 0 8px 0 20px; border-radius: 999px;
      transition: box-shadow var(--kite-motion-duration-base) var(--kite-motion-easing-standard), transform var(--kite-motion-duration-slow) cubic-bezier(0.34, 1.4, 0.64, 1); }
    .search:focus-within { transform: scale(1.01); box-shadow: inset 0 0 0 1px var(--kite-theme-focus-ring), 0 0 0 3px color-mix(in srgb, var(--kite-theme-focus-ring) 18%, transparent); }
    .search kite-icon { color: var(--kite-theme-text-secondary); }
    .search input { flex: 1; min-width: 0; height: 100%; padding: 0; border: none; outline: none; background: none; color: var(--kite-theme-text-primary); font: 400 16px/1 var(--kite-font-family-ui); }
    .search input::placeholder { color: var(--kite-theme-text-secondary); }
    .search input:focus-visible { outline: none; }
    .engine { display: inline-flex; align-items: center; gap: 6px; padding: 8px 12px; border: none; border-radius: 999px; cursor: pointer;
      background: color-mix(in srgb, var(--kite-theme-accent-lavender) 80%, transparent); color: var(--kite-theme-text-primary); font: 500 13px/1 var(--kite-font-family-ui); }
    .engine kite-icon { color: var(--kite-theme-text-secondary); }
    .menu { position: absolute; top: calc(100% + 8px); right: 0; z-index: 5; min-width: 200px; padding: 6px; border-radius: 20px;
      background: var(--kite-theme-bg-surface-strong); box-shadow: inset 0 0 0 1px var(--kite-theme-border-luminous), 0 16px 48px -16px var(--kite-theme-shadow-color);
      animation: pop var(--kite-motion-duration-base) cubic-bezier(0.34, 1.3, 0.64, 1); transform-origin: top right; }
    @keyframes pop { from { opacity: 0; transform: scale(0.92) translateY(-4px); filter: blur(10px); } }
    .menu button { all: unset; box-sizing: border-box; display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; padding: 9px 12px; border-radius: 12px; cursor: pointer; font: 400 14px/1.2 var(--kite-font-family-ui); }
    .menu button:hover, .menu button:focus-visible { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 70%, transparent); outline: none; }
    .menu kite-icon { color: var(--kite-theme-accent-default); }
    .tiles { display: flex; flex-wrap: wrap; justify-content: center; gap: 16px; max-width: calc(92px * 6 + 16px * 5); }
    .tile { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; width: 92px; height: 92px; border-radius: 24px;
      color: inherit; text-decoration: none; cursor: pointer; border: none; font: inherit; padding: 0;
      transition: transform var(--kite-motion-duration-base) var(--kite-motion-easing-standard), background var(--kite-motion-duration-base); }
    .tile:hover { transform: translateY(-2px); background: color-mix(in srgb, var(--kite-theme-bg-surface-strong) 80%, transparent); }
    .glyph { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; overflow: hidden; background: var(--kite-theme-accent-lavender); color: var(--kite-theme-accent-default); font: 500 14px/1 var(--kite-font-family-ui); }
    .glyph img { width: 22px; height: 22px; }
    .tile .t { font: 500 12px/1.3 var(--kite-font-family-ui); max-width: 80px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .remove { position: absolute; top: 6px; right: 6px; width: 20px; height: 20px; border-radius: 50%; border: none; padding: 0; display: grid; place-items: center; cursor: pointer; opacity: 0;
      background: var(--kite-theme-bg-surface-strong); color: var(--kite-theme-text-secondary); transition: opacity var(--kite-motion-duration-fast); }
    .tile:hover .remove, .remove:focus-visible { opacity: 1; }
    .chip { position: absolute; left: 24px; bottom: 24px; display: inline-flex; align-items: center; gap: 8px; padding: 8px 16px; border-radius: 999px; font: 500 13px/1 var(--kite-font-family-ui); }
    .chip kite-icon { color: var(--kite-theme-accent-default); }
    @media (max-width: 560px) {
      .search { box-sizing: border-box; width: calc(100vw - 32px); padding-left: 16px; gap: 8px; }
      .engine { padding: 8px 10px; font-size: 13px; }
      .tiles { gap: 12px; }
      .chip { left: 50%; transform: translateX(-50%); white-space: nowrap; }
      .chip .local { display: none; }
      .credit { bottom: 76px; }
    }
    .corner { position: absolute; right: 24px; bottom: 24px; }
    .update { position: absolute; z-index: 3; left: 50%; top: 20px; width: min(560px, calc(100% - 32px)); transform: translateX(-50%); }
    .round { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; border: none; padding: 0; cursor: pointer; color: var(--kite-theme-text-secondary);
      transition: color var(--kite-motion-duration-fast), background var(--kite-motion-duration-fast); }
    .round:hover { color: var(--kite-theme-text-primary); background: var(--kite-theme-bg-surface-strong); }
    .kite-layer { position: absolute; inset: 0; pointer-events: none; }
    .kite-layer svg.string { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
    .kite-layer path.line { fill: none; stroke: var(--kite-theme-text-primary); stroke-opacity: 0.35; stroke-width: 1.25; }
    .kite { position: absolute; left: 0; top: 0; width: 96px; will-change: transform; filter: drop-shadow(0 14px 20px rgb(47 107 255 / 0.2)); }
    .kite .tail { transform-origin: 50% 0; animation: sway 3.2s ease-in-out infinite; }
    @keyframes sway { 50% { transform: rotate(5deg); } }
    .scrim { position: absolute; inset: 0; display: grid; place-items: center; background: rgb(7 11 28 / 0.28); animation: fade var(--kite-motion-duration-base); z-index: 10; }
    @keyframes fade { from { opacity: 0; } }
    .dialog { width: min(400px, calc(100vw - 32px)); padding: 28px; border-radius: 28px; display: flex; flex-direction: column; gap: 16px;
      background: var(--kite-theme-bg-surface-strong); box-shadow: inset 0 0 0 1px var(--kite-theme-border-luminous), 0 24px 64px -12px rgb(7 11 28 / 0.4);
      animation: pop var(--kite-motion-duration-slow) cubic-bezier(0.34, 1.3, 0.64, 1); }
    .dialog h2 { margin: 0; font: 600 20px/1.3 var(--kite-font-family-ui); }
    .field { display: flex; flex-direction: column; gap: 6px; font: 500 13px/1 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); }
    .field input { padding: 11px 14px; border-radius: 14px; border: 1px solid var(--kite-theme-border-subtle); background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-primary); font: 400 15px/1.2 var(--kite-font-family-ui); outline: none; }
    .field input:focus { border-color: var(--kite-theme-focus-ring); box-shadow: 0 0 0 3px color-mix(in srgb, var(--kite-theme-focus-ring) 20%, transparent); }
    .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }
    aside { position: absolute; top: 16px; right: 16px; bottom: 16px; width: min(400px, calc(100vw - 32px)); overflow-y: auto; padding: 24px; border-radius: 28px; z-index: 9;
      background: var(--kite-theme-bg-surface-strong); box-shadow: inset 0 0 0 1px var(--kite-theme-border-luminous), 0 30px 80px -30px rgb(7 11 28 / 0.45);
      animation: slide var(--kite-motion-duration-slow) cubic-bezier(0.34, 1.2, 0.64, 1); }
    @keyframes slide { from { opacity: 0; transform: translateX(32px) scale(0.97); filter: blur(10px); } }
    aside h2 { margin: 0 0 4px; font: 400 32px/1.1 var(--kite-font-family-display); }
    aside h3 { margin: 24px 0 8px; font: 600 12px/1 var(--kite-font-family-ui); letter-spacing: 0.06em; text-transform: uppercase; color: var(--kite-theme-text-secondary); }
    .note { margin: 0; font: 400 13px/1.5 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); }
    .opt { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 0; font: 500 14px/1.3 var(--kite-font-family-ui); }
    .opt + .opt { border-top: 1px solid var(--kite-theme-border-subtle); }
    .opt input[type='text'] { width: 170px; padding: 8px 12px; border-radius: 12px; border: 1px solid var(--kite-theme-border-subtle); background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-primary); font: inherit; }
    .close { position: absolute; top: 14px; right: 14px; }
    .toast { position: absolute; left: 50%; top: 24px; transform: translateX(-50%); padding: 10px 18px; border-radius: 999px; font: 500 13px/1.3 var(--kite-font-family-ui); z-index: 11;
      background: var(--kite-theme-bg-surface-strong); box-shadow: inset 0 0 0 1px var(--kite-theme-border-luminous), 0 12px 32px -12px var(--kite-theme-shadow-color); max-width: 90vw; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .flock { position: absolute; inset: 0; pointer-events: none; z-index: 8; }
    .flock svg { position: absolute; left: -80px; animation: fly var(--d) cubic-bezier(0.45, 0, 0.55, 1) forwards; }
    @keyframes fly { 0% { transform: translate(0, 0) rotate(-14deg); } 50% { transform: translate(55vw, var(--lift)) rotate(-4deg); } 100% { transform: translate(115vw, calc(var(--lift) * 2.2)) rotate(-16deg); } }
  `];

  async connectedCallback() {
    super.connectedCallback();
    const b = bridge();
    const [prefs, shortcuts, blocked] = await Promise.all([b.getPrefs(), b.getShortcuts(), b.getBlockedThisWeek()]);
    this.prefs = prefs;
    this.shortcuts = shortcuts;
    this.blocked = blocked;
    b.onPrefsChanged((p) => { this.prefs = p; this.applyLook(); });
    this.followClock();
    document.addEventListener('visibilitychange', this.followClock);
    addEventListener('focus', this.followClock);
    addEventListener('keydown', this.onKey);
    addEventListener('pointerdown', this.onOutside);
    this.applyLook();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.sky?.stop();
    this.timers.forEach(clearTimeout);
    clearTimeout(this.clockTimer);
    document.removeEventListener('visibilitychange', this.followClock);
    removeEventListener('focus', this.followClock);
    cancelAnimationFrame(this.kiteRaf);
    removeEventListener('keydown', this.onKey);
    removeEventListener('pointerdown', this.onOutside);
  }

  private clockTimer = 0;

  private followClock = () => {
    this.now = new Date();
    if (this.skyName === 'clock' || this.skyName === 'photos') this.applyLook();
    clearTimeout(this.clockTimer);
    this.clockTimer = window.setTimeout(this.followClock, 60_050 - (this.now.getTime() % 60_000));
  };

  private oled = false;

  private get skyPref() { return String(this.prefs['ntp.sky'] ?? 'clock'); }

  private applyLook() {
    applyAppearance(this.prefs);
    const name = this.skyPref;
    const live = !['image', 'photos', 'solid', 'plain'].includes(name);
    this.oled = document.documentElement.dataset.theme === 'oled';
    if (name === 'photos') this.showPhoto(); else this.photo = null;
    if (!this.oled && (live || name === 'photos')) document.documentElement.dataset.theme = this.photo || isDark(paletteFor(name === 'photos' ? 'clock' : name, this.now)) ? 'twilight' : 'day';
    if (name !== this.skyName) {
      this.skyName = name;
      this.sky?.stop();
      this.sky = null;
      this.updateComplete.then(() => {
        const canvas = this.renderRoot.querySelector<HTMLCanvasElement>('canvas');
        if (live && canvas) this.sky = startSky(canvas, { palette: () => paletteFor(this.skyPref, new Date(), this.oled) });
        this.live = !!this.sky;
      });
    }
    this.requestUpdate();
  }

  private showPhoto() {
    const info = photoOfTheDay(this.now, Number(this.prefs['ntp.photoStep'] ?? 0));
    if (this.photo?.info === info || (this.unreachable === info && !navigator.onLine)) return;
    this.photo = { info, address: '' };
    loadPhoto(info).then(
      (address) => { if (this.photo?.info === info) this.photo = { info, address }; },
      () => {
        if (this.photo?.info !== info) return;
        this.unreachable = info;
        this.photo = null;
        if (!this.oled) document.documentElement.dataset.theme = isDark(paletteFor('clock', this.now)) ? 'twilight' : 'day';
      },
    );
  }

  private nextPhoto() { this.set('ntp.photoStep', Number(this.prefs['ntp.photoStep'] ?? 0) + 1); }

  private renderPhoto() {
    const name = this.skyPref;
    const shade = html`<div class="shade ${this.oled ? 'oled' : ''}"></div>`;
    if (name === 'image' && this.oled) return shade;
    if (name !== 'photos' || !this.photo) return nothing;
    return html`${this.photo.address ? html`<div class="photo" style="background-image:url('${this.photo.address}')"></div>` : nothing}${shade}`;
  }

  private renderCredit() {
    if (!this.photo?.address) return nothing;
    const page = photoPage(this.photo.info);
    return html`<div class="credit glass"><span>${t('Photo by {0}', this.photo.info.by)} · <a href=${page} @click=${(e: Event) => { e.preventDefault(); bridge().navigate(page); }}>Unsplash</a></span>
      <button class="next" aria-label="Next photo" title="Next photo" @click=${() => this.nextPhoto()}><kite-icon name="forward" size="16"></kite-icon></button></div>`;
  }

  private backdrop(): string {
    const name = this.skyPref;
    if (name === 'photos') return this.photo ? `linear-gradient(${this.photo.info.high}, ${this.photo.info.low})` : cssGradient(paletteFor('clock', this.now, this.oled));
    if (name === 'image') { const img = localStorage.getItem(IMAGE_KEY); return img ? `url("${img}") center / cover` : cssGradient(paletteFor('day', this.now, this.oled)); }
    if (name === 'solid') return this.oled ? 'radial-gradient(120% 78% at 50% 108%, color-mix(in srgb, var(--kite-ui-accent) 62%, #000), color-mix(in srgb, var(--kite-ui-accent) 18%, #000) 45%, #000 78%)' : 'var(--kite-ui-accent)';
    if (name === 'plain') return 'var(--kite-theme-bg-canvas)';
    return cssGradient(paletteFor(name, this.now, this.oled));
  }

  updated() {
    const present = !!this.renderRoot.querySelector('.kite');
    if (present && !this.kiteRunning) { this.kiteRunning = true; this.startKite(); }
    if (!present && this.kiteRunning) { this.kiteRunning = false; cancelAnimationFrame(this.kiteRaf); }
    if (this.adding) this.renderRoot.querySelector<HTMLInputElement>('.dialog input')?.focus();
  }

  private wind = { x: 0, y: 0 };
  private onWind = (e: PointerEvent) => { this.wind.x = (e.clientX / innerWidth - 0.5) * 2; this.wind.y = (e.clientY / innerHeight - 0.5) * 2; };

  private startKite() {
    const kite = this.renderRoot.querySelector<SVGElement>('.kite');
    const line = this.renderRoot.querySelector<SVGPathElement>('path.line');
    if (!kite || !line) return;
    cancelAnimationFrame(this.kiteRaf);
    removeEventListener('pointermove', this.onWind);
    addEventListener('pointermove', this.onWind, { passive: true });
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pos = { x: innerWidth * 0.8, y: innerHeight * 0.17, vx: 0, vy: 0 };
    const tick = (t: number) => {
      const anchorX = innerWidth * 0.8 + this.wind.x * 30 + (still ? 0 : Math.sin(t / 2100) * 14);
      const anchorY = innerHeight * 0.17 + this.wind.y * 18 + (still ? 0 : Math.cos(t / 1700) * 10);
      pos.vx = (pos.vx + (anchorX - pos.x) * 0.012) * 0.9;
      pos.vy = (pos.vy + (anchorY - pos.y) * 0.012) * 0.9;
      pos.x += pos.vx;
      pos.y += pos.vy;
      const tilt = -10 + pos.vx * 0.8 + (still ? 0 : Math.sin(t / 1300) * 2.5);
      kite.style.transform = `translate(${pos.x - 48}px, ${pos.y - 32}px) rotate(${tilt}deg)`;
      const sx = pos.x + 2, sy = pos.y + 46;
      const ex = innerWidth * 0.82, ey = innerHeight + 20;
      line.setAttribute('d', `M ${sx} ${sy} C ${sx + 60} ${sy + (ey - sy) * 0.4}, ${ex + 40} ${sy + (ey - sy) * 0.7}, ${ex} ${ey}`);
      if (!still) this.kiteRaf = requestAnimationFrame(tick);
    };
    this.kiteRaf = requestAnimationFrame(tick);
  }

  private onKey = (e: KeyboardEvent) => {
    this.konami = [...this.konami, e.key.length === 1 ? e.key.toLowerCase() : e.key].slice(-KONAMI.length);
    if (this.konami.join() === KONAMI.join()) { this.flock++; this.konami = []; }
    if (e.key === 'Escape') { this.customizing = false; this.adding = false; this.engineMenu = false; }
  };

  private onOutside = (e: PointerEvent) => {
    if (this.engineMenu && !e.composedPath().some((n) => n instanceof HTMLElement && n.classList.contains('engine-wrap'))) this.engineMenu = false;
  };

  private set(key: string, value: PrefValue) { bridge().setPref(key, value); }

  private notify(text: string) {
    this.toast = text;
    this.timers.push(window.setTimeout(() => (this.toast = ''), 3000));
  }

  private async submit(e: Event) {
    e.preventDefault();
    const input = (e.currentTarget as HTMLFormElement).querySelector('input')!;
    if (!input.value.trim()) return;
    await bridge().navigate(input.value);
  }

  private async addShortcut(e: Event) {
    e.preventDefault();
    const [title, url] = [...(e.currentTarget as HTMLFormElement).querySelectorAll('input')].map((i) => i.value);
    if (!url.trim()) return;
    this.shortcuts = await bridge().addShortcut(title, url);
    this.adding = false;
  }

  private chooseSky(key: string, value: PrefValue) {
    if (value === 'image' && !localStorage.getItem(IMAGE_KEY)) { this.pickImage(); return; }
    this.set(key, value);
  }

  private pickImage() {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try { localStorage.setItem(IMAGE_KEY, String(reader.result)); } catch { this.notify('That image is too large to keep. Try one under 3 MB.'); return; }
        this.set('ntp.sky', 'image');
        this.requestUpdate();
      };
      reader.readAsDataURL(file);
    };
    input.click();
  }

  private renderKite() {
    const k = CHANNEL_KITES[currentChannel()];
    return html`<div class="kite-layer" aria-hidden="true">
      <svg class="string"><path class="line" d=""></path></svg>
      <svg class="kite" viewBox="14 4 36 58">
        <defs>
          <linearGradient id="kl" x1="17" y1="5" x2="32" y2="43" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color=${k.leftTop}/><stop offset="1" stop-color=${k.leftBottom}/></linearGradient>
          <linearGradient id="kr" x1="47" y1="5" x2="32" y2="43" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color=${k.rightTop}/><stop offset="1" stop-color=${k.rightBottom}/></linearGradient>
        </defs>
        <path d="M31.2 5.6L17 19 31.2 42.2z" fill="url(#kl)"/><path d="M32.8 5.6L47 19 32.8 42.2z" fill="url(#kr)"/>
        <g class="tail"><path d="M32 43c1.2 5-5.2 5.6-3.6 10.2 1.2 3.4 5.6 3.4 5.6 7.8" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>
          <path d="M26.4 49.2l3.2 1.6-3.2 1.6z" fill="#FFD98A"/><path d="M32.8 49.2l-3.2 1.6 3.2 1.6z" fill="#FFD98A"/><path d="M30.6 56.2l3.2 1.6-3.2 1.6z" fill="#FFD98A"/><path d="M37 56.2l-3.2 1.6 3.2 1.6z" fill="#FFD98A"/></g>
      </svg>
    </div>`;
  }

  private renderFlock() {
    if (!this.flock) return nothing;
    const kites = Array.from({ length: 18 }, (_, i) => {
      const style = `top:${10 + ((i * 53) % 70)}vh;width:${28 + ((i * 37) % 40)}px;--d:${5 + (i % 5)}s;--lift:${-10 - ((i * 7) % 20)}vh;animation-delay:${(i % 9) * 0.25}s`;
      return html`<svg viewBox="14 4 36 30" style=${style}><path d="M31.2 5.6L17 19 31.2 32z" fill="#6FB1FF"/><path d="M32.8 5.6L47 19 32.8 32z" fill=${i % 3 ? '#2F6BFF' : '#F3A6C8'}/></svg>`;
    });
    return html`<div class="flock" @animationend=${(e: AnimationEvent) => { if ((e.target as Element).parentElement?.lastElementChild === e.target) this.flock = 0; }}>${kites}</div>`;
  }

  private renderAddDialog() {
    return html`<div class="scrim" @click=${(e: Event) => { if (e.target === e.currentTarget) this.adding = false; }}>
      <form class="dialog" role="dialog" aria-label="Add a shortcut" @submit=${this.addShortcut}>
        <h2>Add a shortcut</h2>
        <label class="field">Name<input placeholder="Optional" /></label>
        <label class="field">Address<input placeholder="example.com" required /></label>
        <div class="actions">
          <kite-button tone="ghost" @click=${() => (this.adding = false)}>Cancel</kite-button>
          <kite-button tone="primary" @click=${(e: Event) => (e.currentTarget as HTMLElement).closest('form')!.requestSubmit()}>Add</kite-button>
        </div>
      </form>
    </div>`;
  }

  private renderCustomize() {
    const p = this.prefs;
    const toggle = (key: string, label: string) => html`<div class="opt"><span>${label}</span><kite-switch label=${label} ?checked=${Boolean(p[key])} @change=${(e: CustomEvent) => this.set(key, e.detail)}></kite-switch></div>`;
    return html`<aside role="dialog" aria-label="Customize new tab">
      <kite-button class="close" tone="ghost" icon="close" aria-label="Close" @click=${() => (this.customizing = false)}></kite-button>
      <h2>Make it yours</h2>
      <p class="note">Your choices stay on this computer.</p>
      <h3>Sky</h3>
      <kite-sky-picker .prefs=${p} @pref-change=${(e: CustomEvent) => this.chooseSky(e.detail.key, e.detail.value)}></kite-sky-picker>
      <div class="opt"><span>Your own image</span><kite-button @click=${() => this.pickImage()}>Choose image</kite-button></div>
      <h3>On the page</h3>
      ${toggle('ntp.greeting', 'Greeting')}
      <div class="opt"><span>Greet me as</span><input type="text" placeholder="Your name" .value=${String(p['ntp.name'] ?? '')} @change=${(e: Event) => this.set('ntp.name', (e.target as HTMLInputElement).value)} /></div>
      ${toggle('ntp.clock', 'Time and date')}
      ${toggle('ntp.shortcuts', 'Shortcuts')}
      ${toggle('ntp.stats', 'Blocked trackers counter')}
      ${toggle('ntp.kite', 'Floating kite')}
      <div class="opt"><span>Search box</span><kite-segmented label="Search box" .value=${String(p['ntp.searchPosition'])} .options=${[{ value: 'center', label: 'Centre' }, { value: 'top', label: 'Top' }, { value: 'hidden', label: 'Hidden' }]} @change=${(e: CustomEvent) => this.set('ntp.searchPosition', e.detail)}></kite-segmented></div>
    </aside>`;
  }

  render() {
    const p = this.prefs;
    if (!Object.keys(p).length) return nothing;
    const name = String(p['ntp.name'] ?? '').trim();
    const engine = ENGINES.find((e) => e.value === p['search.engine']) ?? ENGINES[0];
    const when = `${this.now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })} · ${this.now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
    return html`
      <div class="backdrop" style="background:${this.backdrop()}"></div>
      ${this.renderPhoto()}
      <canvas class=${this.live ? 'live' : ''} aria-hidden="true"></canvas>
      ${p['ntp.kite'] ? this.renderKite() : nothing}
      <main class="center ${p['ntp.searchPosition'] === 'top' ? 'top' : ''}">
        ${p['ntp.clock'] ? html`<div class="clock">${when}</div>` : nothing}
        ${p['ntp.greeting'] ? html`<h1>${greeting(this.now.getHours())}${name ? `, ${name}` : ''}</h1>` : nothing}
        ${p['ntp.searchPosition'] === 'hidden' ? nothing : html`
          <form class="search glass" role="search" @submit=${this.submit}>
            <kite-icon name="search" size="20"></kite-icon>
            <input type="search" placeholder="Search privately or type a URL" aria-label="Search or enter address" ?autofocus=${!demo} />
            <div class="engine-wrap">
              <button type="button" class="engine" ?disabled=${demo} aria-haspopup="menu" aria-expanded=${String(this.engineMenu)} @click=${() => (this.engineMenu = !this.engineMenu)}>${engine.label}<kite-icon name="chevron-down" size="14"></kite-icon></button>
              ${this.engineMenu ? html`<div class="menu" role="menu">${ENGINES.map((en) => html`<button role="menuitemradio" aria-checked=${String(en.value === engine.value)} @click=${() => { this.set('search.engine', en.value); this.engineMenu = false; }}>${en.label}${en.value === engine.value ? html`<kite-icon name="check" size="16"></kite-icon>` : nothing}</button>`)}</div>` : nothing}
            </div>
          </form>`}
        ${p['ntp.shortcuts'] ? html`
          <nav class="tiles" aria-label="Shortcuts">
            ${this.shortcuts.slice(0, 11).map((s) => html`<a class="tile glass" href=${s.url} @click=${(e: Event) => { e.preventDefault(); bridge().navigate(s.url); }}>
              <span class="glyph">${s.iconUrl ? html`<img src=${s.iconUrl} alt="" />` : s.title[0]?.toUpperCase()}</span><span class="t">${s.title}</span>
              ${demo ? nothing : html`<button class="remove" aria-label=${t('Remove {0}', s.title)} @click=${async (e: Event) => { e.preventDefault(); e.stopPropagation(); this.shortcuts = await bridge().removeShortcut(s.id); }}><kite-icon name="close" size="12"></kite-icon></button>`}
            </a>`)}
            ${demo ? nothing : html`<button class="tile glass" @click=${() => (this.adding = true)}><span class="glyph"><kite-icon name="plus" size="16"></kite-icon></span><span class="t">Add</span></button>`}
          </nav>` : nothing}
      </main>
      ${demo ? nothing : html`<div class="update"><kite-update-note></kite-update-note></div>`}
      ${p['ntp.stats'] && this.blocked !== null ? html`<div class="chip glass"><kite-icon name="shield-check" size="16"></kite-icon><span>${t('{0} trackers blocked this week', this.blocked.toLocaleString())} <span class="local">· stays on this device</span></span></div>` : nothing}
      ${this.renderCredit()}
      ${demo ? nothing : html`<div class="corner"><button class="round glass" aria-label="Customize new tab" title="Customize" @click=${() => (this.customizing = !this.customizing)}><kite-icon name="settings" size="18"></kite-icon></button></div>`}
      ${this.customizing ? this.renderCustomize() : nothing}
      ${this.adding ? this.renderAddDialog() : nothing}
      ${this.renderFlock()}
      ${this.toast ? html`<div class="toast" role="status">${this.toast}</div>` : nothing}`;
  }
}

customElements.define('kite-newtab-app', NewTabApp);
