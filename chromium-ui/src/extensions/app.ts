import { LitElement, css, html, nothing } from 'lit';
import { bridge } from '../lib/bridge';
import type { Extension, ExtensionCommand, SiteAccess } from '../lib/extensions';
import { formatBytes } from '../lib/format';
import { applyAppearance, watchSystemAppearance } from '../lib/theme';
import { focusRing } from '../components/controls';
import type { Prefs } from '../lib/prefs';

type View = { name: 'list' } | { name: 'shortcuts' } | { name: 'details'; id: string };

const STORE_URL = 'https://chromewebstore.google.com/';
const PERMISSION_TEXT: Record<string, string> = {
  storage: 'Store data on this device',
  activeTab: 'Read the page you’re on when you click it',
  contextMenus: 'Add items to right-click menus',
  tabs: 'See your open tabs and their addresses',
  tabGroups: 'Manage your tab groups',
  scripting: 'Change pages you allow it on',
  clipboardWrite: 'Copy to your clipboard',
  clipboardRead: 'Read what you copy',
  downloads: 'Manage your downloads',
  history: 'Read and change your browsing history',
  bookmarks: 'Read and change your bookmarks',
  cookies: 'Read and change cookies on sites it can access',
  webRequest: 'Watch requests on sites it can access',
  declarativeNetRequest: 'Block or change requests on sites',
  notifications: 'Show notifications',
  identity: 'Know who you are signed in as',
  nativeMessaging: 'Talk to apps on your computer',
};

function viewFromHash(): View {
  const h = location.hash.slice(1);
  if (h === 'shortcuts') return { name: 'shortcuts' };
  if (h.startsWith('details/')) return { name: 'details', id: h.slice(8) };
  return { name: 'list' };
}

function shortcutFrom(e: KeyboardEvent): string | null {
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return null;
  if (!(e.ctrlKey || e.altKey || e.metaKey)) return null;
  const key = e.key.length === 1 ? e.key.toUpperCase() : e.key.replace(/^Arrow/, '');
  return [e.ctrlKey && 'Ctrl', e.metaKey && 'Command', e.altKey && 'Alt', e.shiftKey && 'Shift', key].filter(Boolean).join('+');
}

export class ExtensionsApp extends LitElement {
  static properties = { items: { state: true }, prefs: { state: true }, query: { state: true }, view: { state: true }, confirm: { state: true }, packing: { state: true }, toast: { state: true }, recording: { state: true }, newSite: { state: true } };
  items: Extension[] = [];
  prefs: Prefs = {};
  query = '';
  view: View = viewFromHash();
  confirm: Extension | null = null;
  packing: { folder: string; key: string; done: boolean } | null = null;
  toast = '';
  recording = '';
  newSite = '';

