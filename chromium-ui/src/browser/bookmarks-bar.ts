import { LitElement, css, html, nothing, type TemplateResult } from 'lit';
import { focusRing } from '../components/controls';
import { ROOT_ID, type BookmarkFolder, type BookmarkNode, type BookmarkStore } from '../lib/bookmarks';

interface MenuAt { id: string; x: number; y: number }
interface DropAt { folder: string; before?: string; into?: boolean }

const DRAG_TYPE = 'application/x-kite-bookmark';
const OVERFLOW = 'overflow';

export class BookmarksBar extends LitElement {
  static properties = { store: { attribute: false }, tick: { state: true }, path: { state: true }, menu: { state: true }, renaming: { state: true }, fits: { state: true }, drop: { state: true } };
  store!: BookmarkStore;
  tick = 0;
  path: string[] = [];
  menu: MenuAt | null = null;
  renaming = '';
  fits = 99;
  drop: DropAt | null = null;
  private widths = new Map<string, number>();
  private unsubscribe?: () => void;
  private observer?: ResizeObserver;
  private openTimer = 0;

  static styles = [focusRing, css`
    :host { display: block; position: relative; padding: 0 12px 8px; font-family: var(--kite-font-family-ui); color: var(--kite-theme-text-primary); }
    .bar { display: flex; align-items: center; gap: 2px; min-width: 0; }
    .spot { position: relative; flex: none; }
    .item { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px; height: 30px; max-width: 180px; padding: 0 10px; border-radius: 10px; cursor: pointer; font: 500 13px/1.2 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); white-space: nowrap; }
    .item:hover, .item[aria-expanded='true'] { background: var(--kite-theme-bg-surface); color: var(--kite-theme-text-primary); }
    .item:focus-visible { outline: 2px solid var(--kite-ui-focus); outline-offset: -2px; }
    .item kite-icon { flex: none; color: var(--kite-theme-accent-default); }
    .label { overflow: hidden; text-overflow: ellipsis; }
    .into > .item { box-shadow: inset 0 0 0 2px var(--kite-ui-accent); }
    .before::before { content: ''; position: absolute; z-index: 2; left: -2px; top: 4px; bottom: 4px; width: 2px; border-radius: 2px; background: var(--kite-ui-accent); }
    .pop .before::before { left: 8px; right: 8px; top: -1px; bottom: auto; width: auto; height: 2px; }
    .pop { position: absolute; z-index: 45; top: calc(100% + 6px); left: 0; display: flex; flex-direction: column; gap: 1px; min-width: 220px; max-width: 300px; padding: 6px; border-radius: 18px; transform-origin: top left; animation: open 220ms var(--kite-motion-easing-emphasized);
      box-shadow: inset 0 0 0 1px var(--kite-theme-border-luminous), 0 20px 48px -18px rgb(7 11 28 / 0.45); }
    .pop::before { content: ''; position: absolute; inset: 0; z-index: -1; border-radius: inherit; background: var(--kite-glass-sheen), var(--kite-glass-bg); -webkit-backdrop-filter: var(--kite-glass-filter); backdrop-filter: var(--kite-glass-filter); }
    @keyframes open { from { opacity: 0; transform: scale(0.94); } }
    .pop .pop { top: -6px; left: calc(100% + 4px); }
    .pop.left { left: auto; right: 0; transform-origin: top right; }
    .pop .pop.left { left: auto; right: calc(100% + 4px); }
    .pop .item { width: 100%; max-width: none; height: 34px; color: var(--kite-theme-text-primary); }
    .pop .item:hover, .pop .item[aria-expanded='true'] { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 70%, transparent); }
    .pop .more { margin-left: auto; color: var(--kite-theme-text-secondary); }
    .end { margin-left: auto; }
    .empty { padding: 8px 12px; font-size: 13px; color: var(--kite-theme-text-secondary); }
    hr { width: calc(100% - 20px); margin: 4px 10px; border: none; border-top: 1px solid var(--kite-theme-border-subtle); }
    .context { position: fixed; min-width: 210px; }
    input { box-sizing: border-box; width: 150px; height: 28px; padding: 0 10px; border: none; border-radius: 9px; outline: none; background: var(--kite-theme-bg-surface-strong); color: inherit; font: 500 13px/1.2 var(--kite-font-family-ui); box-shadow: inset 0 0 0 1px var(--kite-ui-accent); }
    :host-context([data-motion='off']) .pop, :host-context([data-motion='reduced']) .pop { animation: none; }
  `];

  connectedCallback() {
    super.connectedCallback();
    this.unsubscribe = this.store.subscribe(() => { this.widths.clear(); this.fits = 99; this.tick++; });
    addEventListener('pointerdown', this.onOutside);
    addEventListener('blur', this.closeAll);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.unsubscribe?.();
    this.observer?.disconnect();
    clearTimeout(this.openTimer);
    removeEventListener('pointerdown', this.onOutside);
    removeEventListener('blur', this.closeAll);
  }

