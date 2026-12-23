import { isOut } from './platforms';

export type Verdict = 'yes' | 'part' | 'no' | 'soon';
export type Cell = [Verdict, string];
export interface Row { label: string; cells: Cell[] }

export const checked = '17 December 2026';

export const others = [
  { id: 'chrome', name: 'Chrome', ads: 5, note: 'Chrome shows the ads and lets trackers use cookies across sites.', card: 'Fast, polished and works everywhere. But it’s made by an advertising company, and it leaves ads, trackers and cross-site cookies alone unless you change things.' },
  { id: 'edge', name: 'Edge', ads: 5, note: 'Edge stops some known trackers, but the ads stay.', card: 'Comes with Windows and blocks some trackers. The ads stay, some usage data is always sent to Microsoft, and the free VPN and sync need a Microsoft account.' },
  { id: 'firefox', name: 'Firefox', ads: 5, note: 'Firefox keeps cookies apart for each site, but the ads stay.', card: 'Independent, open source and good at keeping sites apart. It doesn’t block ads by itself, sends usage data unless you turn it off, and shows sponsors on the new tab page.' },
  { id: 'safari', name: 'Safari', ads: 5, note: 'Safari limits known trackers, but the ads stay.', card: 'Made to fit Apple devices, and strict about cross-site cookies. It only runs on Apple devices, and it doesn’t block ads unless you add an app for it.' },
  { id: 'brave', name: 'Brave', ads: 0, note: 'Brave blocks these ads too, so both sides look the same.', card: 'The closest to Kite: it blocks ads and trackers from the start and has been around for years. It also has sponsored new-tab pictures, crypto features and its own paid VPN, which Kite doesn’t.' },
] as const;

const mine = (after: Cell, before: Cell): Cell => (isOut ? after : before);

const every = (cell: Cell): Cell[] => others.map(() => cell);