  static styles = [focusRing, css`
    :host { display: block; min-height: 100vh; font-family: var(--kite-font-family-ui); color: var(--kite-theme-text-primary); }
    header { position: sticky; top: 0; z-index: 5; display: grid; grid-template-columns: 1fr minmax(240px, 520px) 1fr; align-items: center; gap: 16px; padding: 18px clamp(16px, 4vw, 40px);
      background: color-mix(in srgb, var(--kite-theme-bg-canvas) 85%, transparent); backdrop-filter: blur(18px); border-bottom: 1px solid var(--kite-theme-border-subtle); }
    h1 { margin: 0; display: flex; align-items: center; gap: 10px; font: 400 32px/1 var(--kite-font-family-display); }
    h1 kite-icon { color: var(--kite-ui-accent); }
    .search { display: flex; align-items: center; gap: 8px; height: 42px; padding: 0 16px; border-radius: 999px; background: var(--kite-theme-bg-surface-sunken);
      box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); color: var(--kite-theme-text-secondary); }
    .search:focus-within { box-shadow: inset 0 0 0 2px var(--kite-theme-focus-ring); background: var(--kite-theme-bg-surface-strong); }
    .search input { flex: 1; min-width: 0; border: none; background: none; outline: none; color: var(--kite-theme-text-primary); font: 400 14px/1 var(--kite-font-family-ui); }
    .clear { all: unset; cursor: pointer; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; }
    .clear:hover { background: var(--kite-theme-bg-surface); }
    .dev { justify-self: end; display: flex; align-items: center; gap: 12px; font-size: 14px; }
    .devbar { display: flex; flex-wrap: wrap; gap: 10px; padding: 12px clamp(16px, 4vw, 40px); border-bottom: 1px solid var(--kite-theme-border-subtle);
      background: color-mix(in srgb, var(--kite-theme-accent-lavender) 30%, transparent); animation: reveal var(--kite-motion-duration-base) var(--kite-motion-easing-standard); }
    @keyframes reveal { from { opacity: 0; transform: translateY(-6px) scale(0.98); filter: blur(8px); } }
    .layout { display: grid; grid-template-columns: 210px 1fr; gap: 32px; padding: 28px clamp(16px, 4vw, 40px) 96px; }
    nav { display: flex; flex-direction: column; gap: 4px; position: sticky; top: 100px; align-self: start; }
    nav a { padding: 10px 14px; border-radius: 14px; color: var(--kite-theme-text-primary); text-decoration: none; font: 500 14px/1.2 var(--kite-font-family-ui); }
    nav a:hover { background: var(--kite-theme-bg-surface); }
    nav a[aria-current='page'] { background: var(--kite-theme-accent-lavender); color: var(--kite-ui-accent); }
    nav p { margin: 14px 14px 0; font-size: 13px; line-height: 1.5; color: var(--kite-theme-text-secondary); }
    a.link, button.link { all: unset; cursor: pointer; color: var(--kite-theme-text-link); text-decoration: underline; text-underline-offset: 2px; }
    main { min-width: 0; max-width: 1080px; }
    .bar { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
    .bar h2 { flex: 1; margin: 0; font: 600 17px/1.2 var(--kite-font-family-ui); }
    .bar label { font-size: 14px; color: var(--kite-theme-text-secondary); }
    .store { margin: 0 0 24px; padding: 14px 18px; border-radius: 18px; text-align: center; font-size: 14px; background: var(--kite-theme-bg-surface); box-shadow: 0 0 0 1px var(--kite-theme-border-luminous); }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; }
    .card { display: flex; flex-direction: column; gap: 12px; padding: 18px; border-radius: 22px; background: var(--kite-theme-bg-surface);
      box-shadow: 0 0 0 1px var(--kite-theme-border-luminous), 0 14px 34px -28px var(--kite-theme-shadow-color); animation: lift var(--kite-motion-duration-slow) var(--kite-motion-easing-emphasized) both; }
    @keyframes lift { from { opacity: 0; transform: translateY(8px); filter: blur(8px); } }
    .top { display: flex; gap: 14px; align-items: flex-start; }
    .tile { display: grid; place-items: center; width: 44px; height: 44px; flex: none; border-radius: 14px; font: 600 19px/1 var(--kite-font-family-ui); color: #0E1A33; overflow: hidden; transition: filter var(--kite-motion-duration-base), opacity var(--kite-motion-duration-base); }
    .tile img { width: 100%; height: 100%; object-fit: contain; }
    .tile.big { width: 64px; height: 64px; border-radius: 20px; font-size: 28px; }
    .off .tile { filter: grayscale(1); opacity: 0.55; }
    .name { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px 8px; font: 600 15px/1.3 var(--kite-font-family-ui); }
    .version { font: 400 13px/1 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); }
    .chip { padding: 3px 8px; border-radius: 999px; font: 600 11px/1.2 var(--kite-font-family-ui); background: color-mix(in srgb, var(--kite-theme-accent-halo) 70%, transparent); color: #0E1A33; }
    .desc { margin-top: 4px; font-size: 13px; line-height: 1.5; color: var(--kite-theme-text-secondary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .devinfo { display: flex; flex-direction: column; gap: 4px; font: 400 12px/1.5 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); padding-left: 58px; }
    .devinfo code { font: 400 12px/1.5 var(--kite-font-family-mono); color: var(--kite-theme-text-primary); user-select: all; }
    .spacer { flex: 1; }
    .foot { display: flex; align-items: center; gap: 6px; margin-top: auto; }
    .pill { all: unset; cursor: pointer; padding: 7px 14px; border-radius: 999px; font: 500 13px/1 var(--kite-font-family-ui); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); }
    .pill:hover { background: var(--kite-theme-bg-surface-strong); }
    .icon-btn { all: unset; cursor: pointer; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 10px; color: var(--kite-theme-text-secondary); }
    .icon-btn:hover { background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-primary); }
    .empty { padding: 56px 24px; text-align: center; color: var(--kite-theme-text-secondary); border-radius: 22px; background: var(--kite-theme-bg-surface); }
    .back { display: inline-flex; align-items: center; gap: 8px; margin-bottom: 18px; }
    .back kite-icon { transform: rotate(180deg); }
    .panel { border-radius: 24px; background: var(--kite-theme-bg-surface); box-shadow: 0 0 0 1px var(--kite-theme-border-luminous); overflow: hidden; }
    .hero { display: flex; align-items: center; gap: 18px; padding: 22px 24px; }
    .hero h2 { margin: 0; font: 600 22px/1.2 var(--kite-font-family-ui); }
    .row { display: flex; align-items: center; gap: 16px; padding: 16px 24px; border-top: 1px solid var(--kite-theme-border-subtle); }
    .row.stack { flex-direction: column; align-items: stretch; }
    .row .label { flex: 1; min-width: 0; }
    .row .label strong { display: block; font: 500 14px/1.3 var(--kite-font-family-ui); }
    .row .label span { display: block; margin-top: 3px; font-size: 13px; line-height: 1.45; color: var(--kite-theme-text-secondary); }
    ul.perms { margin: 8px 0 0; padding-left: 18px; font-size: 14px; line-height: 1.7; }
    .sites { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .site { display: inline-flex; align-items: center; gap: 6px; padding: 6px 6px 6px 12px; border-radius: 999px; font-size: 13px; background: var(--kite-theme-bg-surface-sunken); }
    .add { display: flex; gap: 8px; margin-top: 10px; }
    input.text { flex: 1; min-width: 0; height: 38px; padding: 0 14px; border: none; border-radius: 12px; background: var(--kite-theme-bg-surface-sunken); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle);
      color: var(--kite-theme-text-primary); font: 400 14px/1 var(--kite-font-family-ui); }
    input.text:focus { outline: none; box-shadow: inset 0 0 0 2px var(--kite-theme-focus-ring); }
    .key { min-width: 150px; height: 36px; padding: 0 14px; border: none; border-radius: 12px; cursor: pointer; background: var(--kite-theme-bg-surface-sunken); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle);
      color: var(--kite-theme-text-primary); font: 500 13px/1 var(--kite-font-family-mono); }
    .key.recording { box-shadow: inset 0 0 0 2px var(--kite-theme-focus-ring); background: var(--kite-theme-bg-surface-strong); color: var(--kite-ui-accent); }
    .key.unset { color: var(--kite-theme-text-secondary); font-family: var(--kite-font-family-ui); }
    .scrim { position: fixed; inset: 0; z-index: 20; display: grid; place-items: center; background: rgb(7 11 28 / 0.3); animation: fade var(--kite-motion-duration-base); }
    @keyframes fade { from { opacity: 0; backdrop-filter: blur(0); } }
    .dialog { width: min(440px, calc(100vw - 32px)); padding: 24px; border-radius: 26px; background: var(--kite-theme-bg-surface-strong); box-shadow: inset 0 0 0 1px var(--kite-theme-border-luminous), 0 30px 80px -24px rgb(7 11 28 / 0.5);
      animation: pop var(--kite-motion-duration-slow) cubic-bezier(0.34, 1.2, 0.64, 1); }
    @keyframes pop { from { opacity: 0; transform: translateY(8px) scale(0.94); filter: blur(12px); } }
    .dialog h2 { margin: 0 0 8px; font: 600 19px/1.3 var(--kite-font-family-ui); }
    .dialog p { margin: 0 0 18px; font-size: 14px; line-height: 1.55; color: var(--kite-theme-text-secondary); }
    .dialog .field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 14px; font: 500 13px/1 var(--kite-font-family-ui); }
    .picker { display: flex; align-items: center; gap: 10px; }
    .picker span { flex: 1; min-width: 0; padding: 10px 14px; border-radius: 12px; background: var(--kite-theme-bg-surface-sunken); font: 400 13px/1.2 var(--kite-font-family-mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 6px; }
    .toast { position: fixed; left: 50%; bottom: 28px; z-index: 30; transform: translateX(-50%); padding: 10px 18px; border-radius: 999px; font: 500 13px/1.4 var(--kite-font-family-ui); max-width: calc(100vw - 48px);
      background: var(--kite-theme-bg-surface-strong); box-shadow: inset 0 0 0 1px var(--kite-theme-border-luminous), 0 12px 32px -12px var(--kite-theme-shadow-color); animation: pop var(--kite-motion-duration-base) cubic-bezier(0.34, 1.2, 0.64, 1); }
    input[type='file'] { display: none; }
    @media (max-width: 760px) { header { grid-template-columns: 1fr; } .dev { justify-self: start; } .layout { grid-template-columns: 1fr; } nav { position: static; flex-direction: row; flex-wrap: wrap; } nav p { display: none; } }
  `];

