import { css, nothing } from 'lit';
import { html, t } from '../lib/i18n';
import { luminance } from '../lib/color';
import { LONGEST_NAME, PROFILE_COLORS, freshColor, initial, nameTaken, type KiteProfile, type Profiles } from '../lib/profile-list';
import { createProfile, onProfiles, openProfile, readProfiles, removeProfile } from '../lib/profiles';
import { hasNativeSettings } from '../lib/native-prefs';
import { PrefWidget, widgetStyles } from './widgets';

const NEW_PROFILE = '#profiles/new';
const DEFAULT_COLOR = PROFILE_COLORS[0];

export class ProfileList extends PrefWidget {
  static properties = { ...PrefWidget.properties, profiles: { state: true }, adding: { state: true }, name: { state: true }, color: { state: true }, busy: { state: true }, removing: { state: true }, problem: { state: true } };
  profiles: Profiles | null = null;
  adding = false;
  name = '';
  color = DEFAULT_COLOR;
  busy = false;
  removing = '';
  problem = '';
  private stopWatching?: () => void;
  private onHash = () => { if (location.hash === NEW_PROFILE) this.start(); };

  static styles = [widgetStyles, css`
    @keyframes open { from { opacity: 0; transform: translateY(-8px) scale(0.985); filter: blur(8px); } }
    @keyframes arrive { from { opacity: 0; transform: translateY(8px); filter: blur(6px); } }
    .person { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding: 12px 0; animation: arrive var(--kite-motion-duration-slow) var(--kite-motion-easing-emphasized) both; }
    .person + .person, .person + .form { border-top: 1px solid var(--kite-theme-border-subtle); }
    .face { display: grid; place-items: center; flex: none; width: 42px; height: 42px; border-radius: 50%; font: 600 17px/1 var(--kite-font-family-ui); box-shadow: inset 0 0 0 2px rgb(255 255 255 / 0.35);
      transition: background-color var(--kite-motion-duration-base) var(--kite-motion-easing-standard), color var(--kite-motion-duration-base); }
    .face.large { width: 56px; height: 56px; font-size: 22px; }
    .who { flex: 1; min-width: 120px; }
    .who .label { font-size: 15px; overflow-wrap: anywhere; }
    .here { display: inline-flex; padding: 4px 10px; border-radius: 999px; background: color-mix(in srgb, var(--kite-ui-accent) 16%, transparent); font: 600 12px/1.3 var(--kite-font-family-ui); }
    .tools { display: flex; align-items: center; gap: 6px; }
    .form, .sure { padding: 16px; border-radius: var(--kite-radius-control); background: var(--kite-theme-bg-surface-sunken); animation: open var(--kite-motion-duration-base) var(--kite-motion-easing-emphasized) both; }
    .form { margin-top: 12px; }
    .sure { flex-basis: 100%; }
    .top { display: flex; align-items: center; gap: 16px; }
    .top input { flex: 1; min-width: 0; background: var(--kite-theme-bg-surface-strong); }
    .colors { display: flex; flex-wrap: wrap; gap: 12px; margin: 16px 0 4px 72px; }
    .sw { all: unset; width: 28px; height: 28px; border-radius: 50%; cursor: pointer; box-shadow: inset 0 0 0 2px rgb(255 255 255 / 0.5); transition: transform var(--kite-motion-duration-fast) cubic-bezier(0.34, 1.56, 0.64, 1); }
    .sw:hover { transform: scale(1.12); }
    .sw[aria-pressed='true'] { outline: 3px solid var(--kite-ui-focus); outline-offset: 2px; }
    .form .actions { justify-content: flex-end; }
    .form .muted { margin-left: 72px; }
    @media (max-width: 520px) { .colors, .form .muted { margin-left: 0; } }
    :host-context([data-motion='off']) *, :host-context([data-motion='reduced']) * { animation: none !important; }
  `];

  connectedCallback() {
    super.connectedCallback();
    this.stopWatching = onProfiles((profiles) => (this.profiles = profiles));
    readProfiles().then((profiles) => { this.profiles = profiles; this.onHash(); }).catch(() => undefined);
    addEventListener('hashchange', this.onHash);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stopWatching?.();
    removeEventListener('hashchange', this.onHash);
  }

  private async start() {
    if (!this.profiles?.canAdd) return;
    this.name = '';
    this.problem = '';
    this.removing = '';
    this.color = freshColor(this.profiles);
    this.adding = true;
    await this.updateComplete;
    const field = this.renderRoot.querySelector<HTMLInputElement>('.form input');
    field?.scrollIntoView({ block: 'center' });
    field?.focus();
  }

