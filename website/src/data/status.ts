export type State = 'works' | 'written' | 'planned' | 'none';

export const updated = '21 December 2026';

export const systems = ['Linux', 'Windows', 'macOS', 'Android'] as const;

export const states: Record<State, { icon: string; label: string; meaning: string }> = {
  works: { icon: 'check', label: 'Works', meaning: 'It passed our checks in a finished build.' },
  written: { icon: 'code', label: 'Not tested yet', meaning: 'It’s written, but no finished build with it has been checked on that system.' },
  planned: { icon: 'sparkle', label: 'Planned', meaning: 'We want it, but it isn’t written yet.' },
  none: { icon: 'minus', label: 'Not available', meaning: 'It isn’t planned for that system right now.' },
};

const desktop = (linux: State, others: State, android: State): State[] => [linux, others, others, android];

export const groups: { title: string; rows: { label: string; note?: string; states: State[] }[] }[] = [
  { title: 'The browser', rows: [
    { label: 'Starts and opens websites', note: 'On Windows we have seen it install and start. Opening websites there hasn’t been checked yet.', states: desktop('works', 'written', 'written') },
    { label: 'Kite’s own installer', note: 'It installs, updates quietly and opens Kite on a clean Windows computer. Linux has packages instead.', states: ['none', 'works', 'written', 'none'] },
    { label: 'Kite’s new tab page', states: desktop('works', 'written', 'written') },
    { label: 'Themes and Kite’s settings page', states: desktop('works', 'written', 'planned') },
    { label: 'Cards for Shield, the VPN, workspaces and downloads', note: 'New. They open under their buttons, like in the preview.', states: desktop('written', 'written', 'none') },
    { label: 'Downloads with live speed', states: desktop('written', 'written', 'planned') },
    { label: 'Workspaces', note: 'The page opens on Linux. Switching between sets of tabs hasn’t been checked yet.', states: desktop('written', 'written', 'planned') },
    { label: 'Kite’s pages in other languages', states: desktop('written', 'written', 'written') },
  ] },
  { title: 'Privacy', rows: [
    { label: 'Ad and tracker blocking', note: 'Checked with a well-known ad server.', states: desktop('works', 'written', 'written') },
    { label: 'No empty boxes where ads were', states: desktop('works', 'written', 'written') },
    { label: 'YouTube without ads', note: 'It worked in our tests in another Chromium browser, not inside Kite yet.', states: desktop('written', 'written', 'written') },
    { label: 'Fingerprinting protection', states: desktop('works', 'written', 'written') },
    { label: 'Tracking codes removed from links', states: desktop('works', 'written', 'written') },
    { label: 'Mullvad VPN', note: 'The tunnel passes our tests outside the browser. It hasn’t been tried with a real account.', states: desktop('written', 'written', 'planned') },
  ] },
  { title: 'Your things', rows: [
    { label: 'Import from Chrome, Edge, Brave, Firefox or a bookmark file', states: desktop('written', 'written', 'none') },
    { label: 'Sync without an account', states: desktop('written', 'written', 'planned') },
    { label: 'Chrome Web Store extensions', states: desktop('written', 'written', 'none') },
    { label: 'Translating pages', note: 'On your device; the files for a language are downloaded once.', states: desktop('written', 'written', 'none') },
    { label: 'Container tabs', states: desktop('written', 'written', 'planned') },
    { label: 'A master password for your saved logins', states: desktop('written', 'written', 'planned') },
    { label: 'Saving your settings to a file', states: desktop('written', 'written', 'planned') },
    { label: 'Automatic updates', states: desktop('written', 'written', 'planned') },
  ] },
];
