import type { nativeSettings } from '../lib/bridge';
import type { Category, Row, Section } from './schema';

type Native = NonNullable<ReturnType<typeof nativeSettings>>;
type LiveRow = (row: Row, native: Native) => Row | null;

const KEYS = new Set([
  'shield.httpsMode', 'shield.cookies', 'shield.fingerprinting', 'shield.stripTrackingParams',
  'privacy.doNotTrack', 'privacy.preload', 'privacy.paymentCheck', 'privacy.secureDns', 'privacy.secureDnsCustom', 'privacy.webrtcPolicy',
  'passwords.offerToSave', 'passwords.autoSignIn', 'autofill.addresses', 'autofill.cards',
  'search.engine', 'search.suggestions',
  'languages.translate', 'languages.translateAuto',
  'system.updatesCheck', 'system.whatsNew',
]);
const WIDGETS = new Set(['kite-import-card', 'kite-about-card', 'kite-vane-account']);
const ACTIONS = new Set(['default-browser', 'export-settings', 'import-settings']);
const PAGES: Record<string, string> = { vpn: 'kite-vpn-page', sync: 'kite-sync-page' };

const door = (icon: string, label: string, screen: string, description?: string): Row => ({ kind: 'link', icon, label, action: `android:${screen}`, description });
const page = (icon: string, label: string, address: string, description?: string): Row => ({ kind: 'link', icon, label, action: `chrome:kite/${address}`, description });

const choice = (value: string, label: string) => ({ value, label });

const DOORS: Record<string, Section> = {
  appearance: { title: 'On this device', rows: [
    { kind: 'segmented', key: 'phone.theme', icon: 'sun', label: 'Theme', options: [choice('day', 'Day'), choice('night', 'Night'), choice('black', 'Black'), choice('auto', 'Auto')] },
    { kind: 'toggle', key: 'phone.photo', icon: 'image', label: 'New photo every day', description: 'From Unsplash, which can see your IP address.' },
    { kind: 'segmented', key: 'phone.bar', icon: 'browser', label: 'Address bar', options: [choice('bottom', 'Bottom'), choice('top', 'Top')] },
    door('home', 'Home page', 'homepage', 'What you see when you open Kite.'),
    door('plus', 'Toolbar shortcut', 'toolbar-shortcut', 'Choose the button next to the address bar.'),
  ] },
  tabs: { title: 'Tabs', rows: [
    page('layers', 'Containers', 'containers', 'Keep separate sign-ins on the same site.'),
    page('layers', 'Workspaces', 'workspaces', 'Keep separate sets of tabs and switch between them.'),
    door('tabs-horizontal', 'Tab options', 'tabs', 'Groups and tabs you haven’t used for a while.'),
  ] },
  privacy: { title: 'Your data', rows: [
    door('trash', 'Delete browsing data', 'clear-data', 'History, cookies, cached files and more.'),
    door('globe', 'Site permissions', 'sites', 'Camera, microphone, location, notifications and more.'),
    door('lock', 'More privacy options', 'privacy'),
  ] },
  passwords: { title: 'Your passwords', rows: [
    page('key', 'Saved passwords', 'passwords', 'See, change, add or delete them.'),
  ] },
  languages: { title: 'Languages', rows: [
    door('globe', 'Kite’s language and the languages you read', 'languages'),
  ] },
  downloads: { title: 'Downloads', rows: [
    door('downloads', 'Where files are saved', 'downloads'),
  ] },
  a11y: { title: 'Seeing', rows: [
    door('eye', 'Text size, zoom and captions', 'accessibility'),
  ] },
  system: { title: 'More', rows: [
    door('settings', 'All browser settings', 'all', 'Everything else, as Android shows it.'),
  ] },
};

function sectionsFor(category: Category, native: Native, live: LiveRow): Section[] {
  const own = PAGES[category.id];
  if (own) return [{ title: '', bare: true, rows: [{ kind: 'widget', widget: own }] }];
  const works = (row: Row) => {
    if (row.kind === 'widget') return WIDGETS.has(row.widget);
    if (row.kind === 'link' || row.kind === 'button') return ACTIONS.has(row.action);
    return KEYS.has(row.key);
  };
  const sections = category.sections
    .map((section) => ({ ...section, rows: section.rows.filter(works).map((row) => live(row, native)).filter((row): row is Row => row !== null) }))
    .filter((section) => section.rows.length > 0);
  const doors = DOORS[category.id];
  return doors ? [...sections, doors] : sections;
}

export function androidCategories(categories: Category[], native: Native, live: LiveRow): Category[] {
  return categories.map((category) => ({ ...category, sections: sectionsFor(category, native, live) })).filter((category) => category.sections.length > 0);
}

const withoutNote = ({ description: _, ...row }: Row): Row => row as Row;

export function phoneHome(categories: Category[]): Section[] {
  const open = (id: string, label?: string, icon?: string): Row[] => {
    const found = categories.find((category) => category.id === id);
    return found ? [{ kind: 'link', icon: icon ?? found.icon, label: label ?? found.title, action: `go:${id}` }] : [];
  };
  const search = categories.find(({ id }) => id === 'search')?.sections.flatMap(({ rows }) => rows) ?? [];
  const engine = search.filter((row) => row.kind === 'select').slice(0, 1).map((row) => withoutNote({ ...row, icon: 'search' }));
  const suggestions = search.filter((row) => row.kind === 'toggle').map((row): Row => ({ ...row, icon: 'sparkle', description: 'Your search engine sees what you type.' }));
  const groups: Section[] = [
    { title: 'Look', rows: DOORS.appearance.rows.map((row) => (row.kind === 'link' ? withoutNote(row) : row)) },
    { title: 'Privacy', rows: [...open('shield'), ...open('vpn'), ...open('privacy'), ...open('passwords', 'Passwords')] },
    { title: 'Search', rows: [...engine, ...suggestions, ...open('languages')] },
    { title: 'Browsing', rows: [...open('tabs', 'Tabs'), ...open('downloads'), ...open('a11y')] },
    { title: 'Kite', rows: [...open('sync'), ...open('vane'), ...open('start', 'Bring your bookmarks', 'bookmarks'), ...open('appearance', 'Save or load your setup', 'folder'), ...open('system'), ...open('about')] },
  ];
  return groups.filter(({ rows }) => rows.length > 0);
}
