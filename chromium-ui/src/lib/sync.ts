import { t, texts } from './words.ts';

export interface SyncTab { title: string; url: string }
export interface SyncDevice { id: string; name: string; system: string; seen: number; self?: boolean; tabs?: SyncTab[] }
export interface SyncOptions { folder: string; nearby: boolean; bookmarks: boolean; settings: boolean; tabs: boolean }

export interface SyncSnapshot {
  ready: boolean;
  unavailable?: boolean;
  on: boolean;
  waiting: boolean;
  problem: string;
  synced: number;
  folders?: boolean;
  devices: SyncDevice[];
  options: SyncOptions;
}

export const SYNC_KINDS = [
  { key: 'bookmarks', label: 'Bookmarks' },
  { key: 'settings', label: 'Settings and look' },
  { key: 'tabs', label: 'Open tabs' },
] as const;

const PROBLEMS: Record<string, string> = texts({
  wrong_code: 'That code isn’t right. Check all 12 words and their order.',
  folder_problem: 'Kite can’t use the shared folder. Check that it still exists and that you can save files in it.',
  store_problem: 'Kite couldn’t save the sync data on this device. Check that there’s free space.',
  network_problem: 'Kite couldn’t look for your devices on this network. The shared folder still works.',
  helper_problem: 'Sync stopped for a moment. Kite is starting it again.',
});

export const syncProblem = (problem: string): string => (problem ? t(PROBLEMS[problem] ?? 'Something went wrong with sync. Try again.') : '');

export const codeWords = (input: string): string[] => input.toLowerCase().split(/[^a-z]+/).filter(Boolean);

function ago(seen: number, now: number, [moment, minute, hour, hoursText, day, dayText]: readonly string[]): string {
  const minutes = Math.floor((now / 1000 - seen) / 60);
  if (minutes < 5) return t(moment);
  if (minutes < 60) return t(minute, minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? t(hour) : t(hoursText, hours);
  const days = Math.floor(hours / 24);
  return days === 1 ? t(day) : t(dayText, days);
}

const SEEN = texts(['Seen just now', 'Seen {0} minutes ago', 'Seen an hour ago', 'Seen {0} hours ago', 'Seen yesterday', 'Seen {0} days ago'] as const);
const SYNCED = texts(['Last synced just now.', 'Last synced {0} minutes ago.', 'Last synced an hour ago.', 'Last synced {0} hours ago.', 'Last synced yesterday.', 'Last synced {0} days ago.'] as const);

export const seenText = (seen: number, now = Date.now()): string => ago(seen, now, SEEN);

export function syncStatus(sync: SyncSnapshot, now = Date.now()): string {
  if (!sync.options.nearby && !sync.options.folder) return t('Choose at least one way for your devices to reach each other.');
  if (sync.waiting) return t('Waiting for one of your other devices. Keep Kite open on it.');
  if (sync.devices.length < 2) return t('Add another device to start syncing.');
  return sync.synced ? ago(sync.synced, now, SYNCED) : t('Ready. Kite syncs when it finds your other devices.');
}

export const safeTabs = (device: SyncDevice): SyncTab[] => (device.tabs ?? []).filter((tab) => /^https?:\/\//i.test(tab.url));
