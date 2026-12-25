import { css, nothing } from 'lit';
import { html, phrase, t } from '../lib/i18n';
import { GROUP_COLORS, type GroupColor } from '../browser/model';
import { addNativeListener, sendMessage, sendWithPromise } from '../lib/native-prefs';
import { closePage, inPageWindow } from '../lib/page-window';
import { KitePage, pageStyles } from './page';

interface Container { id: string; name: string; color: GroupColor }
interface Containers { available: boolean; current: string; site: string; items: Container[] }

class ContainersPage extends KitePage {
  static properties = { state: { state: true }, editing: { state: true }, deleting: { state: true }, problem: { state: true } };
  static styles = [pageStyles, css`
    .boxes { display: flex; flex-direction: column; gap: 10px; margin-top: 18px; }
    .item { padding: 14px 16px; border-radius: 20px; background: var(--kite-theme-bg-surface); box-shadow: 0 0 0 1px var(--kite-theme-border-subtle); }
    .item.here { box-shadow: 0 0 0 2px var(--c); }
    .dot { flex: none; width: 14px; height: 14px; border-radius: 50%; background: var(--c); }
    strong { font: 600 15.5px/1.3 var(--kite-font-family-ui); overflow-wrap: anywhere; }
    .tools { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px; margin-top: 8px; }
    .picks { display: flex; gap: 10px; margin-top: 14px; }
    .swatch { all: unset; width: 26px; height: 26px; border-radius: 50%; cursor: pointer; }
    .swatch[aria-pressed='true'] { box-shadow: 0 0 0 3px var(--kite-theme-bg-surface), 0 0 0 5px var(--kite-theme-text-primary); }
    .swatch:focus-visible { outline: 2px solid var(--kite-ui-focus); outline-offset: 3px; }
    .end { display: flex; gap: 10px; margin-top: 18px; }
    .new, .fine { margin-top: 18px; }
    .fine { font-size: 13px; }
  `];
  state: Containers | null = null;
  editing: Container | null = null;
  deleting = '';
  problem = '';
  private stopListening?: () => void;

  connectedCallback() {
    this.stopListening = addNativeListener('kite-panel-changed', () => { if (!this.editing) this.send('kiteGetContainers'); });
    this.send('kiteGetContainers');
    return super.connectedCallback();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stopListening?.();
  }

  private async send(message: string, ...args: unknown[]) {
    try { this.state = await sendWithPromise<Containers>(message, ...args); this.problem = ''; return true; }
    catch { this.problem = 'Kite couldn’t save that. Try again.'; return false; }
  }

  private async save(event: Event) {
    event.preventDefault();
    const { editing } = this;
    if (editing?.name.trim() && await this.send('kiteSaveContainer', editing.id, editing.name.trim(), editing.color)) this.editing = null;
  }

  private openHere(id: string) {
    sendMessage('kiteOpenContainer', id, '');
    if (inPageWindow) closePage();
  }

  private erase(id: string) {
    if (this.deleting !== id) { this.deleting = id; return; }
    this.deleting = '';
    this.send('kiteRemoveContainer', id);
  }

  private renderEditor(container: Container) {
    const change = (patch: Partial<Container>) => { this.editing = { ...container, ...patch }; };
    return html`<section class="card">
      <h2>${container.id ? 'Edit container' : 'New container'}</h2>
      <form @submit=${this.save}><input aria-label="Name" placeholder="Banking, work, travel…" maxlength="30" .value=${container.name} @input=${(event: Event) => change({ name: (event.target as HTMLInputElement).value })} /></form>
      <div class="picks" role="group" aria-label="Colour">${(Object.keys(GROUP_COLORS) as GroupColor[]).map((color) => html`<button class="swatch" aria-label=${color} aria-pressed=${String(container.color === color)} style="background:${GROUP_COLORS[color]}" @click=${() => change({ color })}></button>`)}</div>
      <div class="end"><kite-button tone="primary" ?disabled=${!container.name.trim()} @click=${this.save}>Save</kite-button><kite-button tone="ghost" @click=${() => (this.editing = null)}>Cancel</kite-button></div>
    </section>`;
  }

  render() {
    const { state } = this;
    if (!state) return html`<h1>Containers</h1><p>${this.problem || 'Loading…'}</p>`;
    if (!state.available) return html`<h1>Containers</h1><p>Containers aren’t available in private windows.</p>`;
    return html`
      <h1>Containers</h1>
      <p>Each container has its own cookies and sign-ins, so you can use two accounts on one site, or keep your bank apart from everything else.</p>
      ${this.problem ? html`<p class="warn" role="alert">${this.problem}</p>` : nothing}
      <div class="boxes">${state.items.map((item) => html`<div class="item ${item.id === state.current ? 'here' : ''}" style="--c:${GROUP_COLORS[item.color] ?? GROUP_COLORS.slate}">
        <div class="row"><span class="dot"></span><div class="grow"><strong>${item.name}</strong>${item.id === state.current ? html`<p>This tab is in it</p>` : nothing}</div>
          ${state.site && item.id !== state.current ? html`<kite-button tone="secondary" @click=${() => this.openHere(item.id)}>Open here</kite-button>` : nothing}</div>
        <div class="tools"><kite-button tone="ghost" @click=${() => (this.editing = item)}>Edit</kite-button><kite-button tone="ghost" @click=${() => this.erase(item.id)}>${this.deleting === item.id ? 'Delete with all its data?' : 'Delete'}</kite-button></div>
      </div>`)}</div>
      ${this.editing ? this.renderEditor(this.editing) : html`<div class="new"><kite-button tone="secondary" icon="plus" @click=${() => (this.editing = { id: '', name: '', color: 'sky' })}>New container</kite-button></div>`}
      <p class="fine">${state.site ? phrase('“Open here” opens {0} again in that container.', state.site) : t('Open a website first, then choose a container for it.')}</p>`;
  }
}

customElements.define('kite-containers-page', ContainersPage);
