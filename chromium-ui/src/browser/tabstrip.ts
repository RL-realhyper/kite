import { LitElement, css, html, nothing, type PropertyValues } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { focusRing } from '../components/controls';
import { CONTAINER_COLORS, type Container } from '../lib/containers';
import { GROUP_COLORS, hostOf, type BrowserModel, type Group, type GroupColor, type Tab } from './model';

type MenuState = { x: number; y: number; tabId?: string; groupId?: string } | null;
type DragState = { id: string; startX: number; startY: number; offset: number; active: boolean; pointerId: number } | null;

export class TabStrip extends LitElement {
  static properties = { model: { attribute: false }, vertical: { type: Boolean, reflect: true }, menu: { state: true }, sub: { state: true }, containers: { attribute: false }, ruleFor: { attribute: false }, renaming: { state: true }, tick: { state: true } };
  model!: BrowserModel;
  vertical = false;
  menu: MenuState = null;
  sub = '';
  containers: Container[] = [];
  ruleFor: (host: string) => string | undefined = () => undefined;
  renaming = '';
  tick = 0;
  private rects = new Map<string, DOMRect>();
  private known = new Set<string>();
  private drag: DragState = null;
  private unsub?: () => void;

  static styles = [focusRing, css`
    :host { display: flex; align-items: center; gap: 4px; min-width: 0; flex: 1; }
    :host([vertical]) { flex-direction: column; align-items: stretch; gap: 2px; overflow-y: auto; padding: 8px; }
    .strip { display: flex; align-items: center; gap: 4px; min-width: 0; flex: 0 1 auto; overflow: hidden; }
    :host([vertical]) .strip { flex: 1; flex-direction: column; align-items: stretch; overflow: visible; }
    .tab { position: relative; display: flex; align-items: center; gap: 8px; box-sizing: border-box; height: 36px; flex: 0 1 232px; width: 232px; min-width: 72px; padding: 0 8px 0 12px; border-radius: 12px;
      color: var(--kite-theme-text-secondary); cursor: default; user-select: none; touch-action: none;
      transition: background var(--kite-motion-duration-fast), color var(--kite-motion-duration-fast), opacity var(--kite-motion-duration-base); }
    :host([vertical]) .tab { flex: none; width: auto; }
    .tab:hover { background: var(--kite-theme-bg-surface); }
    .tab[aria-selected='true'] { background: var(--kite-theme-bg-surface-strong); color: var(--kite-theme-text-primary); box-shadow: 0 6px 18px -8px var(--kite-theme-shadow-color), inset 0 0 0 1px var(--kite-theme-border-luminous); }
    .tab.pinned { flex: none; width: 40px; min-width: 40px; padding: 0; justify-content: center; }
    .tab.sleeping .fav kite-icon { opacity: 0.6; filter: grayscale(1); }
    .tab.sleeping .fav::after { content: ''; position: absolute; inset: -4px; border-radius: 50%; border: 1.5px dashed color-mix(in srgb, var(--kite-theme-text-secondary) 80%, transparent); pointer-events: none; }
    .tab.sleeping .title { color: var(--kite-theme-text-secondary); }
    .tab.dragging { z-index: 3; box-shadow: 0 12px 28px -10px var(--kite-theme-shadow-color); cursor: grabbing; transition: none; }
    .tab.grouped::after { content: ''; position: absolute; left: 10px; right: 10px; bottom: 1px; height: 2px; border-radius: 2px; background: var(--group); opacity: 0.85; }
    :host([vertical]) .tab.grouped::after { left: 2px; right: auto; top: 8px; bottom: 8px; width: 3px; height: auto; }
    .tab.enter { animation: enter var(--kite-motion-duration-slow) cubic-bezier(0.34, 1.3, 0.64, 1); }
    @keyframes enter { from { opacity: 0; transform: translateY(6px) scale(0.92); filter: blur(6px); } }
    .tab.leaving { pointer-events: none; animation: leave var(--kite-motion-duration-base) var(--kite-motion-easing-exit) forwards; }
    @keyframes leave { to { opacity: 0; transform: translateY(-10px) scale(0.96); filter: blur(4px); } }
    .fav { position: relative; display: grid; place-items: center; width: 16px; height: 16px; flex: none; color: var(--kite-theme-accent-default); }
    .spinner { width: 14px; height: 14px; border-radius: 50%; border: 2px solid color-mix(in srgb, var(--kite-theme-accent-default) 25%, transparent); border-top-color: var(--kite-theme-accent-default); animation: spin 0.8s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .title { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font: 500 13px/1 var(--kite-font-family-ui); mask-image: linear-gradient(90deg, #000 85%, transparent); }
    .close { display: grid; place-items: center; width: 20px; height: 20px; flex: none; padding: 0; border: none; border-radius: 6px; background: none; color: var(--kite-theme-text-secondary); cursor: pointer; opacity: 0; }
    .tab:hover .close, .tab[aria-selected='true'] .close, .close:focus-visible { opacity: 1; }
    .close:hover { background: var(--kite-theme-bg-surface-sunken); color: var(--kite-theme-text-primary); }
    .group { display: inline-flex; align-items: center; gap: 6px; flex: none; height: 26px; padding: 0 10px; border: none; border-radius: 999px; cursor: pointer;
      background: color-mix(in srgb, var(--group) 22%, transparent); color: var(--kite-theme-text-primary); font: 600 12px/1 var(--kite-font-family-ui);
      animation: wrap var(--kite-motion-duration-slow) cubic-bezier(0.34, 1.3, 0.64, 1); transform-origin: left center; }
    @keyframes wrap { from { opacity: 0; transform: scaleX(0.4); } }
    .group .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--group); }
    .group.collapsed { background: var(--group); color: #fff; }
    .group.collapsed .dot { background: #fff; }
    .group input { width: 110px; border: none; outline: none; background: none; color: inherit; font: inherit; }
    :host([vertical]) .group { justify-content: flex-start; height: 30px; margin-top: 6px; }
    .new { display: grid; place-items: center; width: 32px; height: 32px; flex: none; border: none; border-radius: 10px; background: none; color: var(--kite-theme-text-secondary); cursor: pointer; }
    .new:hover { background: var(--kite-theme-bg-surface); color: var(--kite-theme-text-primary); }
    .muted-ic { flex: none; color: var(--kite-theme-text-secondary); }
    .tab.contained::before { content: ''; position: absolute; left: 12px; right: 12px; top: 1px; height: 3px; border-radius: 3px; background: var(--container); pointer-events: none; }
    :host([vertical]) .tab.contained::before { left: auto; right: 3px; top: 8px; bottom: 8px; width: 3px; height: auto; }
    .menu { position: fixed; z-index: 50; margin: 0; inset: auto; border: none; overflow: visible; color: inherit; min-width: 280px; padding: 8px; border-radius: 20px; background: var(--kite-glass-bg); -webkit-backdrop-filter: var(--kite-glass-filter); backdrop-filter: var(--kite-glass-filter);
      box-shadow: inset 0 0 0 1px var(--kite-theme-border-luminous), 0 18px 56px -18px rgb(7 11 28 / 0.5); animation: pop var(--kite-motion-duration-base) cubic-bezier(0.34, 1.3, 0.64, 1); }
    @keyframes pop { from { opacity: 0; transform: scale(0.95); filter: blur(10px); } }
    .menu.closing { pointer-events: none; animation: menu-out 190ms var(--kite-motion-easing-standard) forwards; }
    @keyframes menu-out { to { opacity: 0; transform: scale(0.95); filter: blur(10px); } }
    .menu button { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 12px; width: 100%; min-height: 38px; padding: 9px 14px 9px 12px; border-radius: 12px; cursor: pointer; font: 400 14px/1.25 var(--kite-font-family-ui); color: var(--kite-theme-text-primary); }
    .menu button:hover:not([disabled]), .menu button:focus-visible, .menu button[aria-expanded=true] { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 70%, transparent); }
    .menu button[disabled] { cursor: default; color: var(--kite-theme-text-secondary); opacity: 0.6; }
    .menu .ic { display: grid; place-items: center; width: 20px; flex: none; color: var(--kite-theme-text-secondary); }
    .menu .txt { flex: 1; min-width: 0; }
    .menu .keys { margin-left: 18px; font: 500 12px/1 var(--kite-font-family-ui); color: var(--kite-theme-text-secondary); white-space: nowrap; }
    .menu .more { color: var(--kite-theme-text-secondary); }
    .menu .swatch { width: 12px; height: 12px; border-radius: 50%; }
    .menu hr { border: none; border-top: 1px solid var(--kite-theme-border-subtle); margin: 6px 10px; }
    .menu .has-sub { position: relative; }
    .menu .sub { position: absolute; left: calc(100% + 4px); top: -8px; min-width: 220px; }
    .menu.flip .sub { left: auto; right: calc(100% + 4px); }
    .menu .swatches { display: flex; gap: 8px; padding: 8px 12px; }
    .menu .sw { all: unset; width: 18px; height: 18px; border-radius: 50%; cursor: pointer; }
    .menu .sw[aria-pressed='true'] { outline: 2px solid var(--kite-theme-text-primary); outline-offset: 2px; }
    .menu .label { padding: 6px 12px 2px; font: 600 11px/1 var(--kite-font-family-ui); letter-spacing: 0.06em; text-transform: uppercase; color: var(--kite-theme-text-secondary); }
  `];

