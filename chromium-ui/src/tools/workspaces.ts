import { css, nothing } from 'lit';
import { html, t } from '../lib/i18n';
import { GROUP_COLORS, type GroupColor } from '../browser/model';
import { WorkspacesPanel } from '../browser/workspaces';
import { sendWithPromise } from '../lib/native-prefs';
import { closePage, inPageWindow } from '../lib/page-window';
import { KitePage, pageStyles } from './page';

interface Space { id: string; name: string; color: GroupColor; icon: string; count: number; elsewhere: boolean }
interface Spaces { available: boolean; current?: string; items: Space[] }

const ICONS = ['home', 'browser', 'reader', 'sparkle', 'cloud', 'stars', 'camera', 'globe'];

class WorkspacesPage extends KitePage {
  static properties = { spaces: { state: true }, editing: { state: true }, problem: { state: true }, busy: { state: true }, deleting: { state: true } };
  static styles = [pageStyles, css`
    .spaces { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; margin-top: 26px; }
    .space { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 14px; width: 100%; padding: 18px; border-radius: 22px; cursor: pointer; background: var(--kite-theme-bg-surface); box-shadow: 0 0 0 1px var(--kite-theme-border-subtle), 0 18px 44px -34px var(--kite-theme-shadow-color); transition: transform var(--kite-motion-duration-fast) var(--kite-motion-easing-standard); }
    .space:hover:not([disabled]) { transform: translateY(-2px); }
    .space[aria-current='true'] { box-shadow: 0 0 0 2px var(--c); cursor: default; }
    .space[disabled] { opacity: 0.6; cursor: default; }
    .space:focus-visible, .swatch:focus-visible, .pick:focus-visible { outline: 2px solid var(--kite-ui-focus); outline-offset: 3px; }
    .orb { display: grid; place-items: center; flex: none; width: 44px; height: 44px; border-radius: 14px; color: #fff; background: linear-gradient(160deg, color-mix(in srgb, var(--c) 78%, #fff), var(--c)); }
    strong { display: block; font: 600 16px/1.3 var(--kite-font-family-ui); overflow-wrap: anywhere; }
    .tools { display: flex; justify-content: flex-end; gap: 4px; margin-top: 6px; }
    .picks { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
    .swatch { all: unset; width: 26px; height: 26px; border-radius: 50%; cursor: pointer; }
    .swatch[aria-pressed='true'] { box-shadow: 0 0 0 3px var(--kite-theme-bg-surface), 0 0 0 5px var(--kite-theme-text-primary); }
    .pick { all: unset; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 11px; cursor: pointer; color: var(--kite-theme-text-secondary); }
    .pick[aria-pressed='true'] { background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-accent-default); }
    .end { display: flex; gap: 10px; margin-top: 18px; }
    .new { margin-top: 22px; }
    @media (pointer: coarse) { .swatch { width: 36px; height: 36px; } .pick { width: 44px; height: 44px; } }
  `];
  spaces: Spaces | null = null;
  editing: Space | null = null;
  problem = '';
  busy = false;
  deleting = '';

  connectedCallback() {
    this.send('kiteGetWorkspaces');
    return super.connectedCallback();
  }

  private async send(message: string, ...args: unknown[]) {
    try { this.spaces = await sendWithPromise<Spaces>(message, ...args); this.problem = ''; return true; }
    catch { this.problem = 'Kite couldn’t do that. The workspace may be open in another window.'; return false; }
  }

  protected async open(space: Space) {
    if (this.busy || space.id === this.spaces?.current) return;
    this.busy = true;
    try {
      await sendWithPromise('kiteSwitchWorkspace', space.id);
      if (inPageWindow) closePage();
    }
    catch { this.problem = 'Kite couldn’t open that workspace. It may be open in another window.'; this.busy = false; }
  }