  firstUpdated() {
    this.observer = new ResizeObserver(() => this.measure());
    this.observer.observe(this);
  }

  protected updated(changed: Map<string, unknown>) {
    this.measure();
    if (changed.has('renaming') && this.renaming) this.renderRoot.querySelector('input')?.select();
    this.renderRoot.querySelectorAll<HTMLElement>('.pop:not(.context)').forEach((pop) => {
      pop.classList.remove('left');
      if (pop.getBoundingClientRect().right > innerWidth - 8) pop.classList.add('left');
    });
  }

  private measure() {
    this.renderRoot.querySelectorAll<HTMLElement>('.bar > .spot[data-id]').forEach((spot) => this.widths.set(spot.dataset.id!, spot.offsetWidth));
    const room = this.clientWidth - 24;
    let used = 0;
    let count = 0;
    const { children } = this.store.root;
    for (const [index, node] of children.entries()) {
      used += (this.widths.get(node.id) ?? 120) + 2;
      if (used > room - (index < children.length - 1 ? 40 : 0)) break;
      count++;
    }
    if (count !== this.fits) this.fits = count;
  }

  private onOutside = (event: PointerEvent) => {
    if (!event.composedPath().includes(this)) this.closeAll();
    else if (this.menu && !event.composedPath().some((node) => node instanceof HTMLElement && node.classList.contains('context'))) this.menu = null;
  };

  private closeAll = () => { this.path = []; this.menu = null; };

  private visit(url: string, background: boolean) {
    this.dispatchEvent(new CustomEvent('bookmark-open', { detail: { url, background }, bubbles: true, composed: true }));
    if (!background) this.closeAll();
  }

  private hover(parents: string[], node: BookmarkNode) {
    if (!this.path.length) return;
    clearTimeout(this.openTimer);
    this.openTimer = window.setTimeout(() => { this.path = node.kind === 'folder' ? [...parents, node.id] : parents; }, 130);
  }

  private onDragOver(event: DragEvent, folder: string, node: BookmarkNode) {
    if (!event.dataTransfer?.types.includes(DRAG_TYPE)) return;
    event.preventDefault();
    event.stopPropagation();
    this.drop = node.kind === 'folder' ? { folder: node.id, into: true } : { folder, before: node.id };
  }