  private stop() {
    this.adding = false;
    if (location.hash === NEW_PROFILE) history.replaceState(null, '', '#profiles');
  }

  private async create() {
    const name = this.name.trim();
    if (!name || this.busy || !this.profiles) return;
    if (nameTaken(this.profiles, name)) { this.problem = t('You already have a profile called {0}.', name); return; }
    this.busy = true;
    try {
      this.profiles = await createProfile(name, this.color);
      this.stop();
    } catch { this.problem = t('Kite couldn’t make this profile. Try again.'); }
    this.busy = false;
  }

  private async discard(id: string) {
    this.removing = '';
    this.profiles = await removeProfile(id).catch(() => this.profiles);
  }

  private face(name: string, color: string, large = false) {
    const shade = color || DEFAULT_COLOR;
    return html`<span class="face ${large ? 'large' : ''}" aria-hidden="true" style="background-color:${shade};color:${luminance(shade) > 0.32 ? '#0E1A33' : '#FFFFFF'}">${initial(name)}</span>`;
  }

  private person(profile: KiteProfile) {
    const name = profile.here ? String(this.get('profile.name') || profile.name) : profile.name;
    const color = profile.here ? String(this.get('profile.color') || profile.color) : profile.color;
    return html`<div class="person">${this.face(name, color)}
      <div class="who"><div class="label">${name}</div></div>
      ${profile.here ? html`<span class="here">This window</span>` : html`<div class="tools">
        <kite-button @click=${() => openProfile(profile.id)}>Open</kite-button>
        <button class="icon-btn" aria-label=${t('Remove {0}', name)} aria-expanded=${String(this.removing === profile.id)} @click=${() => (this.removing = this.removing === profile.id ? '' : profile.id)}><kite-icon name="trash" size="18"></kite-icon></button></div>`}
      ${this.removing === profile.id ? html`<div class="sure" role="alertdialog" aria-label=${t('Remove {0}', name)}>
        <div class="label">${t('Remove {0}?', name)}</div>
        <div class="muted">Its bookmarks, history, passwords, extensions and settings are deleted from this device. This can’t be undone.</div>
        <div class="actions"><kite-button tone="danger" @click=${() => this.discard(profile.id)}>Remove profile</kite-button><kite-button tone="ghost" @click=${() => (this.removing = '')}>Keep it</kite-button></div>
      </div>` : nothing}
    </div>`;
  }

  private form() {
    return html`<form class="form" @submit=${(e: Event) => { e.preventDefault(); this.create(); }} @keydown=${(e: KeyboardEvent) => { if (e.key === 'Escape') this.stop(); }}>
      <div class="top">${this.face(this.name || '+', this.color, true)}
        <input type="text" maxlength=${LONGEST_NAME} placeholder="Work, home, a friend…" aria-label="Name of the new profile" .value=${this.name} @input=${(e: Event) => { this.name = (e.target as HTMLInputElement).value; this.problem = ''; }} /></div>
      <div class="colors" role="group" aria-label="Colour">${PROFILE_COLORS.map((color) => html`<button type="button" class="sw" style="background:${color}" aria-label=${color} aria-pressed=${String(this.color === color)} @click=${() => (this.color = color)}></button>`)}</div>
      ${this.problem ? html`<p class="muted" role="alert">${this.problem}</p>` : nothing}
      <div class="actions"><kite-button tone="ghost" @click=${() => this.stop()}>Cancel</kite-button><kite-button tone="primary" ?disabled=${!this.name.trim() || this.busy} @click=${() => this.create()}>${this.busy ? 'Making it…' : 'Create profile'}</kite-button></div>
    </form>`;
  }

  render() {
    if (!this.profiles) return nothing;
    return html`<p class="muted" style="margin:0 0 4px">Each profile has its own bookmarks, history, passwords, extensions, tabs and settings, and opens in its own window.</p>
      ${this.profiles.items.map((profile) => this.person(profile))}
      ${this.adding ? this.form() : this.profiles.canAdd ? html`<div class="actions"><kite-button icon="plus" @click=${() => this.start()}>New profile</kite-button></div>` : nothing}
      ${hasNativeSettings() ? nothing : html`<p class="muted" style="margin-bottom:0">In Kite itself, a new profile opens a window with its own welcome page.</p>`}`;
  }
}

customElements.define('kite-profile-list', ProfileList);
