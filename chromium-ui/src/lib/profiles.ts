import { bridge } from './bridge';
import { accentToNative, addNativeListener, hasNativeSettings, sendWithPromise } from './native-prefs';
import { PROFILE_COLORS, type KiteProfile, type Profiles } from './profile-list';

const STORED = 'kite.profiles';
const listeners = new Set<(profiles: Profiles) => void>();

interface Sample { current: string; items: Array<Omit<KiteProfile, 'here'>> }

function readSample(): Sample {
  try {
    const stored = JSON.parse(localStorage.getItem(STORED) ?? '') as Sample;
    if (stored.items.length) return stored;
  } catch { localStorage.removeItem(STORED); }
  return { current: 'me', items: [{ id: 'me', name: 'Me', color: PROFILE_COLORS[0] }] };
}

async function sampleProfiles(): Promise<Profiles> {
  const prefs = await bridge().getPrefs();
  const { current, items } = readSample();
  return {
    canAdd: true,
    items: items.map((item) => item.id === current
      ? { ...item, name: String(prefs['profile.name'] || item.name), color: String(prefs['profile.color'] ?? item.color), here: true }
      : { ...item, here: false }),
  };
}

async function saveSample(profiles: Profiles): Promise<Profiles> {
  const items = profiles.items.map(({ id, name, color }) => ({ id, name, color }));
  localStorage.setItem(STORED, JSON.stringify({ current: profiles.items.find((item) => item.here)?.id ?? items[0].id, items } satisfies Sample));
  const next = await sampleProfiles();
  for (const listener of listeners) listener(next);
  return next;
}

export const readProfiles = (): Promise<Profiles> => (hasNativeSettings() ? sendWithPromise<Profiles>('kiteGetProfiles') : sampleProfiles());

export function onProfiles(listener: (profiles: Profiles) => void): () => void {
  if (hasNativeSettings()) return addNativeListener('kite-profiles-changed', (profiles) => listener(profiles as Profiles));
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function createProfile(name: string, color: string): Promise<Profiles> {
  if (hasNativeSettings()) return sendWithPromise<Profiles>('kiteCreateProfile', name, accentToNative(color));
  const { items, canAdd } = await sampleProfiles();
  return saveSample({ canAdd, items: [...items, { id: `p${Date.now()}`, name, color, here: false }] });
}

export async function openProfile(id: string): Promise<void> {
  if (hasNativeSettings()) {
    await sendWithPromise('kiteOpenProfile', id);
    return;
  }
  const { items, canAdd } = await sampleProfiles();
  const next = items.find((item) => item.id === id);
  if (!next) return;
  localStorage.setItem(STORED, JSON.stringify({ current: id, items: items.map(({ here: _, ...item }) => item) } satisfies Sample));
  await bridge().setPref('profile.name', next.name);
  await bridge().setPref('profile.color', next.color);
  await bridge().setPref('appearance.accent', next.color);
  await saveSample({ canAdd, items: items.map((item) => ({ ...item, here: item.id === id })) });
}

export async function removeProfile(id: string): Promise<Profiles> {
  if (hasNativeSettings()) return sendWithPromise<Profiles>('kiteRemoveProfile', id);
  const { items, canAdd } = await sampleProfiles();
  return saveSample({ canAdd, items: items.filter((item) => item.id !== id || item.here) });
}