  private onDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    const id = event.dataTransfer?.getData(DRAG_TYPE);
    if (id && this.drop) this.store.move(id, this.drop.folder, this.drop.before);
    this.drop = null;
  }

  private onKey(event: KeyboardEvent, parents: string[], node: BookmarkNode) {
    const inBar = parents.length === 0;
    const spot = (event.currentTarget as HTMLElement).closest('.spot') as HTMLElement;
    const focusIn = (element: Element | null | undefined) => (element?.querySelector(':scope > .item') as HTMLElement | null)?.focus();
    const { key } = event;
    if (key === (inBar ? 'ArrowRight' : 'ArrowDown')) focusIn(spot.nextElementSibling);
    else if (key === (inBar ? 'ArrowLeft' : 'ArrowUp')) focusIn(spot.previousElementSibling);
    else if (node.kind === 'folder' && key === (inBar ? 'ArrowDown' : 'ArrowRight')) {
      this.path = [...parents, node.id];
      this.updateComplete.then(() => (spot.querySelector('.pop .item') as HTMLElement | null)?.focus());
    } else if (!inBar && (key === 'ArrowLeft' || key === 'Escape')) {
      this.path = parents.slice(0, -1);
      focusIn(spot.parentElement?.closest('.spot'));
    } else if (key === 'F2') this.renaming = node.id;
    else if (key === 'Delete') this.store.remove(node.id);
    else return;
    event.preventDefault();
    event.stopPropagation();
  }

  private renderNode(node: BookmarkNode, parents: string[], folder: string, top: boolean): TemplateResult {
    const opened = node.kind === 'folder' && this.path.slice(0, parents.length + 1).join('/') === [...parents, node.id].join('/');
    const into = this.drop?.into && this.drop.folder === node.id;
    const before = !this.drop?.into && this.drop?.before === node.id;
    if (this.renaming === node.id) {
      const finish = (event: Event) => { const { value } = event.target as HTMLInputElement; this.renaming = ''; this.store.rename(node.id, value); };
      return html`<div class="spot" data-id=${top ? node.id : nothing}><input aria-label="Name" .value=${node.title} @blur=${finish}
        @keydown=${(event: KeyboardEvent) => { event.stopPropagation(); if (event.key === 'Enter') (event.target as HTMLInputElement).blur(); else if (event.key === 'Escape') { (event.target as HTMLInputElement).value = node.title; (event.target as HTMLInputElement).blur(); } }} /></div>`;
    }
    const folderKind = node.kind === 'folder';
    return html`<div class="spot ${into ? 'into' : ''} ${before ? 'before' : ''}" data-id=${top ? node.id : nothing}
      @dragover=${(event: DragEvent) => this.onDragOver(event, folder, node)} @drop=${this.onDrop} @pointerenter=${() => this.hover(parents, node)}>
      <button class="item" draggable="true" aria-haspopup=${folderKind ? 'menu' : nothing} aria-expanded=${folderKind ? String(opened) : nothing} title=${node.kind === 'link' ? `${node.title}\n${node.url}` : node.title}
        @dragstart=${(event: DragEvent) => { event.stopPropagation(); event.dataTransfer?.setData(DRAG_TYPE, node.id); if (node.kind === 'link') event.dataTransfer?.setData('text/uri-list', node.url); }}
        @dragend=${() => (this.drop = null)} @keydown=${(event: KeyboardEvent) => this.onKey(event, parents, node)}
        @contextmenu=${(event: MouseEvent) => { event.preventDefault(); event.stopPropagation(); this.menu = { id: node.id, x: Math.min(event.clientX, innerWidth - 230), y: Math.min(event.clientY, innerHeight - 230) }; }}
        @auxclick=${(event: MouseEvent) => { if (event.button === 1 && node.kind === 'link') this.visit(node.url, true); }}
        @click=${(event: MouseEvent) => { if (node.kind === 'link') this.visit(node.url, event.ctrlKey || event.metaKey); else this.path = opened ? parents : [...parents, node.id]; }}>
        <kite-icon name=${folderKind ? 'folder' : 'globe'} size="15"></kite-icon><span class="label">${node.title}</span>
        ${folderKind && !top ? html`<kite-icon class="more" name="chevron-right" size="14"></kite-icon>` : nothing}
      </button>
      ${opened ? this.renderFolder(node as BookmarkFolder, [...parents, node.id]) : nothing}
    </div>`;
  }

  private renderFolder(folder: BookmarkFolder, parents: string[]): TemplateResult {
    return html`<div class="pop" role="menu" aria-label=${folder.title}>
      ${folder.children.length ? folder.children.map((node) => this.renderNode(node, parents, folder.id, false)) : html`<div class="empty">This folder is empty. Drag bookmarks here.</div>`}
    </div>`;
  }

  private renderMenu() {
    const found = this.menu && this.store.find(this.menu.id);
    if (!this.menu || !found) return nothing;
    const { node } = found;
    const action = (icon: string, label: string, act: () => void) => html`<button class="item" role="menuitem" @click=${() => { this.menu = null; act(); }}><kite-icon name=${icon} size="16"></kite-icon><span class="label">${label}</span></button>`;
    const folderId = node.kind === 'folder' ? node.id : found.parent?.id ?? ROOT_ID;
    const links = node.kind === 'folder' ? this.store.links(node) : [];
    const addFolder = () => {
      const made = this.store.addFolder('New folder', folderId);
      if (!made) return;
      if (node.kind === 'folder' && !this.path.includes(node.id)) this.path = [...this.store.pathTo(node.id), node.id];
      this.renaming = made.id;
    };
    return html`<div class="pop context" role="menu" style="left:${this.menu.x}px;top:${this.menu.y}px">
      ${node.kind === 'link' ? action('tab-new', 'Open in new tab', () => this.visit(node.url, true)) : action('tab-new', `Open all (${Math.min(links.length, 20)})`, () => links.slice(0, 20).forEach((item) => this.visit(item.url, true)))}
      <hr />
      ${action('folder', node.kind === 'folder' ? 'New folder inside' : 'New folder here', addFolder)}
      ${action('sparkle', 'Rename', () => (this.renaming = node.id))}
      ${action('trash', links.length ? `Delete folder and ${links.length} inside` : 'Delete', () => this.store.remove(node.id))}
    </div>`;
  }

  render() {
    const { children } = this.store.root;
    const hidden = children.slice(this.fits);
    const overflowOpen = this.path[0] === OVERFLOW;
    return html`<div class="bar" role="toolbar" aria-label="Bookmarks bar" @drop=${this.onDrop}
      @dragover=${(event: DragEvent) => { if (event.dataTransfer?.types.includes(DRAG_TYPE)) { event.preventDefault(); this.drop = { folder: ROOT_ID }; } }}>
      ${children.slice(0, this.fits).map((node) => this.renderNode(node, [], ROOT_ID, true))}
      ${children.length ? nothing : html`<span class="empty">Press the star in the address bar to keep a page here.</span>`}
      ${hidden.length ? html`<div class="spot end"><button class="item" aria-label="${hidden.length} more bookmarks" aria-haspopup="menu" aria-expanded=${String(overflowOpen)} @click=${() => (this.path = overflowOpen ? [] : [OVERFLOW])}><kite-icon name="chevron-right" size="15"></kite-icon></button>
        ${overflowOpen ? html`<div class="pop" role="menu" aria-label="More bookmarks">${hidden.map((node) => this.renderNode(node, [OVERFLOW], ROOT_ID, false))}</div>` : nothing}</div>` : nothing}
    </div>${this.renderMenu()}`;
  }
}

customElements.define('kite-bookmarks-bar', BookmarksBar);