  connectedCallback() {
    super.connectedCallback();
    this.unsub = this.model.subscribe(() => this.tick++);
    addEventListener('pointerdown', this.closeMenuOutside);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.unsub?.();
    removeEventListener('pointerdown', this.closeMenuOutside);
  }

  private closeMenuOutside = (e: PointerEvent) => {
    if (this.menu && !e.composedPath().some((n) => n instanceof HTMLElement && n.classList.contains('menu'))) this.menu = null;
  };

  protected willUpdate(changed: PropertyValues) {
    if (changed.has('menu') && changed.get('menu') && !this.menu) this.fadeOutMenu();
    this.rects.clear();
    this.renderRoot?.querySelectorAll<HTMLElement>('[data-key]').forEach((el) => this.rects.set(el.dataset.key!, el.getBoundingClientRect()));
  }

  protected updated(changed: PropertyValues) {
    this.placeMenu(changed);
    const reduce = document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.renderRoot.querySelectorAll<HTMLElement>('[data-key]').forEach((el) => {
      const key = el.dataset.key!;
      const before = this.rects.get(key);
      if (!this.known.has(key) && this.known.size) el.classList.add('enter');
      this.known.add(key);
      if (!before || reduce || el.classList.contains('dragging')) return;
      const after = el.getBoundingClientRect();
      const dx = before.left - after.left;
      const dy = before.top - after.top;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
    });
    if (this.renaming) this.renderRoot.querySelector<HTMLInputElement>('.group input')?.focus();
  }

