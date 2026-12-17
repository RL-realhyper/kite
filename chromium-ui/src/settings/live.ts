import type { nativeSettings } from '../lib/bridge';
import { KITE_PAGE_PREFS, KITE_WIDGETS, NATIVE_PREFS, engineName } from '../lib/native-prefs';
import type { Category, Row, Section } from './schema';

type Native = NonNullable<ReturnType<typeof nativeSettings>>;

const WORKING_ACTIONS = new Set(['open-whats-new', 'export-settings', 'import-settings']);

const BROWSER_LINKS: Section = {
  title: 'More from the browser',
  rows: [
    { kind: 'link', label: 'Import bookmarks, passwords and settings', description: 'From another browser on this device or a bookmarks file.', action: 'chrome:settings/importData', icon: 'downloads' },
    { kind: 'link', label: 'Workspaces', description: 'Keep separate sets of tabs and switch between them.', action: 'chrome:kite/workspaces', icon: 'layers' },
    { kind: 'link', label: 'Shield and site identity', description: 'Block ads and trackers, and choose which browser a site sees.', action: 'chrome:kite/shield', icon: 'shield' },
    { kind: 'link', label: 'Sync', description: 'Share bookmarks, settings and open tabs between your devices, without an account.', action: 'chrome:kite/sync', icon: 'cloud' },
    { kind: 'link', label: 'VPN', description: 'Send Kite’s traffic through your own Mullvad account.', action: 'chrome:kite/vpn', icon: 'vpn' },
    { kind: 'link', label: 'Master password', description: 'Lock your saved passwords with a password only you know.', action: 'chrome:kite/passwords', icon: 'key' },
    { kind: 'link', label: 'Scratchpad', description: 'Notes that stay encrypted on this device.', action: 'chrome:kite/scratchpad', icon: 'note' },
    { kind: 'link', label: 'Look inside a file', description: 'Preview text, tables, images and more without uploading anything.', action: 'chrome:kite/files', icon: 'file' },
    { kind: 'link', label: 'All browser settings', description: 'Every Chromium setting, including site permissions, passwords and profiles.', action: 'chrome:settings', icon: 'settings' },
    { kind: 'link', label: 'Version and engine details', action: 'chrome:version', icon: 'info' },
  ],
};

function liveRow(row: Row, native: Native): Row | null {
  if (row.kind === 'widget') return KITE_WIDGETS.has(row.widget) ? row : null;
  if (row.kind === 'link' || row.kind === 'button') return WORKING_ACTIONS.has(row.action) ? row : null;
  if (!('key' in row)) return null;
  if (row.key === 'search.engine' && row.kind === 'select') {
    const engines = native.searchEngines();
    return engines.length ? { ...row, options: engines.map((e) => ({ value: engineName(e), label: e.name })) } : null;
  }
  if (KITE_PAGE_PREFS.has(row.key)) return row;
  const mapping = NATIVE_PREFS[row.key];
  if (!mapping || !native.isAvailable(row.key)) return null;
  if (mapping.choices && 'options' in row) {
    const options = row.options.filter((o) => mapping.choices!.includes(o.value));
    return options.length > 1 ? { ...row, options } : null;
  }
  return row;
}

export function liveCategories(categories: Category[], native: Native): Category[] {
  const result: Category[] = [];
  for (const category of categories) {
    const sections = category.sections
      .map((section) => ({ ...section, rows: section.rows.map((r) => liveRow(r, native)).filter((r): r is Row => r !== null) }))
      .filter((section) => section.rows.length > 0);
    if (category.id === 'start') sections.unshift(BROWSER_LINKS);
    if (sections.length) result.push({ ...category, sections });
  }
  return result;
}

export function isLocked(row: Row, native: Native): boolean {
  return 'key' in row && !native.isEditable(row.key);
}