  async connectedCallback() {
    super.connectedCallback();
    const b = bridge();
    this.prefs = await b.getPrefs();
    applyAppearance(this.prefs);
    watchSystemAppearance(() => this.prefs);
    b.onPrefsChanged((p) => { this.prefs = p; applyAppearance(p); });
    this.items = await b.getExtensions();
    b.onExtensionsChanged((items) => (this.items = items));
    addEventListener('hashchange', () => { this.view = viewFromHash(); scrollTo(0, 0); });
  }

  private get devMode() { return Boolean(this.prefs['extensions.devMode']); }

  private go(hash: string) { location.hash = hash; }

  private notify(text: string) {
    this.toast = text;
    window.setTimeout(() => { if (this.toast === text) this.toast = ''; }, 3200);
  }

  private patch(ext: Extension, patch: Partial<Extension>) { bridge().updateExtension(ext.id, patch); }

  private async uninstall(ext: Extension) {
    this.confirm = null;
    await bridge().removeExtension(ext.id);
    if (this.view.name === 'details') this.go('');
    this.notify(`Removed ${ext.name}`);
  }

  private pickUnpacked() { (this.renderRoot.querySelector('#unpacked') as HTMLInputElement).click(); }

  private async onUnpacked(e: Event) {
    const input = e.target as HTMLInputElement;
    const files = [...(input.files ?? [])];
    input.value = '';
    if (!files.length) return;
    const result = await bridge().loadUnpackedExtension(files);
    if (result.error) this.notify(result.error);
    else if (result.extension) this.notify(`Loaded ${result.extension.name}${result.extension.pinned ? ' and pinned it to the toolbar' : ''}`);
  }

