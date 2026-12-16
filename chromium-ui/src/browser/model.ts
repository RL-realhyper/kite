import { fileNameOf } from '../lib/local-files';

export type GroupColor = 'sky' | 'lavender' | 'rose' | 'gold' | 'mint' | 'slate';

export const GROUP_COLORS: Record<GroupColor, string> = {
  sky: '#4A8BFF', lavender: '#7C5CFF', rose: '#E0579B', gold: '#E8A33A', mint: '#2DA37A', slate: '#5B6B8C',
};

export interface Tab {
  id: string;
  url: string;
  title: string;
  icon: string;
  groupId?: string;
  pinned: boolean;
  loading: boolean;
  progress: number;
  blocked: number;
  lastActive: number;
  sleeping: boolean;
  muted?: boolean;
  containerId?: string;
  openerId?: string;
  history: string[];
  historyIndex: number;
}

export interface Group {
  id: string;
  title: string;
  color: GroupColor;
  collapsed: boolean;
}

export interface Session {
  tabs: Tab[];
  groups: Group[];
  activeId: string;
  workspaces?: Workspace[];
  workspaceId?: string;
}

export interface Workspace {
  id: string;
  name: string;
  color: GroupColor;
  icon: string;
  stored?: Pick<Session, 'tabs' | 'groups' | 'activeId'>;
}

const SESSION_KEY = 'kite.session.v2';
const CLEAN_KEY = 'kite.session.clean';
const NEWTAB = 'kite://newtab';
export const SITE_URL = 'https://getkite.pages.dev/';
const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function hostOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www./, ''); } catch { return ''; }
}

export function titleFor(url: string): string {
  if (url === NEWTAB) return 'New tab';
  if (url.startsWith('kite://whats-new')) return 'What’s new';
  if (url.startsWith('kite://file/')) return fileNameOf(url);
  if (url.startsWith('kite://file')) return 'Open a file';
  if (url.startsWith('kite://error')) return 'Page didn’t load';
  if (url.startsWith('kite://')) return url.slice(7).replace(/^\w/, (c) => c.toUpperCase());
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, '');
    const slug = u.pathname.split('/').filter(Boolean).pop();
    return slug ? slug.replace(/[-_]/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : host;
  } catch {
    return url;
  }
}

function iconFor(url: string): string {
  if (url === NEWTAB) return 'home';
  if (url.startsWith(SITE_URL)) return 'kite';
  if (url.startsWith('kite://settings')) return 'settings';
  if (url.startsWith('kite://downloads')) return 'downloads';
  if (url.startsWith('kite://whats-new')) return 'sparkle';
  if (url.startsWith('kite://file')) return 'file';
  if (url.startsWith('kite://error')) return 'warning';
  return 'globe';
}

export function newTab(url = NEWTAB, extra: Partial<Tab> = {}): Tab {
  return { id: uid('t'), url, title: titleFor(url), icon: iconFor(url), history: [url], historyIndex: 0, pinned: false, loading: false, progress: 0, blocked: 0, lastActive: Date.now(), sleeping: false, ...extra };
}

export type Listener = () => void;

export class BrowserModel {
  tabs: Tab[] = [];
  groups: Group[] = [];
  activeId = '';
  workspaces: Workspace[] = [{ id: 'main', name: 'Personal', color: 'sky', icon: 'home' }];
  workspaceId = 'main';
  closed: Array<{ tab: Tab; index: number; group?: Group }> = [];
  crashed = false;
  sleepSettings = { enabled: true, keepAwake: [] as string[] };
  private listeners = new Set<Listener>();
  private sleepTimer?: number;

  private ephemeral = false;

  constructor(private sleepAfterMs = 5 * 60_000) {}

  loadPrivate() {
    this.ephemeral = true;
    this.tabs = [newTab(NEWTAB)];
    this.groups = [];
    this.activeId = this.tabs[0].id;
    this.sleepTimer = window.setInterval(() => this.updateSleep(this.sleepSettings.enabled, this.sleepSettings.keepAwake), 15_000);
    this.emit();
  }