export const groups: { title: string; rows: Row[] }[] = [
  { title: 'Privacy, without changing a setting', rows: [
    { label: 'Ads on websites', cells: [['yes', 'Blocked'], ['no', 'Shown'], ['no', 'Shown'], ['no', 'Shown'], ['no', 'Shown'], ['yes', 'Blocked']] },
    { label: 'Ads in YouTube videos', cells: [['yes', 'Blocked in our tests'], ['no', 'Shown'], ['no', 'Shown'], ['no', 'Shown'], ['no', 'Shown'], ['yes', 'Blocked']] },
    { label: 'Trackers', cells: [['yes', 'Blocked'], ['no', 'Allowed'], ['part', 'Some blocked'], ['part', 'Some blocked, more in Strict'], ['part', 'Known trackers limited'], ['yes', 'Blocked']] },
    { label: 'Cookies that follow you between sites', cells: [['yes', 'Blocked'], ['no', 'Allowed, except in Incognito'], ['part', 'Blocked for some trackers'], ['yes', 'Kept apart for each site'], ['yes', 'Blocked'], ['yes', 'Blocked']] },
    { label: 'Fingerprinting', cells: [['yes', 'Changes for each site'], ['no', 'No protection by default'], ['part', 'Some known scripts blocked'], ['part', 'Some protection, more in Strict'], ['part', 'Known scripts limited'], ['yes', 'Changes for each site']] },
    { label: 'Tracking codes in links', cells: [['yes', 'Removed when you open or copy'], ['no', 'Kept'], ['no', 'Kept'], ['part', 'Removed in Strict, or with Copy Clean Link'], ['part', 'Removed in Private Browsing'], ['yes', 'Removed when you open a link']] },
    { label: 'Usage data sent to the maker', cells: [['yes', 'None, ever'], ['part', 'Reports you can turn off'], ['no', 'Some is always sent'], ['part', 'Sent, unless you turn it off'], ['part', 'Follows your Apple settings'], ['part', 'Anonymous, can be turned off']] },
  ] },
  { title: 'Built in', rows: [
    { label: 'VPN', cells: [mine(['yes', 'With your own Mullvad account'], ['soon', 'With your own Mullvad account']), ['no', 'None'], ['part', '5 GB a month, with an account'], ['part', '50 GB a month in some countries, with an account'], ['part', 'Private Relay, with paid iCloud+'], ['part', 'Paid, from $9.99 a month']] },
    { label: 'Sync', cells: [mine(['yes', 'With a 12-word code, no account'], ['soon', 'With a 12-word code, no account']), ['part', 'Needs a Google account'], ['part', 'Needs a Microsoft account'], ['part', 'Needs a Mozilla account'], ['part', 'Needs an Apple account'], ['yes', 'With a code, no account']] },
    { label: 'Open source', cells: [['yes', 'All of it'], ['part', 'Built on open Chromium'], ['part', 'Built on open Chromium'], ['yes', 'All of it'], ['part', 'Only the engine'], ['yes', 'The whole browser']] },
  ] },
  { title: 'Where the others are ahead', rows: [
    { label: 'Ready to use today', cells: [mine(['yes', 'Yes'], ['no', 'Not yet']), ...every(['yes', 'Yes'])] },
    { label: 'Proven over time', cells: [['no', 'Brand new'], ['yes', 'Since 2008'], ['yes', 'Since 2015'], ['yes', 'Since 2004'], ['yes', 'Since 2003'], ['yes', 'Since 2016']] },
    { label: 'Updates itself', cells: [mine(['yes', 'Yes'], ['soon', 'Still being built']), ...every(['yes', 'Yes'])] },
    { label: 'Installers your computer trusts', cells: [['no', 'You’ll see a warning first'], ...every(['yes', 'Yes'])] },
    { label: 'Netflix and other protected video', cells: [['no', 'Not supported'], ...every(['yes', 'Yes'])] },
    { label: 'Extension store', cells: [mine(['yes', 'Chrome Web Store'], ['soon', 'Chrome Web Store']), ...every(['yes', 'Yes'])] },
    { label: 'iPhone and iPad', cells: [['no', 'Not available'], ...every(['yes', 'Yes'])] },
  ] },
];

export const sources = [
  ['Chrome: third-party cookies', 'https://support.google.com/chrome/answer/95647'],
  ['Chrome: error and crash reports', 'https://support.google.com/chrome/answer/96817'],
  ['Edge: tracking prevention', 'https://learn.microsoft.com/en-us/microsoft-edge/web-platform/tracking-prevention'],
  ['Edge: diagnostic data', 'https://support.microsoft.com/en-us/edge/learn-more-about-diagnostic-data-collection-in-microsoft-edge'],
  ['Firefox: tracking protection', 'https://support.mozilla.org/en-US/kb/enhanced-tracking-protection-firefox-desktop'],
  ['Firefox: fingerprinting', 'https://blog.mozilla.org/security/2026/11/10/open-research-stronger-privacy-making-firefox-users-harder-to-fingerprint/'],
  ['Firefox: built-in VPN', 'https://support.mozilla.org/en-US/kb/built-in-vpn'],
  ['Firefox: sponsors on the new tab page', 'https://support.mozilla.org/en-US/kb/sponsor-privacy'],
  ['Safari: private browsing', 'https://support.apple.com/guide/safari/browse-privately-ibrw1069/mac'],
  ['Safari 26: fingerprinting', 'https://webkit.org/blog/17333/webkit-features-in-safari-26-0/'],
  ['Brave: privacy features', 'https://brave.com/privacy-features/'],
  ['Brave: product analytics', 'https://support.brave.app/hc/en-us/articles/9140465918093'],
  ['Brave: sponsored images', 'https://support.brave.app/hc/en-us/articles/35182999599501'],
  ['Brave: VPN', 'https://brave.com/firewall-vpn/'],
] as const;