  private async checkUpdates() {
    this.notify('Checking for updates…');
    const updated = await bridge().checkExtensionUpdates();
    this.notify(updated ? `Updated ${updated} extension${updated > 1 ? 's' : ''}` : 'All extensions are up to date');
  }

  private openStore() { bridge().navigate(STORE_URL); }

  private tile(ext: Extension, big = false) {
    return html`<span class="tile ${big ? 'big' : ''}" style="background:${ext.iconUrl ? 'var(--kite-theme-bg-surface-sunken)' : ext.color}" aria-hidden="true">
      ${ext.iconUrl ? html`<img src=${ext.iconUrl} alt="" />` : ext.glyph}</span>`;
  }

  private filtered() {
    const q = this.query.trim().toLowerCase();
    if (!q) return this.items;
    return this.items.filter((x) => `${x.name} ${x.description} ${this.devMode ? x.id : ''}`.toLowerCase().includes(q));
  }

  private renderCard(ext: Extension) {
    return html`<article class="card ${ext.enabled ? '' : 'off'}" aria-label=${ext.name}>
      <div class="top">${this.tile(ext)}
        <div><div class="name">${ext.name}<span class="version">${ext.version}</span>${ext.source === 'unpacked' ? html`<span class="chip">Unpacked</span>` : nothing}</div>
          <div class="desc">${ext.description || 'No description.'}</div></div>
      </div>
      ${this.devMode ? html`<div class="devinfo">
        <span>ID: <code>${ext.id}</code></span>
        ${ext.worker ? html`<span>Inspect views: <button class="link" @click=${() => this.notify(`Developer tools for ${ext.name} open in their own window`)}>service worker${ext.worker === 'inactive' ? ' (inactive)' : ''}</button></span>` : nothing}
        ${ext.folder ? html`<span>Loaded from: <code>${ext.folder}</code></span>` : nothing}
      </div>` : nothing}
      <div class="foot">
        <button class="pill" @click=${() => this.go(`details/${ext.id}`)}>Details</button>
        <button class="pill" @click=${() => (this.confirm = ext)}>Remove</button>
        <span class="spacer"></span>
        ${this.devMode && ext.source === 'unpacked' ? html`<button class="icon-btn" aria-label="Reload ${ext.name}" title="Reload" @click=${() => { this.patch(ext, { worker: 'active' }); this.notify(`Reloaded ${ext.name}`); }}><kite-icon name="reload" size="18"></kite-icon></button>` : nothing}
        <kite-switch label="Turn ${ext.name} on or off" ?checked=${ext.enabled} @change=${(e: CustomEvent) => this.patch(ext, { enabled: e.detail })}></kite-switch>
      </div>
    </article>`;
  }

