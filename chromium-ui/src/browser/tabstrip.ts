import { LitElement, css, html, nothing, type PropertyValues } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { focusRing } from '../components/controls';
import { GROUP_COLORS, type BrowserModel, type Group, type GroupColor, type Tab } from './model';

type MenuState = { x: number; y: number; tabId?: string; groupId?: string } | null;
type DragState = { id: string; startX: number; startY: number; offset: number; active: boolean; pointerId: number } | null;

export class TabStrip extends LitElement {
  static properties = { model: { attribute: false }, vertical: { type: Boolean, reflect: true }, menu: { state: true }, renaming: { state: true }, tick: { state: true } };
  model!: BrowserModel;
  vertical = false;
  menu: MenuState = null;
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
    .tab.sleeping { opacity: 0.55; }
    .tab.dragging { z-index: 3; box-shadow: 0 12px 28px -10px var(--kite-theme-shadow-color); cursor: grabbing; transition: none; }
    .tab.grouped::after { content: ''; position: absolute; left: 10px; right: 10px; bottom: 1px; height: 2px; border-radius: 2px; background: var(--group); opacity: 0.85; }
    :host([vertical]) .tab.grouped::after { left: 2px; right: auto; top: 8px; bottom: 8px; width: 3px; height: auto; }
    .tab.enter { animation: enter var(--kite-motion-duration-slow) cubic-bezier(0.34, 1.3, 0.64, 1); }
    @keyframes enter { from { opacity: 0; transform: translateY(6px) scale(0.92); } }
    .tab.leaving { pointer-events: none; animation: leave var(--kite-motion-duration-base) var(--kite-motion-easing-exit) forwards; }
    @keyframes leave { to { opacity: 0; transform: translateY(-10px) scale(0.96); filter: blur(4px); } }
    .fav { position: relative; display: grid; place-items: center; width: 16px; height: 16px; flex: none; color: var(--kite-theme-accent-default); }
    .spinner { width: 14px; height: 14px; border-radius: 50%; border: 2px solid color-mix(in srgb, var(--kite-theme-accent-default) 25%, transparent); border-top-color: var(--kite-theme-accent-default); animation: spin 0.8s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .zz { position: absolute; right: -5px; bottom: -4px; width: 10px; height: 10px; color: var(--kite-theme-text-secondary); }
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
    .menu { position: fixed; z-index: 50; min-width: 220px; padding: 6px; border-radius: 18px; background: var(--kite-theme-bg-surface-strong);
      box-shadow: inset 0 0 0 1px var(--kite-theme-border-luminous), 0 16px 48px -16px rgb(7 11 28 / 0.45); animation: pop var(--kite-motion-duration-base) cubic-bezier(0.34, 1.3, 0.64, 1); }
    @keyframes pop { from { opacity: 0; transform: scale(0.95); } }
    .menu button { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 12px; border-radius: 10px; cursor: pointer; font: 400 13.5px/1.2 var(--kite-font-family-ui); color: var(--kite-theme-text-primary); }
    .menu button:hover, .menu button:focus-visible { background: color-mix(in srgb, var(--kite-theme-accent-lavender) 70%, transparent); }
    .menu hr { border: none; border-top: 1px solid var(--kite-theme-border-subtle); margin: 4px 6px; }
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

  protected willUpdate(_: PropertyValues) {
    this.rects.clear();
    this.renderRoot?.querySelectorAll<HTMLElement>('[data-key]').forEach((el) => this.rects.set(el.dataset.key!, el.getBoundingClientRect()));
  }

  protected updated() {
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
    this.menu = { x: Math.min(e.clientX, innerWidth - 240), y: Math.min(e.clientY, innerHeight - 360), ...target };
  }

  private run(fn: () => void) { fn(); this.menu = null; }

  private renderTabMenu(tab: Tab) {
    const m = this.model;
    const others = m.groups.filter((g) => g.id !== tab.groupId);
    return html`
      <button @click=${() => this.run(() => m.open(undefined, { afterCurrent: true }))}><kite-icon name="tab-new" size="16"></kite-icon>New tab to the right</button>
      ${tab.pinned ? nothing : html`<button @click=${() => this.run(() => { const g = m.createGroup([tab.id]); this.renaming = g.id; })}><kite-icon name="plus" size="16"></kite-icon>Add to new group</button>`}
      ${!tab.pinned && others.length ? html`<div class="label">Add to group</div>${others.map((g) => html`<button @click=${() => this.run(() => m.addToGroup(tab.id, g.id))}><span style="width:10px;height:10px;border-radius:50%;background:${GROUP_COLORS[g.color]}"></span>${g.title || 'Unnamed group'}</button>`)}` : nothing}
      ${tab.groupId ? html`<button @click=${() => this.run(() => m.removeFromGroup(tab.id))}><kite-icon name="close" size="16"></kite-icon>Remove from group</button>` : nothing}
      <hr />
      <button @click=${() => this.run(() => m.togglePin(tab.id))}><kite-icon name="bookmarks" size="16"></kite-icon>${tab.pinned ? 'Unpin' : 'Pin'}</button>
      <button @click=${() => this.run(() => m.duplicate(tab.id))}><kite-icon name="copy" size="16"></kite-icon>Duplicate</button>
      <hr />
      <button @click=${() => this.run(() => this.closeTab(tab.id))}><kite-icon name="close" size="16"></kite-icon>Close</button>
      <button @click=${() => this.run(() => m.closeOthers(tab.id))}>Close other tabs</button>
      <button ?disabled=${!m.closed.length} @click=${() => this.run(() => m.reopenClosed())}><kite-icon name="history" size="16"></kite-icon>Reopen closed tab</button>`;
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
    return html`<div class="tab ${tab.pinned ? 'pinned' : ''} ${tab.sleeping ? 'sleeping' : ''} ${g ? 'grouped' : ''}" data-key=${tab.id} role="tab" aria-selected=${String(selected)} tabindex=${selected ? 0 : -1}
      style=${g ? `--group:${GROUP_COLORS[g.color]}` : ''} title=${tab.sleeping ? `${tab.title} (sleeping to save memory)` : tab.title}
      @pointerdown=${(e: PointerEvent) => this.onPointerDown(e, tab)} @pointermove=${(e: PointerEvent) => this.onPointerMove(e, tab)} @pointerup=${this.onPointerUp} @pointercancel=${this.onPointerUp}
      @auxclick=${(e: MouseEvent) => { if (e.button === 1) this.closeTab(tab.id); }} @contextmenu=${(e: MouseEvent) => this.openMenu(e, { tabId: tab.id })}
      @keydown=${(e: KeyboardEvent) => { if (e.key === 'Delete') this.closeTab(tab.id); }}>
      <span class="fav">${tab.loading ? html`<span class="spinner"></span>` : html`<kite-icon name=${tab.icon} size="16"></kite-icon>`}${tab.sleeping ? html`<kite-icon class="zz" name="moon" size="10"></kite-icon>` : nothing}</span>
      ${tab.pinned ? nothing : html`<span class="title">${tab.title}</span><button class="close" aria-label="Close ${tab.title}" @click=${() => this.closeTab(tab.id)}><kite-icon name="close" size="14"></kite-icon></button>`}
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
      ${this.menu && (menuTab || menuGroup) ? html`<div class="menu" role="menu" style="left:${this.menu.x}px;top:${this.menu.y}px">${menuTab ? this.renderTabMenu(menuTab) : this.renderGroupMenu(menuGroup!)}</div>` : nothing}`;
  }

  protected firstUpdated() {
    this.renderRoot.querySelectorAll<HTMLElement>('[data-key]').forEach((el) => this.known.add(el.dataset.key!));
  }

}

customElements.define('kite-tabstrip', TabStrip);