  protected erase(space: Space) {
    if (this.deleting !== space.id) { this.deleting = space.id; return; }
    this.deleting = '';
    this.send('kiteRemoveWorkspace', space.id);
  }

  protected create() {
    const used = new Set(this.spaces?.items.map((item) => item.color));
    const color = (Object.keys(GROUP_COLORS) as GroupColor[]).find((item) => !used.has(item)) ?? 'sky';
    this.editing = { id: '', name: '', color, icon: 'cloud', count: 0, elsewhere: false };
  }

  protected async save() {
    const { editing } = this;
    if (!editing) return;
    const { id, color, icon } = editing;
    if (await this.send('kiteSaveWorkspace', { id, name: editing.name.trim() || 'New workspace', color, icon })) this.editing = null;
  }

  private renderEditor(space: Space) {
    const change = (patch: Partial<Space>) => { this.editing = { ...space, ...patch }; };
    return html`<section class="card">
      <h2>${space.id ? 'Edit workspace' : 'New workspace'}</h2>
      <form @submit=${(event: Event) => { event.preventDefault(); this.save(); }}><input aria-label="Name" placeholder="Work, travel, reading…" maxlength="30" .value=${space.name} @input=${(event: Event) => change({ name: (event.target as HTMLInputElement).value })} /></form>
      <div class="picks" role="group" aria-label="Colour">${(Object.keys(GROUP_COLORS) as GroupColor[]).map((color) => html`<button class="swatch" aria-label=${color} aria-pressed=${String(space.color === color)} style="background:${GROUP_COLORS[color]}" @click=${() => change({ color })}></button>`)}</div>
      <div class="picks" role="group" aria-label="Icon">${ICONS.map((icon) => html`<button class="pick" aria-label=${icon} aria-pressed=${String(space.icon === icon)} @click=${() => change({ icon })}><kite-icon name=${icon} size="20"></kite-icon></button>`)}</div>
      <div class="end"><kite-button tone="primary" @click=${() => this.save()}>Save</kite-button><kite-button tone="ghost" @click=${() => (this.editing = null)}>Cancel</kite-button></div>
    </section>`;
  }

  render() {
    const { spaces } = this;
    if (!spaces) return html`<h1>Workspaces</h1><p>${this.problem ? 'This page works inside Kite.' : 'Loading…'}</p>`;
    if (!spaces.available) return html`<h1>Workspaces</h1><p>Workspaces aren’t available in private windows.</p>`;
    return html`
      <h1>Workspaces</h1>
      <p>Each one keeps its own tabs. Switching saves the tabs in this window and opens the other set.</p>
      ${this.problem ? html`<p class="warn" role="alert">${this.problem}</p>` : nothing}
      <div class="spaces">${spaces.items.map((space) => {
        const current = space.id === spaces.current;
        return html`<div style="--c:${GROUP_COLORS[space.color] ?? GROUP_COLORS.sky}">
          <button class="space" aria-current=${String(current)} ?disabled=${space.elsewhere || this.busy} @click=${() => this.open(space)}>
            <span class="orb"><kite-icon name=${space.icon} size="22"></kite-icon></span>
            <span class="grow"><strong>${space.name || 'Unnamed'}</strong><p>${current ? 'Open here · ' : space.elsewhere ? 'In another window · ' : ''}${space.count} ${space.count === 1 ? 'tab' : 'tabs'}</p></span>
          </button>
          <div class="tools"><kite-button tone="ghost" @click=${() => (this.editing = space)}>Edit</kite-button>
            ${current || space.elsewhere || spaces.items.length < 2 ? nothing : html`<kite-button tone="ghost" @click=${() => this.erase(space)}>${this.deleting === space.id ? t('Delete {0} saved tabs?', space.count) : 'Delete'}</kite-button>`}</div>
        </div>`;
      })}</div>
      ${this.editing ? this.renderEditor(this.editing) : html`<div class="new"><kite-button tone="secondary" icon="plus" @click=${() => this.create()}>New workspace</kite-button></div>`}`;
  }
}

