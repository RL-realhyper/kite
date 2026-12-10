export type ContainerColor = 'sky' | 'lavender' | 'rose' | 'gold' | 'mint' | 'slate';

export interface Container {
  id: string;
  name: string;
  color: ContainerColor;
  icon: string;
}

interface Stored {
  containers: Container[];
  rules: Record<string, string>;
}

export const CONTAINERS_KEY = 'kite.containers.v1';

export const CONTAINER_COLORS: Record<ContainerColor, string> = {
  sky: '#4A8BFF', lavender: '#7C5CFF', rose: '#E0579B', gold: '#E8A33A', mint: '#2DA37A', slate: '#5B6B8C',
};

export const CONTAINER_ICONS = ['home', 'browser', 'key', 'sparkle', 'cloud', 'globe', 'stars', 'private'];

const DEFAULTS: Container[] = [
  { id: 'personal', name: 'Personal', color: 'sky', icon: 'home' },
  { id: 'work', name: 'Work', color: 'lavender', icon: 'browser' },
  { id: 'banking', name: 'Banking', color: 'mint', icon: 'key' },
  { id: 'shopping', name: 'Shopping', color: 'gold', icon: 'sparkle' },
];

const uid = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export class ContainerStore {
  private state: Stored;

  constructor(private storage: Storage | null = typeof localStorage === 'undefined' ? null : localStorage) {
    this.state = this.read();
  }

  private read(): Stored {
    try {
      const raw = this.storage?.getItem(CONTAINERS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Stored;
        if (Array.isArray(parsed.containers)) return { containers: parsed.containers, rules: parsed.rules ?? {} };
      }
    } catch {
      return { containers: DEFAULTS.map((c) => ({ ...c })), rules: {} };
    }
    return { containers: DEFAULTS.map((c) => ({ ...c })), rules: {} };
  }

  reload() { this.state = this.read(); }

  private save() {
    try { this.storage?.setItem(CONTAINERS_KEY, JSON.stringify(this.state)); } catch { return; }
  }

  list(): Container[] { return this.state.containers.map((c) => ({ ...c })); }

  get(id?: string): Container | undefined { return id ? this.state.containers.find((c) => c.id === id) : undefined; }

  add(name: string, color: ContainerColor, icon = 'globe'): Container {
    const container = { id: uid(), name: name.trim() || 'New container', color, icon };
    this.state.containers.push(container);
    this.save();
    return container;
  }

  update(id: string, patch: Partial<Omit<Container, 'id'>>) {
    const c = this.state.containers.find((x) => x.id === id);
    if (!c) return;
    Object.assign(c, patch);
    if (patch.name !== undefined) c.name = patch.name.trim() || c.name;
    this.save();
  }

  remove(id: string) {
    this.state.containers = this.state.containers.filter((c) => c.id !== id);
    for (const [host, cid] of Object.entries(this.state.rules)) if (cid === id) delete this.state.rules[host];
    this.save();
  }

  rules(): Array<{ host: string; container: Container }> {
    return Object.entries(this.state.rules)
      .map(([host, id]) => ({ host, container: this.get(id) }))
      .filter((r): r is { host: string; container: Container } => Boolean(r.container))
      .sort((a, b) => a.host.localeCompare(b.host));
  }

  ruleFor(host: string): string | undefined {
    if (!host) return undefined;
    const parts = host.split('.');
    for (let i = 0; i < parts.length - 1; i++) {
      const hit = this.state.rules[parts.slice(i).join('.')];
      if (hit && this.get(hit)) return hit;
    }
    return undefined;
  }

  setRule(host: string, id: string | null) {
    if (id) this.state.rules[host] = id;
    else delete this.state.rules[host];
    this.save();
  }
}
