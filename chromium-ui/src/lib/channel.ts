export type Channel = 'stable' | 'beta' | 'nightly';

export interface KitePalette {
  leftTop: string;
  leftBottom: string;
  rightTop: string;
  rightBottom: string;
}

export const CHANNEL_KITES: Record<Channel, KitePalette> = {
  stable: { leftTop: '#6FB1FF', leftBottom: '#4A8BFF', rightTop: '#4A8BFF', rightBottom: '#2F6BFF' },
  beta: { leftTop: '#CFC6FF', leftBottom: '#9C8CFF', rightTop: '#9C8CFF', rightBottom: '#7563F0' },
  nightly: { leftTop: '#6FB1FF', leftBottom: '#B3ACE4', rightTop: '#9FAEF0', rightBottom: '#F3A6C8' },
};

export const CHANNEL_NAMES: Record<Channel, string> = { stable: 'Kite', beta: 'Kite Beta', nightly: 'Kite Nightly' };

const isChannel = (value: unknown): value is Channel => value === 'stable' || value === 'beta' || value === 'nightly';

function topSearch(): string {
  try { return (window.top ?? window).location.search; } catch { return location.search; }
}

export function currentChannel(): Channel {
  const fromUrl = new URLSearchParams(topSearch()).get('channel');
  if (isChannel(fromUrl)) return fromUrl;
  const built = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_KITE_CHANNEL;
  return isChannel(built) ? built : 'stable';
}