class WorkspacesPopover extends WorkspacesPage {
  static styles = [...WorkspacesPanel.styles, css`
    .space[disabled] { opacity: 0.6; cursor: default; }
    p { margin: 0 8px 8px; font-size: 13px; line-height: 1.5; color: var(--kite-theme-text-secondary); }
  `];

  private renderForm(space: Space, removable: boolean) {
    const change = (patch: Partial<Space>) => { this.editing = { ...space, ...patch }; };
    return html`<div class="edit">
      <input aria-label="Workspace name" placeholder="Work, travel, reading…" maxlength="30" .value=${space.name} @input=${(event: Event) => change({ name: (event.target as HTMLInputElement).value })} @keydown=${(event: KeyboardEvent) => { if (event.key === 'Enter') this.save(); }} />
      <div class="picks" role="group" aria-label="Colour">${(Object.keys(GROUP_COLORS) as GroupColor[]).map((color) => html`<button class="sw" aria-label=${color} aria-pressed=${String(space.color === color)} style="background:${GROUP_COLORS[color]}" @click=${() => change({ color })}></button>`)}</div>
      <div class="picks" role="group" aria-label="Icon">${ICONS.map((icon) => html`<button class="pick" aria-label=${icon} aria-pressed=${String(space.icon === icon)} @click=${() => change({ icon })}><kite-icon name=${icon} size="18"></kite-icon></button>`)}</div>
      <div class="ends">
        ${removable ? html`<kite-button tone="ghost" @click=${() => this.erase(space)}>${this.deleting === space.id ? t('Delete {0} saved tabs?', space.count) : 'Delete'}</kite-button>` : html`<kite-button tone="ghost" @click=${() => (this.editing = null)}>Cancel</kite-button>`}
        <kite-button tone="primary" @click=${() => this.save()}>Save</kite-button>
      </div>
    </div>`;
  }

  render() {
    const { spaces, editing } = this;
    if (!spaces?.available) return html`<div class="head"><h2>Workspaces</h2><div class="muted">${spaces ? 'Workspaces aren’t available in private windows.' : this.problem}</div></div>`;
    return html`
      <div class="head"><h2>Workspaces</h2><div class="muted">Each one keeps its own tabs and groups.</div></div>
      ${this.problem ? html`<p role="alert">${this.problem}</p>` : nothing}
      ${spaces.items.map((space) => {
        const current = space.id === spaces.current;
        const open = editing?.id === space.id;
        return html`<div class="line">
          <button class="space" aria-current=${String(current)} ?disabled=${space.elsewhere || this.busy} @click=${() => this.open(space)}>
            <span class="orb" style="--c:${GROUP_COLORS[space.color] ?? GROUP_COLORS.sky}"><kite-icon name=${space.icon} size="18"></kite-icon></span>
            <span class="grow">${space.name || 'Unnamed'}<div class="count">${space.elsewhere ? 'In another window · ' : ''}${space.count} ${space.count === 1 ? 'tab' : 'tabs'}</div></span>
            ${current ? html`<kite-icon name="check" size="18"></kite-icon>` : nothing}
          </button>
          <button class="mini" aria-label=${t('Edit {0}', space.name)} aria-expanded=${String(open)} @click=${() => (this.editing = open ? null : space)}><kite-icon name="more" size="16"></kite-icon></button>
        </div>${open && editing ? this.renderForm(editing, !current && !space.elsewhere && spaces.items.length > 1) : nothing}`;
      })}
      ${editing && !editing.id ? this.renderForm(editing, false) : html`<div class="new"><kite-button tone="secondary" icon="plus" @click=${() => this.create()}>New workspace</kite-button></div>`}`;
  }
}

customElements.define('kite-workspaces-page', WorkspacesPage);
customElements.define('kite-workspaces-popover', WorkspacesPopover);
