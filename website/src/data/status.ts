export type State = 'works' | 'broken' | 'written' | 'planned' | 'none';

export const updated = '31 December 2026';

export const systems = ['Linux', 'Windows', 'macOS', 'Android'] as const;

export const states: Record<State, { icon: string; label: string; meaning: string }> = {
  works: { icon: 'check', label: 'Works', meaning: 'It passed our checks in a finished build.' },
  broken: { icon: 'warning', label: 'Has a problem', meaning: 'It failed one of our checks in a finished build. The note says which.' },
  written: { icon: 'code', label: 'Not tested yet', meaning: 'It’s written, but no finished build with it has been checked on that system.' },
  planned: { icon: 'sparkle', label: 'Planned', meaning: 'We want it, but it isn’t written yet.' },
  none: { icon: 'minus', label: 'Not available', meaning: 'It isn’t planned for that system right now.' },
};

const desktop = (linux: State, others: State, android: State): State[] => [linux, others, others, android];

export const groups: { title: string; rows: { label: string; note?: string; states: State[] }[] }[] = [
  { title: 'The browser', rows: [
    { label: 'Starts and opens websites', note: 'On Linux, Windows and macOS with both kinds of processors, on Android on a phone and a tablet.', states: desktop('works', 'works', 'works') },
    { label: 'Kite’s own installer', note: 'On a clean Windows computer it installs, updates, repairs, moves and removes Kite. On a Mac the disk image opens and the copied app starts. Linux has packages instead.', states: ['none', 'works', 'works', 'none'] },
    { label: 'Kite’s new tab page', states: desktop('works', 'works', 'works') },
    { label: 'Themes and Kite’s settings page', note: 'Switching between day and night was checked on Linux and Android.', states: desktop('works', 'works', 'works') },
    { label: 'Cards for Shield, the VPN, workspaces and downloads', note: 'They open under their buttons.', states: desktop('works', 'written', 'none') },
    { label: 'Kite’s downloads page', note: 'The live speed hasn’t been checked yet.', states: desktop('works', 'works', 'works') },
    { label: 'Workspaces', note: 'The page opens on Linux. Switching between sets of tabs hasn’t been checked yet.', states: desktop('written', 'written', 'written') },
    { label: 'Screenshot tool', states: desktop('works', 'written', 'written') },
    { label: 'Profiles and languages in Kite’s settings', states: desktop('written', 'written', 'none') },
    { label: 'Kite’s pages in other languages', states: desktop('written', 'written', 'written') },
  ] },
  { title: 'Privacy', rows: [
    { label: 'Talking to nobody but Kite’s own update address', note: 'We recorded everything a fresh Kite sends by itself. On Linux and Android it was only getkite.pages.dev, to look for updates.', states: desktop('works', 'written', 'works') },
    { label: 'Ad and tracker blocking', note: 'Checked with a well-known ad server.', states: desktop('works', 'works', 'works') },
    { label: 'No empty boxes where ads were', states: desktop('works', 'works', 'works') },
    { label: 'YouTube without ads', note: 'One video played without ads inside Kite on Linux. YouTube refused two others, because it took our test computer for a bot. YouTube changes often, so this can stop working for a while.', states: desktop('works', 'written', 'written') },
    { label: 'Fingerprinting protection', states: desktop('works', 'works', 'written') },
    { label: 'WebRTC leak protection', note: 'Websites can’t read your IP address through the part of the browser made for calls. You can allow it for one site on a computer, or for all sites on Android.', states: desktop('works', 'works', 'written') },
    { label: 'Tracking codes removed from links', states: desktop('works', 'works', 'works') },
    { label: 'Hiding any part of a page', states: desktop('written', 'written', 'written') },
    { label: 'Mullvad VPN', note: 'The tunnel passes our tests outside the browser. It hasn’t been tried with a real account.', states: desktop('written', 'written', 'written') },
  ] },
  { title: 'Your things', rows: [
    { label: 'Import from Chrome, Edge, Brave, Firefox or a bookmark file', note: 'Bookmarks and history came over from Chrome and Brave. Firefox and bookmark files haven’t been checked yet. Android can only read bookmark files, because it keeps other apps’ data closed.', states: desktop('works', 'written', 'written') },
    { label: 'Sync without an account', states: desktop('written', 'written', 'written') },
    { label: 'Chrome Web Store extensions', note: 'The store opens on Linux and is allowed to install. We haven’t installed an extension in a test yet.', states: desktop('written', 'written', 'none') },
    { label: 'Translating pages', note: 'In our last test on Linux a German page turned into English on the device. You can’t use it yet, because we haven’t put the language files online.', states: desktop('works', 'written', 'written') },
    { label: 'Container tabs', note: 'Containers keep their cookies apart, also for links that open in a new tab.', states: desktop('works', 'written', 'written') },
    { label: 'Password saving', states: desktop('works', 'written', 'written') },
    { label: 'Saving your settings to a file', states: desktop('written', 'written', 'written') },
    { label: 'Automatic updates', note: 'On Windows a signed update arrives, a changed one is refused, and your tabs come back. On Android, Kite tells you about a new version and you tap to install it.', states: ['written', 'works', 'written', 'written'] },
  ] },
];