  private renderList() {
    const list = this.filtered();
    return html`
      ${this.prefs['extensions.webStore'] !== false ? html`<p class="store">Find extensions and themes in the <button class="link" @click=${this.openStore}>Chrome Web Store</button></p>` : nothing}
      <div class="bar"><h2>All extensions</h2><label for="pin">Pin new extensions to toolbar</label>
        <kite-switch id="pin" label="Pin new extensions to toolbar" ?checked=${this.prefs['extensions.pinNew'] !== false} @change=${(e: CustomEvent) => bridge().setPref('extensions.pinNew', e.detail)}></kite-switch></div>
      ${list.length ? html`<div class="grid">${list.map((x) => this.renderCard(x))}</div>`
        : html`<div class="empty">${this.items.length ? `No extensions match “${this.query}”.` : 'You haven’t added any extensions yet.'}</div>`}`;
  }

  private renderDetails(id: string) {
    const ext = this.items.find((x) => x.id === id);
    if (!ext) return html`<button class="pill back" @click=${() => this.go('')}><kite-icon name="chevron-right" size="16"></kite-icon>All extensions</button><div class="empty">This extension isn’t installed any more.</div>`;
    const access: Array<{ value: SiteAccess; label: string; description: string }> = [
      { value: 'click', label: 'When you click it', description: 'It can only read a page after you click its icon.' },
      { value: 'specific', label: 'On specific sites', description: 'Only on the sites you list here.' },
      { value: 'all', label: 'On all sites', description: 'It can read and change every page you visit.' },
    ];
    const addSite = () => {
      const site = this.newSite.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      if (!site || ext.sites.includes(site)) return;
      this.patch(ext, { sites: [...ext.sites, site] });
      this.newSite = '';
    };
    return html`<button class="pill back" @click=${() => this.go('')}><kite-icon name="chevron-right" size="16"></kite-icon>All extensions</button>
      <section class="panel ${ext.enabled ? '' : 'off'}">
        <div class="hero">${this.tile(ext, true)}<div style="flex:1"><h2>${ext.name}</h2><div class="version">Version ${ext.version} · ${formatBytes(ext.sizeBytes)}</div></div>
          <kite-switch label="Turn ${ext.name} on or off" ?checked=${ext.enabled} @change=${(e: CustomEvent) => this.patch(ext, { enabled: e.detail })}></kite-switch></div>
        <div class="row stack"><div class="label"><strong>Description</strong><span>${ext.description || 'No description.'}</span></div></div>
        <div class="row stack"><div class="label"><strong>Permissions</strong><span>What this extension is allowed to do.</span></div>
          ${ext.permissions.length || ext.hosts.length ? html`<ul class="perms">${ext.permissions.map((p) => html`<li>${PERMISSION_TEXT[p] ?? p}</li>`)}${ext.hosts.length ? html`<li>Read and change data on ${ext.hosts.includes('<all_urls>') ? 'all sites' : ext.hosts.join(', ')}</li>` : nothing}</ul>` : html`<span class="version">No special permissions.</span>`}</div>
        <div class="row stack"><div class="label"><strong>Site access</strong><span>Choose where it can read and change pages.</span></div>
          <kite-radio-group label="Site access" .options=${access} value=${ext.siteAccess} @change=${(e: CustomEvent) => this.patch(ext, { siteAccess: e.detail })}></kite-radio-group>
          ${ext.siteAccess === 'specific' ? html`<div class="sites">${ext.sites.map((s) => html`<span class="site">${s}<button class="icon-btn" style="width:24px;height:24px" aria-label="Remove ${s}" @click=${() => this.patch(ext, { sites: ext.sites.filter((x) => x !== s) })}><kite-icon name="close" size="14"></kite-icon></button></span>`)}</div>
            <div class="add"><input class="text" placeholder="example.com" aria-label="Add a site" .value=${this.newSite} @input=${(e: Event) => (this.newSite = (e.target as HTMLInputElement).value)} @keydown=${(e: KeyboardEvent) => e.key === 'Enter' && addSite()} /><kite-button @click=${addSite}>Add site</kite-button></div>` : nothing}
        </div>
        <div class="row"><div class="label"><strong>Pin to toolbar</strong><span>Show its button next to the address bar.</span></div>
          <kite-switch label="Pin to toolbar" ?checked=${ext.pinned} @change=${(e: CustomEvent) => this.patch(ext, { pinned: e.detail })}></kite-switch></div>
        <div class="row"><div class="label"><strong>Allow in private windows</strong><span>Kite can’t stop extensions from remembering what you do in private windows.</span></div>
          <kite-switch label="Allow in private windows" ?checked=${ext.allowPrivate} @change=${(e: CustomEvent) => this.patch(ext, { allowPrivate: e.detail })}></kite-switch></div>
        <div class="row"><div class="label"><strong>Allow access to file URLs</strong><span>Let it read files you open from your computer.</span></div>
          <kite-switch label="Allow access to file URLs" ?checked=${ext.allowFileUrls} @change=${(e: CustomEvent) => this.patch(ext, { allowFileUrls: e.detail })}></kite-switch></div>
        ${ext.commands.length ? html`<div class="row"><div class="label"><strong>Keyboard shortcuts</strong><span>${ext.commands.filter((c) => c.shortcut).map((c) => c.shortcut).join(', ') || 'None set'}</span></div><kite-button tone="ghost" @click=${() => this.go('shortcuts')}>Edit</kite-button></div>` : nothing}
        <div class="row"><div class="label"><strong>Source</strong><span>${ext.source === 'store' ? 'Chrome Web Store' : html`Unpacked extension from <code>${ext.folder}</code>`}</span></div>
          ${ext.source === 'store' ? html`<kite-button tone="ghost" @click=${this.openStore}>View in store</kite-button>` : nothing}</div>
        ${this.devMode ? html`<div class="row"><div class="label"><strong>ID</strong><span><code>${ext.id}</code></span></div></div>` : nothing}
        <div class="row"><div class="label"><strong>Remove extension</strong><span>Removes it and its data from this device.</span></div><kite-button tone="danger" @click=${() => (this.confirm = ext)}>Remove</kite-button></div>
      </section>`;
  }

