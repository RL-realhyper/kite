import type { nativeSettings } from '../lib/bridge';
import { KITE_PAGE_PREFS, KITE_WIDGETS, NATIVE_PREFS, engineName } from '../lib/native-prefs';
import { currentPlatform } from '../lib/platform';
import { androidCategories } from './android';
import type { Category, Row, Section } from './schema';

type Native = NonNullable<ReturnType<typeof nativeSettings>>;

const WORKING_ACTIONS = new Set(['open-whats-new', 'export-settings', 'import-settings', 'default-browser', 'profiles']);

const door = (icon: string, label: string, action: string, description?: string): Row => ({ kind: 'link', icon, label, action: `chrome:${action}`, description });

const DOORS: Record<string, Section> = {
  shield: { title: 'More Shield controls', rows: [
    door('shield', 'Shield for each site', 'kite/shield', 'Filter lists, sites with their own rules and the identity Kite shows.'),
  ] },
  privacy: { title: 'Your data', rows: [
    door('trash', 'Delete browsing data', 'settings/clearBrowserData', 'History, cookies, cached files and more.'),
    door('globe', 'Site permissions', 'settings/content', 'Camera, microphone, location, notifications and more.'),
  ] },
  passwords: { title: 'Your passwords', rows: [
    door('key', 'Saved passwords', 'password-manager/passwords', 'See, change and export what Kite remembers.'),
    door('lock', 'Password saving', 'kite/passwords', 'Kite saves your passwords encrypted. You can also lock them with a password only you know.'),
  ] },
  extensions: { title: 'Extensions', rows: [
    door('extensions', 'Your extensions', 'extensions', 'Turn them on or off, choose where they run, and add new ones.'),
    door('command', 'Extension shortcuts', 'extensions/shortcuts'),
  ] },
  downloads: { title: 'Your files', rows: [
    door('downloads', 'All downloads', 'kite/downloads', 'Everything you downloaded, with speed and progress.'),
    door('file', 'Look inside a file', 'kite/files', 'Preview text, tables, images and more without uploading anything.'),
  ] },
  a11y: { title: 'More accessibility', rows: [
    door('eye', 'All accessibility options', 'settings/accessibility', 'Captions, keyboard and reading options from Chromium.'),
  ] },
  performance: { title: 'Sites that stay awake', rows: [
    door('bolt', 'Always keep these sites active', 'settings/performance', 'Choose sites that Memory Saver never puts to sleep.'),
  ] },
  tabs: { title: 'Sets of tabs', rows: [
    door('layers', 'Workspaces', 'kite/workspaces', 'Keep separate sets of tabs and switch between them.'),
    door('note', 'Scratchpad', 'kite/scratchpad', 'Notes that stay encrypted on this device.'),
  ] },
  system: { title: 'More from the browser', rows: [
    door('settings', 'All browser settings', 'settings', 'Every Chromium setting, including site permissions and passwords.'),
    door('globe', 'Proxy', 'settings/system', 'Opens your computer’s proxy settings from Chromium’s system page.'),
    door('info', 'Version and engine details', 'version'),
  ] },
};

const LIVE_PAGES: Record<string, string> = { vpn: 'kite-vpn-page', sync: 'kite-sync-page' };

export function liveRow(row: Row, native: Native): Row | null {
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

function liveSections(category: Category, native: Native): Section[] {
  const page = LIVE_PAGES[category.id];
  if (page) return [{ title: '', bare: true, rows: [{ kind: 'widget', widget: page }] }];
  const sections = category.sections
    .map((section) => ({ ...section, rows: section.rows.map((row) => liveRow(row, native)).filter((row): row is Row => row !== null) }))
    .filter((section) => section.rows.length > 0);
  const doors = DOORS[category.id];
  if (!doors) return sections;
  return category.id === 'extensions' || category.id === 'passwords' ? [doors, ...sections] : [...sections, doors];
}

export function liveCategories(categories: Category[], native: Native): Category[] {
  if (currentPlatform() === 'android') return androidCategories(categories, native, liveRow);
  return categories.map((category) => ({ ...category, sections: liveSections(category, native) })).filter((category) => category.sections.length > 0);
}

export function isLocked(row: Row, native: Native): boolean {
  return 'key' in row && !native.isEditable(row.key);
}