  private closeTab(id: string) {
    const el = this.renderRoot.querySelector<HTMLElement>(`[data-key="${id}"]`);
    if (!el) return this.model.close(id);
    el.classList.add('leaving');
    el.addEventListener('animationend', () => this.model.close(id), { once: true });
  }

  private onPointerDown(e: PointerEvent, tab: Tab) {
    if (e.button !== 0 || (e.target as HTMLElement).closest('.close')) return;
    this.model.activate(tab.id);
    this.drag = { id: tab.id, startX: e.clientX, startY: e.clientY, offset: 0, active: false, pointerId: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  private onPointerMove(e: PointerEvent, tab: Tab) {
    const d = this.drag;
    if (!d || d.id !== tab.id) return;
    const delta = this.vertical ? e.clientY - d.startY : e.clientX - d.startX;
    if (!d.active && Math.abs(delta) < 6) return;
    d.active = true;
    const el = e.currentTarget as HTMLElement;
    el.classList.add('dragging');
    const axis = this.vertical ? 'Y' : 'X';
    const pointer = this.vertical ? e.clientY : e.clientX;
    const siblings = [...this.renderRoot.querySelectorAll<HTMLElement>('.tab[data-key]')].filter((s) => s !== el);
    const index = this.model.tabs.findIndex((t) => t.id === tab.id);
    for (const s of siblings) {
      const r = s.getBoundingClientRect();
      const mid = this.vertical ? r.top + r.height / 2 : r.left + r.width / 2;
      const sIndex = this.model.tabs.findIndex((t) => t.id === s.dataset.key);
      const crossed = (sIndex === index + 1 && pointer > mid) || (sIndex === index - 1 && pointer < mid);
      if (crossed && !!this.model.tabs[sIndex].pinned === !!tab.pinned) {
        this.model.move(tab.id, sIndex);
        d.startX = e.clientX; d.startY = e.clientY;
        el.style.transform = '';
        return;
      }
    }
    el.style.transform = `translate${axis}(${pointer - (this.vertical ? d.startY : d.startX)}px)`;
  }

  private onPointerUp(e: PointerEvent) {
    const el = e.currentTarget as HTMLElement;
    el.classList.remove('dragging');
    if (this.drag?.active) el.animate([{ transform: el.style.transform || 'none' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.34, 1.3, 0.64, 1)' });
    el.style.transform = '';
    this.drag = null;
  }

  private openMenu(e: MouseEvent, target: { tabId?: string; groupId?: string }) {
    e.preventDefault();
    this.sub = '';
    this.menu = { x: e.clientX, y: e.clientY, ...target };
  }

  private run(fn: () => void) { fn(); this.menu = null; this.sub = ''; }

  private item(icon: string, label: string, run: () => void, opts: { keys?: string; disabled?: boolean } = {}) {
    return html`<button role="menuitem" ?disabled=${opts.disabled} @click=${() => this.run(run)}><span class="ic">${icon ? html`<kite-icon name=${icon} size="18"></kite-icon>` : nothing}</span><span class="txt">${label}</span>${opts.keys ? html`<span class="keys">${opts.keys}</span>` : nothing}</button>`;
  }

  private emitTab(action: string, tabId: string) {
    this.dispatchEvent(new CustomEvent('tab-action', { detail: { action, tabId }, bubbles: true, composed: true }));
  }

  private renderContainerSub(tab: Tab, host: string) {
    const current = this.containers.find((c) => c.id === tab.containerId);
    const ruled = host ? this.ruleFor(host) : undefined;
    return html`<div class="has-sub" @mouseenter=${() => (this.sub = 'container')} @mouseleave=${() => (this.sub = '')}>
      <button role="menuitem" aria-haspopup="menu" aria-expanded=${String(this.sub === 'container')} @click=${() => (this.sub = this.sub === 'container' ? '' : 'container')}
        @keydown=${(e: KeyboardEvent) => { if (e.key === 'ArrowRight') { this.sub = 'container'; this.updateComplete.then(() => (this.renderRoot.querySelector('.sub button') as HTMLElement | null)?.focus()); } }}>
        <span class="ic"><kite-icon name="private" size="18"></kite-icon></span><span class="txt">${current ? `In ${current.name}` : 'Open in container'}</span><kite-icon class="more" name="chevron-right" size="16"></kite-icon></button>
      ${this.sub === 'container' ? html`<div class="menu sub" role="menu" @keydown=${(e: KeyboardEvent) => { if (e.key === 'ArrowLeft') this.sub = ''; }}>
        ${this.containers.map((c) => html`<button role="menuitem" ?disabled=${c.id === tab.containerId} @click=${() => this.run(() => this.emitTab(`container:${c.id}`, tab.id))}><span class="ic"><kite-icon name=${c.icon} size="18" style="color:${CONTAINER_COLORS[c.color]}"></kite-icon></span><span class="txt">${c.name}</span></button>`)}
        ${tab.containerId ? this.item('close', 'No container', () => this.emitTab('container:', tab.id)) : nothing}
        ${host && current ? html`<hr />${ruled === current.id
          ? this.item('history', `Let ${host} open anywhere`, () => this.emitTab('forget-container', tab.id))
          : this.item('pin', `Always open ${host} in ${current.name}`, () => this.emitTab('always-container', tab.id))}` : nothing}
        <hr />${this.item('settings', 'Manage containers', () => this.emitTab('manage-containers', tab.id))}
      </div>` : nothing}
    </div>`;
  }

  private renderTabMenu(tab: Tab) {
    const m = this.model;
    const index = m.tabs.indexOf(tab);
    const toRight = m.tabs.slice(index + 1).some((t) => !t.pinned);
    const others = m.tabs.some((t) => t.id !== tab.id && !t.pinned);
    const duplicates = m.duplicatesOf(tab.id).length;
    const host = tab.url.startsWith('kite://') ? '' : hostOf(tab.url);
    const siteTabs = host ? m.tabs.filter((t) => hostOf(t.url) === host) : [];
    const siteMuted = siteTabs.length > 0 && siteTabs.every((t) => t.muted);
    const groups = m.groups.filter((g) => g.id !== tab.groupId);
    const vertical = this.vertical;
    return html`
      ${this.item('tab-new', 'New tab to the right', () => m.open(undefined, { afterCurrent: true }))}
      ${tab.pinned ? nothing : html`<div class="has-sub" @mouseenter=${() => (this.sub = 'group')} @mouseleave=${() => (this.sub = '')}>
        <button role="menuitem" aria-haspopup="menu" aria-expanded=${String(this.sub === 'group')} @click=${() => (this.sub = this.sub === 'group' ? '' : 'group')}
          @keydown=${(e: KeyboardEvent) => { if (e.key === 'ArrowRight') { this.sub = 'group'; this.updateComplete.then(() => (this.renderRoot.querySelector('.sub button') as HTMLElement | null)?.focus()); } }}>
          <span class="ic"><kite-icon name="tabs-horizontal" size="18"></kite-icon></span><span class="txt">Add tab to group</span><kite-icon class="more" name="chevron-right" size="16"></kite-icon></button>
        ${this.sub === 'group' ? html`<div class="menu sub" role="menu" @keydown=${(e: KeyboardEvent) => { if (e.key === 'ArrowLeft') this.sub = ''; }}>
          ${this.item('plus', 'New group', () => { const g = m.createGroup([tab.id]); this.renaming = g.id; })}
          ${groups.length ? html`<hr />${groups.map((g) => html`<button role="menuitem" @click=${() => this.run(() => m.addToGroup(tab.id, g.id))}><span class="ic"><span class="swatch" style="background:${GROUP_COLORS[g.color]}"></span></span><span class="txt">${g.title || 'Unnamed group'}</span></button>`)}` : nothing}
        </div>` : nothing}
      </div>`}
      ${tab.groupId ? this.item('minus', 'Remove from group', () => m.removeFromGroup(tab.id)) : nothing}
      ${this.containers.length ? this.renderContainerSub(tab, host) : nothing}
      ${m.workspaces.filter((w) => w.id !== m.workspaceId).slice(0, 4).map((w) => this.item('layers', `Move to ${w.name || 'unnamed workspace'}`, () => m.moveToWorkspace(tab.id, w.id)))}
      ${this.item('window', 'Move tab to new window', () => this.emitTab('new-window', tab.id))}
      ${this.item('split-view', 'Open in split view', () => this.emitTab('split', tab.id))}
      <hr />
      ${this.item('reload', 'Reload', () => this.emitTab('reload', tab.id), { keys: 'Ctrl R' })}
      ${this.item('copy', 'Duplicate', () => m.duplicate(tab.id))}
      ${this.item(tab.pinned ? 'pin-off' : 'pin', tab.pinned ? 'Unpin' : 'Pin', () => m.togglePin(tab.id))}
      ${this.item(tab.muted ? 'volume' : 'volume-off', tab.muted ? 'Unmute tab' : 'Mute tab', () => m.setMuted([tab.id], !tab.muted))}
      ${host ? this.item(siteMuted ? 'volume' : 'volume-off', siteMuted ? `Unmute ${host}` : `Mute ${host}`, () => this.emitTab(siteMuted ? 'unmute-site' : 'mute-site', tab.id)) : nothing}
      ${this.item('moon', 'Put tab to sleep', () => m.sleep(tab.id), { disabled: tab.id === m.activeId || tab.sleeping || tab.url.startsWith('kite://') })}
      <hr />
      ${this.item('share', 'Copy link', () => this.emitTab('copy-link', tab.id), { disabled: tab.url.startsWith('kite://') })}
      ${this.item('reader', 'Add tab to reading list', () => this.emitTab('reading-list', tab.id), { disabled: tab.url.startsWith('kite://') })}
      ${this.item('bookmark-add', 'Bookmark tab', () => this.emitTab('bookmark', tab.id))}
      <hr />
      ${this.item('close', 'Close', () => this.closeTab(tab.id), { keys: 'Ctrl W' })}
      ${this.item('', duplicates ? `Close duplicate tabs (${duplicates})` : 'Close duplicate tabs', () => m.closeDuplicates(tab.id), { disabled: !duplicates })}
      ${this.item('', 'Close other tabs', () => m.closeOthers(tab.id), { disabled: !others })}
      ${this.item('', 'Close tabs to the right', () => m.closeToRight(tab.id), { disabled: !toRight })}
      <hr />
      ${this.item('history', 'Reopen closed tab', () => m.reopenClosed(), { keys: 'Ctrl Shift T', disabled: !m.closed.length })}
      ${this.item('bookmarks', 'Bookmark all tabs…', () => this.emitTab('bookmark-all', tab.id), { keys: 'Ctrl Shift D' })}
      <hr />
      ${this.item(vertical ? 'tabs-horizontal' : 'tabs-vertical', vertical ? 'Use horizontal tabs' : 'Use vertical tabs', () => this.emitTab(vertical ? 'tabs-horizontal' : 'tabs-vertical', tab.id))}`;
  }

  private renderGroupMenu(g: Group) {
    const m = this.model;
    return html`
      <button @click=${() => this.run(() => (this.renaming = g.id))}><kite-icon name="sparkle" size="16"></kite-icon>Rename group</button>
      <div class="swatches">${(Object.keys(GROUP_COLORS) as GroupColor[]).map((c) => html`<button class="sw" aria-label=${c} aria-pressed=${String(g.color === c)} style="background:${GROUP_COLORS[c]}" @click=${() => this.run(() => m.updateGroup(g.id, { color: c }))}></button>`)}</div>
      <button @click=${() => this.run(() => m.updateGroup(g.id, { collapsed: !g.collapsed }))}><kite-icon name="chevron-down" size="16"></kite-icon>${g.collapsed ? 'Expand' : 'Collapse'}</button>
      <button @click=${() => this.run(() => m.open(undefined, { openerId: m.tabsIn(g.id).at(-1)?.id }))}><kite-icon name="tab-new" size="16"></kite-icon>New tab in group</button>
      <hr />
      <button @click=${() => this.run(() => m.ungroup(g.id))}>Ungroup</button>
      <button @click=${() => this.run(() => m.closeGroup(g.id))}><kite-icon name="close" size="16"></kite-icon>Close group</button>`;
  }

  private renderGroupChip(g: Group) {
    const color = GROUP_COLORS[g.color];
    if (this.renaming === g.id) {
      return html`<span class="group" data-key=${`g-${g.id}`} style="--group:${color}"><span class="dot"></span>
        <input .value=${g.title} placeholder="Name this group" aria-label="Group name" @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur(); }}
          @blur=${(e: FocusEvent) => { this.model.updateGroup(g.id, { title: (e.target as HTMLInputElement).value.trim() }); this.renaming = ''; }} /></span>`;
    }
    const count = this.model.tabsIn(g.id).length;
    return html`<button class="group ${g.collapsed ? 'collapsed' : ''}" data-key=${`g-${g.id}`} style="--group:${color}" aria-expanded=${String(!g.collapsed)}
      title=${g.collapsed ? `${count} tabs` : ''} @click=${() => this.model.updateGroup(g.id, { collapsed: !g.collapsed })}
      @dblclick=${() => (this.renaming = g.id)} @contextmenu=${(e: MouseEvent) => this.openMenu(e, { groupId: g.id })}>
      <span class="dot"></span>${g.title || (g.collapsed ? String(count) : '')}${g.collapsed && g.title ? html` · ${count}` : nothing}</button>`;
  }

  private renderTab(tab: Tab) {
    const g = this.model.group(tab.groupId);
    const selected = tab.id === this.model.activeId;
    const container = this.containers.find((c) => c.id === tab.containerId);
    return html`<div class="tab ${tab.pinned ? 'pinned' : ''} ${tab.sleeping ? 'sleeping' : ''} ${g ? 'grouped' : ''} ${container ? 'contained' : ''}" data-key=${tab.id} role="tab" aria-selected=${String(selected)} tabindex=${selected ? 0 : -1}
      style=${`${g ? `--group:${GROUP_COLORS[g.color]};` : ''}${container ? `--container:${CONTAINER_COLORS[container.color]};` : ''}`} title=${`${tab.sleeping ? `${tab.title} (sleeping to save memory)` : tab.title}${container ? ` · ${container.name}` : ''}`}
      @pointerdown=${(e: PointerEvent) => this.onPointerDown(e, tab)} @pointermove=${(e: PointerEvent) => this.onPointerMove(e, tab)} @pointerup=${this.onPointerUp} @pointercancel=${this.onPointerUp}
      @auxclick=${(e: MouseEvent) => { if (e.button === 1) this.closeTab(tab.id); }} @contextmenu=${(e: MouseEvent) => this.openMenu(e, { tabId: tab.id })}
      @keydown=${(e: KeyboardEvent) => { if (e.key === 'Delete') this.closeTab(tab.id); }}>
      <span class="fav">${tab.loading ? html`<span class="spinner"></span>` : html`<kite-icon name=${tab.icon} size="16"></kite-icon>`}</span>
      ${tab.pinned ? nothing : html`<span class="title">${tab.title}</span>${tab.muted ? html`<kite-icon class="muted-ic" name="volume-off" size="14" title="Muted"></kite-icon>` : nothing}<button class="close" aria-label="Close ${tab.title}" @click=${() => this.closeTab(tab.id)}><kite-icon name="close" size="14"></kite-icon></button>`}
    </div>`;
  }

  render() {
    const m = this.model;
    const items: Array<{ key: string; render: () => unknown }> = [];
    let lastGroup: string | undefined;
    for (const tab of m.tabs) {
      if (tab.groupId && tab.groupId !== lastGroup) {
        const g = m.group(tab.groupId)!;
        items.push({ key: `g-${g.id}`, render: () => this.renderGroupChip(g) });
      }
      lastGroup = tab.groupId;
      const g = m.group(tab.groupId);
      if (g?.collapsed && tab.id !== m.activeId) continue;
      items.push({ key: tab.id, render: () => this.renderTab(tab) });
    }
    const menuTab = this.menu?.tabId ? m.tabs.find((t) => t.id === this.menu!.tabId) : undefined;
    const menuGroup = this.menu?.groupId ? m.group(this.menu.groupId) : undefined;
    return html`
      <div class="strip" role="tablist" aria-orientation=${this.vertical ? 'vertical' : 'horizontal'}>${repeat(items, (i) => i.key, (i) => i.render())}</div>
      <button class="new" aria-label="New tab" title="New tab (Ctrl+T)" @click=${() => m.open()}><kite-icon name="plus" size="18"></kite-icon></button>
      ${this.menu && (menuTab || menuGroup) ? html`<div class="menu" role="menu" popover="manual" style="left:${this.menu.x}px;top:${this.menu.y}px">${menuTab ? this.renderTabMenu(menuTab) : this.renderGroupMenu(menuGroup!)}</div>` : nothing}`;
  }

  private fadeOutMenu() {
    const motion = document.documentElement.dataset.motion;
    if (motion === 'off' || motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const menu = this.renderRoot?.querySelector<HTMLElement>('.menu:not(.sub)');
    if (!menu) return;
    const ghost = menu.cloneNode(true) as HTMLElement;
    ghost.classList.add('closing');
    ghost.removeAttribute('role');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    this.renderRoot.appendChild(ghost);
    if (ghost.hasAttribute('popover')) ghost.showPopover();
    window.setTimeout(() => ghost.remove(), 200);
  }

  private placeMenu(changed: PropertyValues) {
    if (!changed.has('menu') || !this.menu) return;
    const el = this.renderRoot.querySelector<HTMLElement>('.menu:not(.sub)');
    if (!el) return;
    if (!el.matches(':popover-open')) el.showPopover();
    const r = el.getBoundingClientRect();
    const x = Math.max(8, Math.min(this.menu.x, innerWidth - r.width - 8));
    const y = Math.max(8, Math.min(this.menu.y, innerHeight - r.height - 8));
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.classList.toggle('flip', x + r.width + 230 > innerWidth);
  }

  protected firstUpdated() {
    this.renderRoot.querySelectorAll<HTMLElement>('[data-key]').forEach((el) => this.known.add(el.dataset.key!));
  }

}

customElements.define('kite-tabstrip', TabStrip);