  private setShortcut(ext: Extension, cmd: ExtensionCommand, patch: Partial<ExtensionCommand>) {
    this.patch(ext, { commands: ext.commands.map((c) => (c.id === cmd.id ? { ...c, ...patch } : c)) });
  }

  private record(e: KeyboardEvent, ext: Extension, cmd: ExtensionCommand) {
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') { this.recording = ''; return; }
    if (e.key === 'Backspace' || e.key === 'Delete') { this.setShortcut(ext, cmd, { shortcut: '' }); this.recording = ''; return; }
    const combo = shortcutFrom(e);
    if (!combo) return;
    const taken = this.items.flatMap((x) => x.commands.map((c) => ({ x, c }))).find(({ x, c }) => c.shortcut === combo && !(x.id === ext.id && c.id === cmd.id));
    if (taken) { this.notify(`${combo} is already used by ${taken.x.name}`); return; }
    this.setShortcut(ext, cmd, { shortcut: combo });
    this.recording = '';
  }

  private renderShortcuts() {
    const withCommands = this.filtered().filter((x) => x.commands.length);
    const scope = [{ value: 'kite', label: 'In Kite' }, { value: 'global', label: 'Everywhere' }];
    return html`<div class="bar"><h2>Keyboard shortcuts</h2></div>
      ${withCommands.length ? withCommands.map((ext) => html`<section class="panel" style="margin-bottom:14px">
        <div class="hero" style="padding:16px 24px">${this.tile(ext)}<h2 style="font-size:16px">${ext.name}</h2></div>
        ${ext.commands.map((cmd) => {
          const id = `${ext.id}:${cmd.id}`;
          const recording = this.recording === id;
          return html`<div class="row"><div class="label"><strong>${cmd.description}</strong></div>
            <button class="key ${recording ? 'recording' : cmd.shortcut ? '' : 'unset'}" aria-label="Shortcut for ${cmd.description}"
              @click=${() => (this.recording = recording ? '' : id)} @blur=${() => { if (this.recording === id) this.recording = ''; }}
              @keydown=${(e: KeyboardEvent) => recording && this.record(e, ext, cmd)}>${recording ? 'Press keys…' : cmd.shortcut || 'Not set'}</button>
            <kite-select label="Where it works" .options=${scope} value=${cmd.global ? 'global' : 'kite'} @change=${(e: CustomEvent) => this.setShortcut(ext, cmd, { global: e.detail === 'global' })}></kite-select>
          </div>`;
        })}
      </section>`) : html`<div class="empty">None of your extensions have keyboard shortcuts.</div>`}
      <p class="version" style="margin-top:14px">Click a shortcut, then press the keys. Use Ctrl or Alt in it. Backspace clears it, Esc cancels.</p>`;
  }

