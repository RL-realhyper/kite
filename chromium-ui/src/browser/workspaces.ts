import { LitElement, css, html, nothing } from 'lit';
import { GROUP_COLORS, type BrowserModel, type GroupColor, type Workspace } from './model';
import { panelBase } from './panels';

const ICONS = ['home', 'browser', 'reader', 'sparkle', 'cloud', 'stars', 'camera', 'globe'];

export class WorkspacesPanel extends LitElement {
  static properties = { model: { attribute: false }, tick: { state: true }, editing: { state: true } };
  model!: BrowserModel;
  tick = 0;
  editing = '';
  private unsubscribe?: () => void;

  static styles = [...panelBase, css`
    :host { width: 320px; padding: 14px; transform-origin: top left; }
    .head { padding: 4px 8px 10px; }
    .line { display: flex; align-items: center; gap: 2px; }
    .space { all: unset; box-sizing: border-box; flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; padding: 9px 10px; border-radius: 14px; cursor: pointer; font: 500 14px/1.25 var(--kite-font-family-ui); }
    .space:hover { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 60%, transparent); }
    .space[aria-current='true'] { background: var(--kite-theme-bg-surface-strong); box-shadow: inset 0 0 0 1px var(--kite-theme-border-luminous), 0 6px 18px -12px var(--kite-theme-shadow-color); }
    .space:focus-visible, .mini:focus-visible, .sw:focus-visible, .pick:focus-visible { outline: 2px solid var(--kite-ui-focus); outline-offset: 2px; }
    .orb { display: grid; place-items: center; flex: none; width: 34px; height: 34px; border-radius: 11px; color: #fff; background: linear-gradient(160deg, color-mix(in srgb, var(--c) 78%, #fff), var(--c)); }
    .count { margin-top: 2px; font-size: 12px; color: var(--kite-theme-text-secondary); }
    .mini, .pick { all: unset; display: grid; place-items: center; flex: none; width: 30px; height: 30px; border-radius: 9px; cursor: pointer; color: var(--kite-theme-text-secondary); }
    .mini:hover, .pick:hover { background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-primary); }
    .pick[aria-pressed='true'] { background: var(--kite-theme-bg-surface-strong); color: var(--kite-theme-accent-default); }
    .edit { display: flex; flex-direction: column; gap: 10px; margin: 4px 0 8px; padding: 12px; border-radius: 14px; background: var(--kite-theme-bg-surface-sunken); }
    input { box-sizing: border-box; width: 100%; height: 36px; padding: 0 12px; border: none; border-radius: 10px; background: var(--kite-theme-bg-surface-strong); color: inherit; font: 500 14px/1.2 var(--kite-font-family-ui); box-shadow: inset 0 0 0 1px var(--kite-theme-border-subtle); }
    .picks { display: flex; flex-wrap: wrap; gap: 8px; }
    .sw { all: unset; width: 22px; height: 22px; border-radius: 50%; cursor: pointer; }
    .sw[aria-pressed='true'] { box-shadow: 0 0 0 2px var(--kite-theme-bg-surface-strong), 0 0 0 4px var(--kite-theme-text-primary); }
    .new { margin-top: 8px; }
    .ends { display: flex; justify-content: space-between; gap: 8px; }
  `];

  connectedCallback() { super.connectedCallback(); this.unsubscribe = this.model.subscribe(() => this.tick++); }
  disconnectedCallback() { super.disconnectedCallback(); this.unsubscribe?.(); }

  private go(id: string) {
    this.model.switchWorkspace(id);
    this.dispatchEvent(new CustomEvent('menu-action', { detail: 'close-panel', bubbles: true, composed: true }));
  }

  private renderEditor(space: Workspace) {
    const update = (patch: Partial<Workspace>) => this.model.updateWorkspace(space.id, patch);
    return html`<div class="edit">
      <input aria-label="Workspace name" .value=${space.name} maxlength="30" @input=${(event: Event) => update({ name: (event.target as HTMLInputElement).value })}
        @keydown=${(event: KeyboardEvent) => { event.stopPropagation(); if (event.key === 'Enter' || event.key === 'Escape') this.editing = ''; }} />
      <div class="picks" role="group" aria-label="Colour">${(Object.keys(GROUP_COLORS) as GroupColor[]).map((color) => html`<button class="sw" aria-label=${color} aria-pressed=${String(space.color === color)} style="background:${GROUP_COLORS[color]}" @click=${() => update({ color })}></button>`)}</div>
      <div class="picks" role="group" aria-label="Icon">${ICONS.map((icon) => html`<button class="pick" aria-label=${icon} aria-pressed=${String(space.icon === icon)} @click=${() => update({ icon })}><kite-icon name=${icon} size="18"></kite-icon></button>`)}</div>
      <div class="ends">
        <kite-button tone="ghost" ?disabled=${this.model.workspaces.length < 2} @click=${() => { this.editing = ''; this.model.removeWorkspace(space.id); }}>Delete</kite-button>
        <kite-button tone="primary" @click=${() => (this.editing = '')}>Done</kite-button>
      </div>
    </div>`;
  }

  render() {
    return html`<div>
      <div class="head"><h2>Workspaces</h2><div class="muted">Each one keeps its own tabs and groups.</div></div>
      ${this.model.workspaces.map((space, index) => {
        const current = space.id === this.model.workspaceId;
        const count = this.model.workspaceTabCount(space.id);
        return html`<div class="line">
          <button class="space" aria-current=${String(current)} @click=${() => this.go(space.id)} title=${index < 9 ? `Ctrl Alt ${index + 1}` : ''}>
            <span class="orb" style="--c:${GROUP_COLORS[space.color]}"><kite-icon name=${space.icon} size="18"></kite-icon></span>
            <span class="grow">${space.name || 'Unnamed'}<div class="count">${count} ${count === 1 ? 'tab' : 'tabs'}</div></span>
            ${current ? html`<kite-icon name="check" size="18"></kite-icon>` : nothing}
          </button>
          <button class="mini" aria-label="Edit ${space.name}" aria-expanded=${String(this.editing === space.id)} @click=${() => (this.editing = this.editing === space.id ? '' : space.id)}><kite-icon name="more" size="16"></kite-icon></button>
        </div>${this.editing === space.id ? this.renderEditor(space) : nothing}`;
      })}
      <div class="new"><kite-button tone="secondary" icon="plus" @click=${() => { this.editing = this.model.addWorkspace('New workspace').id; }}>New workspace</kite-button></div>
    </div>`;
  }
}

customElements.define('kite-workspaces-panel', WorkspacesPanel);