  load(restore: boolean, restoreAfterCrash: boolean) {
    const wasClean = localStorage.getItem(CLEAN_KEY) !== 'false';
    localStorage.setItem(CLEAN_KEY, 'false');
    addEventListener('pagehide', () => { this.save(); localStorage.setItem(CLEAN_KEY, 'true'); });
    let saved: Session | null = null;
    try { saved = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null'); } catch { saved = null; }
    this.crashed = !wasClean && !!saved?.tabs.length;
    if (saved?.tabs.length && (restore || (this.crashed && restoreAfterCrash))) {
      this.tabs = saved.tabs.map((t) => ({ ...t, loading: false, progress: 0 }));
      this.groups = saved.groups;
      this.activeId = this.tabs.some((t) => t.id === saved!.activeId) ? saved.activeId : this.tabs[0].id;
      if (saved.workspaces?.some((w) => w.id === saved!.workspaceId)) {
        this.workspaces = saved.workspaces;
        this.workspaceId = saved.workspaceId!;
      }
    } else {
      this.seed();
    }
    this.sleepTimer = window.setInterval(() => this.updateSleep(this.sleepSettings.enabled, this.sleepSettings.keepAwake), 15_000);
    this.emit();
  }

  private seed() {
    const g: Group = { id: uid('g'), title: 'Weather', color: 'sky', collapsed: false };
    this.groups = [g];
    this.tabs = [
      newTab('https://docs.example/getting-started', { pinned: true, title: 'Docs', icon: 'reader' }),
      newTab(NEWTAB),
      newTab(SITE_URL, { title: 'Kite' }),
      newTab('https://example.com/clouds-explained', { groupId: g.id, blocked: 12 }),
      newTab('https://example.org/weather-radar', { groupId: g.id, blocked: 7 }),
      newTab('https://news.example/morning-briefing', { blocked: 31, lastActive: Date.now() - 2 * 3600_000, sleeping: true }),
    ];
    this.activeId = this.tabs[1].id;
  }

  subscribe(l: Listener) { this.listeners.add(l); return () => this.listeners.delete(l); }

  private emit() {
    this.save();
    for (const l of this.listeners) l();
  }

  save() {
    if (this.ephemeral) return;
    const session: Session = { tabs: this.tabs, groups: this.groups, activeId: this.activeId, workspaces: this.workspaces, workspaceId: this.workspaceId };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }

  workspaceTabCount(id: string): number {
    return id === this.workspaceId ? this.tabs.length : this.workspaces.find((w) => w.id === id)?.stored?.tabs.length ?? 1;
  }

  switchWorkspace(id: string) {
    const from = this.workspaces.find((w) => w.id === this.workspaceId);
    const to = this.workspaces.find((w) => w.id === id);
    if (!to || to === from) return;
    if (from) from.stored = { tabs: this.tabs, groups: this.groups, activeId: this.activeId };
    const { stored } = to;
    delete to.stored;
    this.workspaceId = id;
    this.tabs = stored?.tabs.length ? stored.tabs : [newTab()];
    this.groups = stored?.groups ?? [];
    this.activeId = this.tabs.some((t) => t.id === stored?.activeId) ? stored!.activeId : this.tabs[0].id;
    this.emit();
  }

  addWorkspace(name: string): Workspace {
    const used = new Set(this.workspaces.map((w) => w.color));
    const color = (Object.keys(GROUP_COLORS) as GroupColor[]).find((c) => !used.has(c)) ?? 'sky';
    const space: Workspace = { id: uid('w'), name, color, icon: 'cloud' };
    this.workspaces = [...this.workspaces, space];
    this.emit();
    return space;
  }

  updateWorkspace(id: string, patch: Partial<Workspace>) {
    const space = this.workspaces.find((w) => w.id === id);
    if (!space) return;
    Object.assign(space, patch, { id });
    this.emit();
  }

  removeWorkspace(id: string) {
    if (this.workspaces.length < 2) return;
    if (id === this.workspaceId) this.switchWorkspace(this.workspaces.find((w) => w.id !== id)!.id);
    this.workspaces = this.workspaces.filter((w) => w.id !== id);
    this.emit();
  }

  moveToWorkspace(tabId: string, workspaceId: string) {
    const target = this.workspaces.find((w) => w.id === workspaceId);
    const tab = this.tabs.find((t) => t.id === tabId);
    if (!target || !tab || workspaceId === this.workspaceId) return;
    const moved: Tab = { ...tab, groupId: undefined, pinned: false };
    const stored = target.stored ?? { tabs: [], groups: [], activeId: moved.id };
    target.stored = { ...stored, tabs: [...stored.tabs, moved], activeId: moved.id };
    this.close(tabId);
    this.closed.pop();
    this.emit();
  }

  get active(): Tab | undefined { return this.tabs.find((t) => t.id === this.activeId); }
  group(id?: string) { return this.groups.find((g) => g.id === id); }
  tabsIn(groupId: string) { return this.tabs.filter((t) => t.groupId === groupId); }

  activate(id: string) {
    const tab = this.tabs.find((t) => t.id === id);
    if (!tab) return;
    this.activeId = id;
    tab.lastActive = Date.now();
    tab.sleeping = false;
    const g = this.group(tab.groupId);
    if (g?.collapsed) g.collapsed = false;
    this.emit();
  }

  open(url = NEWTAB, opts: { background?: boolean; openerId?: string; afterCurrent?: boolean; containerId?: string | null } = {}) {
    const opener = this.tabs.find((t) => t.id === (opts.openerId ?? this.activeId));
    const tab = newTab(url, { openerId: opts.openerId });
    if (opts.openerId && opener) { tab.groupId = opener.groupId; tab.containerId = opener.containerId; }
    if (opts.containerId !== undefined) tab.containerId = opts.containerId ?? undefined;
    let index = this.tabs.length;
    if (opener && (opts.afterCurrent || opts.openerId)) {
      index = this.tabs.indexOf(opener) + 1;
      while (opts.openerId && this.tabs[index]?.openerId === opts.openerId) index++;
    }
    this.tabs.splice(index, 0, tab);
    if (!opts.background) this.activeId = tab.id;
    this.emit();
    return tab;
  }

  close(id: string) {
    const index = this.tabs.findIndex((t) => t.id === id);
    if (index < 0) return;
    const [tab] = this.tabs.splice(index, 1);
    this.closed.push({ tab, index, group: this.group(tab.groupId) });
    if (this.closed.length > 25) this.closed.shift();
    if (tab.groupId && !this.tabsIn(tab.groupId).length) this.groups = this.groups.filter((g) => g.id !== tab.groupId);
    if (!this.tabs.length) this.tabs.push(newTab());
    if (this.activeId === id) this.activeId = (this.tabs[index] ?? this.tabs[index - 1] ?? this.tabs[0]).id;
    this.emit();
  }

  reopenClosed(fromEnd = 0) {
    const [last] = this.closed.splice(this.closed.length - 1 - fromEnd, 1);
    if (!last) return;
    if (last.group && !this.group(last.group.id)) this.groups.push(last.group);
    this.tabs.splice(Math.min(last.index, this.tabs.length), 0, { ...last.tab, lastActive: Date.now(), sleeping: false });
    this.activeId = last.tab.id;
    this.emit();
  }

  closeOthers(id: string) {
    for (const t of [...this.tabs]) if (t.id !== id && !t.pinned) this.close(t.id);
  }

  reopenInContainer(id: string, containerId: string | undefined) {
    const tab = this.tabs.find((t) => t.id === id);
    if (!tab || tab.containerId === containerId) return tab;
    const fresh = newTab(tab.url, { groupId: tab.groupId, pinned: tab.pinned, containerId });
    this.tabs.splice(this.tabs.indexOf(tab), 1, fresh);
    if (this.activeId === id) this.activeId = fresh.id;
    this.emit();
    return fresh;
  }

  closeToRight(id: string) {
    const index = this.tabs.findIndex((t) => t.id === id);
    if (index < 0) return;
    for (const t of this.tabs.slice(index + 1)) if (!t.pinned) this.close(t.id);
  }

  duplicatesOf(id: string): Tab[] {
    const tab = this.tabs.find((t) => t.id === id);
    if (!tab || tab.url === NEWTAB) return [];
    return this.tabs.filter((t) => t.id !== id && t.url === tab.url && !t.pinned);
  }

  closeDuplicates(id: string) {
    for (const t of this.duplicatesOf(id)) this.close(t.id);
  }

  setMuted(ids: string[], muted: boolean) {
    for (const t of this.tabs) if (ids.includes(t.id)) t.muted = muted;
    this.emit();
  }

  sleep(id: string) {
    const tab = this.tabs.find((t) => t.id === id);
    if (!tab || tab.id === this.activeId || tab.url.startsWith('kite://')) return;
    tab.sleeping = true;
    this.emit();
  }

  duplicate(id: string) {
    const tab = this.tabs.find((t) => t.id === id);
    if (!tab) return;
    const copy = newTab(tab.url, { groupId: tab.groupId, title: tab.title, icon: tab.icon, containerId: tab.containerId });
    this.tabs.splice(this.tabs.indexOf(tab) + 1, 0, copy);
    this.activeId = copy.id;
    this.emit();
  }

  togglePin(id: string) {
    const tab = this.tabs.find((t) => t.id === id);
    if (!tab) return;
    tab.pinned = !tab.pinned;
    tab.groupId = undefined;
    const rest = this.tabs.filter((t) => t !== tab);
    const pinnedCount = rest.filter((t) => t.pinned).length;
    rest.splice(tab.pinned ? pinnedCount : pinnedCount, 0, tab);
    this.tabs = rest;
    this.emit();
  }

  move(id: string, toIndex: number) {
    const from = this.tabs.findIndex((t) => t.id === id);
    if (from < 0) return;
    const [tab] = this.tabs.splice(from, 1);
    const target = Math.max(0, Math.min(toIndex, this.tabs.length));
    this.tabs.splice(target, 0, tab);
    const before = this.tabs[target - 1];
    const after = this.tabs[target + 1];
    if (!tab.pinned) {
      if (before?.groupId && before.groupId === after?.groupId) tab.groupId = before.groupId;
      else if (tab.groupId && before?.groupId !== tab.groupId && after?.groupId !== tab.groupId) tab.groupId = undefined;
    }
    this.cleanGroups();
    this.emit();
  }

  createGroup(tabIds: string[], title = '', color?: GroupColor) {
    const used = new Set(this.groups.map((g) => g.color));
    const palette = Object.keys(GROUP_COLORS) as GroupColor[];
    const g: Group = { id: uid('g'), title, color: color ?? palette.find((c) => !used.has(c)) ?? 'sky', collapsed: false };
    this.groups.push(g);
    const members = this.tabs.filter((t) => tabIds.includes(t.id) && !t.pinned);
    const anchor = this.tabs.indexOf(members[0]);
    this.tabs = this.tabs.filter((t) => !members.includes(t));
    members.forEach((t) => (t.groupId = g.id));
    this.tabs.splice(Math.min(anchor, this.tabs.length), 0, ...members);
    this.cleanGroups();
    this.emit();
    return g;
  }

  addToGroup(tabId: string, groupId: string) {
    const tab = this.tabs.find((t) => t.id === tabId);
    if (!tab || tab.pinned) return;
    this.tabs = this.tabs.filter((t) => t !== tab);
    const last = this.tabs.map((t) => t.groupId).lastIndexOf(groupId);
    tab.groupId = groupId;
    this.tabs.splice(last + 1, 0, tab);
    this.cleanGroups();
    this.emit();
  }

  removeFromGroup(tabId: string) {
    const tab = this.tabs.find((t) => t.id === tabId);
    if (!tab?.groupId) return;
    const gid = tab.groupId;
    tab.groupId = undefined;
    const last = this.tabs.map((t) => t.groupId).lastIndexOf(gid);
    this.tabs = this.tabs.filter((t) => t !== tab);
    this.tabs.splice(last + 1, 0, tab);
    this.cleanGroups();
    this.emit();
  }

  updateGroup(id: string, patch: Partial<Group>) {
    const g = this.group(id);
    if (!g) return;
    Object.assign(g, patch);
    if (patch.collapsed && this.active?.groupId === id) {
      const outside = this.tabs.find((t) => t.groupId !== id);
      if (outside) this.activeId = outside.id;
    }
    this.emit();
  }

  ungroup(id: string) {
    this.tabs.forEach((t) => { if (t.groupId === id) t.groupId = undefined; });
    this.groups = this.groups.filter((g) => g.id !== id);
    this.emit();
  }

  closeGroup(id: string) {
    for (const t of this.tabsIn(id)) this.close(t.id);
  }

  navigate(id: string, url: string, fromHistory = false) {
    const tab = this.tabs.find((t) => t.id === id);
    if (!tab) return;
    if (!fromHistory) {
      tab.history = [...(tab.history ?? [tab.url]).slice(0, (tab.historyIndex ?? 0) + 1), url];
      tab.historyIndex = tab.history.length - 1;
    }
    tab.url = url;
    tab.title = titleFor(url);
    tab.icon = iconFor(url);
    tab.blocked = 0;
    tab.loading = !url.startsWith('kite://');
    tab.progress = 0;
    this.emit();
  }

  arrive(id: string, url: string, title: string) {
    const tab = this.tabs.find((t) => t.id === id);
    if (!tab) return;
    if (tab.url !== url) {
      tab.history = [...(tab.history ?? [tab.url]).slice(0, (tab.historyIndex ?? 0) + 1), url];
      tab.historyIndex = tab.history.length - 1;
      tab.url = url;
    }
    tab.title = title || titleFor(url);
    this.emit();
  }

  go(id: string, delta: number) {
    const tab = this.tabs.find((t) => t.id === id);
    if (!tab?.history) return;
    const next = tab.historyIndex + delta;
    if (next < 0 || next >= tab.history.length) return;
    tab.historyIndex = next;
    this.navigate(id, tab.history[next], true);
  }

  canGo(id: string, delta: number) {
    const tab = this.tabs.find((t) => t.id === id);
    if (!tab?.history) return false;
    const next = tab.historyIndex + delta;
    return next >= 0 && next < tab.history.length;
  }

  setProgress(id: string, progress: number, blocked?: number) {
    const tab = this.tabs.find((t) => t.id === id);
    if (!tab) return;
    tab.progress = progress;
    if (blocked !== undefined) tab.blocked = blocked;
    if (progress >= 1) tab.loading = false;
    for (const l of this.listeners) l();
  }

  private cleanGroups() {
    const used = new Set(this.tabs.map((t) => t.groupId).filter(Boolean));
    this.groups = this.groups.filter((g) => used.has(g.id));
    for (const g of this.groups) {
      const idx = this.tabs.map((t, i) => (t.groupId === g.id ? i : -1)).filter((i) => i >= 0);
      const first = idx[0];
      const members = this.tabs.filter((t) => t.groupId === g.id);
      if (idx[idx.length - 1] - first + 1 !== members.length) {
        this.tabs = this.tabs.filter((t) => t.groupId !== g.id);
        this.tabs.splice(first, 0, ...members);
      }
    }
  }

  updateSleep(enabled = true, keepAwake: string[] = []) {
    const now = Date.now();
    let changed = false;
    for (const t of this.tabs) {
      const host = (() => { try { return new URL(t.url).hostname; } catch { return ''; } })();
      const should = enabled && t.id !== this.activeId && !t.pinned && !t.url.startsWith('kite://') && !keepAwake.includes(host) && now - t.lastActive > this.sleepAfterMs;
      if (should !== t.sleeping) { t.sleeping = should; changed = true; }
    }
    if (changed) this.emit();
  }

  dispose() { clearInterval(this.sleepTimer); }
}