  private renderConfirm(ext: Extension) {
    return html`<div class="scrim" @click=${() => (this.confirm = null)} @keydown=${(e: KeyboardEvent) => e.key === 'Escape' && (this.confirm = null)}>
      <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="rm-title" @click=${(e: Event) => e.stopPropagation()}>
        <h2 id="rm-title">Remove “${ext.name}”?</h2>
        <p>It’s removed from Kite, along with anything it saved on this device.</p>
        <div class="actions"><kite-button tone="ghost" @click=${() => (this.confirm = null)}>Cancel</kite-button><kite-button tone="primary" @click=${() => this.uninstall(ext)}>Remove</kite-button></div>
      </div></div>`;
  }

  private renderPack() {
    const p = this.packing!;
    const pick = (id: string) => (this.renderRoot.querySelector(id) as HTMLInputElement).click();
    return html`<div class="scrim" @click=${() => (this.packing = null)}>
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="pack-title" @click=${(e: Event) => e.stopPropagation()}>
        <h2 id="pack-title">Pack extension</h2>
        ${p.done ? html`<p>Kite writes <code>${p.folder}.crx</code> and, the first time, a private key <code>${p.folder}.pem</code> next to the folder. Keep the key safe: you need it to publish updates.</p>
          <div class="actions"><kite-button tone="primary" @click=${() => (this.packing = null)}>Done</kite-button></div>`
        : html`<p>Bundle a folder into a .crx file you can share.</p>
          <div class="field">Extension folder<div class="picker"><span>${p.folder || 'No folder chosen'}</span><kite-button @click=${() => pick('#pack-folder')}>Choose</kite-button></div></div>
          <div class="field">Private key file (optional)<div class="picker"><span>${p.key || 'A new key will be made'}</span><kite-button @click=${() => pick('#pack-key')}>Choose</kite-button></div></div>
          <div class="actions"><kite-button tone="ghost" @click=${() => (this.packing = null)}>Cancel</kite-button><kite-button tone="primary" ?disabled=${!p.folder} @click=${() => (this.packing = { ...p, done: true })}>Pack extension</kite-button></div>`}
        <input id="pack-folder" type="file" webkitdirectory @change=${(e: Event) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) this.packing = { ...p, folder: (f.webkitRelativePath || f.name).split('/')[0] }; }} />
        <input id="pack-key" type="file" accept=".pem" @change=${(e: Event) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) this.packing = { ...p, key: f.name }; }} />
      </div></div>`;
  }

  render() {
    const v = this.view;
    return html`
      <header>
        <h1><kite-icon name="extensions" size="28"></kite-icon>Extensions</h1>
        <label class="search"><kite-icon name="search" size="18"></kite-icon>
          <input type="search" placeholder="Search extensions" aria-label="Search extensions" .value=${this.query} @input=${(e: Event) => (this.query = (e.target as HTMLInputElement).value)} />
          ${this.query ? html`<button class="clear" aria-label="Clear search" @click=${() => (this.query = '')}><kite-icon name="close" size="14"></kite-icon></button>` : nothing}
        </label>
        <div class="dev"><label for="dev">Developer mode</label><kite-switch id="dev" label="Developer mode" ?checked=${this.devMode} @change=${(e: CustomEvent) => bridge().setPref('extensions.devMode', e.detail)}></kite-switch></div>
      </header>
      ${this.devMode ? html`<div class="devbar" role="toolbar" aria-label="Developer tools">
        <kite-button icon="plus" @click=${this.pickUnpacked}>Load unpacked</kite-button>
        <kite-button icon="copy" @click=${() => (this.packing = { folder: '', key: '', done: false })}>Pack extension</kite-button>
        <kite-button icon="reload" @click=${this.checkUpdates}>Update</kite-button>
      </div>` : nothing}
      <input id="unpacked" type="file" webkitdirectory @change=${this.onUnpacked} />
      <div class="layout">
        <nav aria-label="Extensions">
          <a href="#" aria-current=${v.name !== 'shortcuts' ? 'page' : 'false'}>My extensions</a>
          <a href="#shortcuts" aria-current=${v.name === 'shortcuts' ? 'page' : 'false'}>Keyboard shortcuts</a>
          ${this.prefs['extensions.webStore'] !== false ? html`<p>Discover more extensions and themes in the <button class="link" @click=${this.openStore}>Chrome Web Store</button></p>` : nothing}
        </nav>
        <main>${v.name === 'details' ? this.renderDetails(v.id) : v.name === 'shortcuts' ? this.renderShortcuts() : this.renderList()}</main>
      </div>
      ${this.confirm ? this.renderConfirm(this.confirm) : nothing}
      ${this.packing ? this.renderPack() : nothing}
      ${this.toast ? html`<div class="toast" role="status">${this.toast}</div>` : nothing}`;
  }
}

customElements.define('kite-extensions', ExtensionsApp);
