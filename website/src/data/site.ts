import brand from '../../../brand.json';

export const site = {
  name: brand.productName,
  tagline: brand.tagline,
  company: brand.company,
  social: brand.social,
  vpnDisclaimer: brand.vpnDisclaimer,
  version: '0.1.0',
  description: 'Kite blocks ads and trackers from the moment you open it, needs no account and collects nothing about you. Free and open source, for Windows, macOS, Linux and Android.',
  linkTitle: 'Kite: a private browser that’s nice to look at',
  linkPicture: { path: '/og.png?v=2', width: 1200, height: 630, text: 'Kite’s window with a new tab open under the words “The browser that feels like flying”, and a blue kite beside it' },
};

export const nav = [
  { label: 'Product', items: [
    { href: '/demo/', icon: 'browser', label: 'First look', body: 'Kite’s new tab page, right on this website' },
    { href: '/features/', icon: 'sparkle', label: 'Features', body: 'Everything Kite does, and what’s still coming' },
    { href: '/privacy/', icon: 'shield-check', label: 'Privacy', body: 'What Kite protects you from, in plain words' },
    { href: '/vpn/', icon: 'vpn', label: 'VPN', body: 'Bring your own Mullvad account' },
    { href: '/security/', icon: 'lock', label: 'Security', body: 'How Kite stays safe, and how to report a problem' },
    { href: '/status/', icon: 'check', label: 'What works today', body: 'Checked, not tested yet, or only planned' },
  ] },
  { label: 'Compare', href: '/compare/' },
  { label: 'Help', items: [
    { href: '/docs/', icon: 'browser', label: 'Install guides', body: 'Windows, macOS, Linux and Android' },
    { href: '/docs/switch/', icon: 'forward', label: 'Move to Kite', body: 'Bring your bookmarks from another browser' },
    { href: '/docs/faq/', icon: 'help', label: 'Questions', body: 'Short answers, and fixes when something breaks' },
    { href: '/docs/errors/', icon: 'warning', label: 'Error codes', body: 'What a code means, and how to fix it' },
    { href: '/docs/verify/', icon: 'check', label: 'Verify a download', body: 'Make sure a file is really ours' },
    { href: '/docs/build/', icon: 'code', label: 'Build it yourself', body: 'Make Kite from its source code' },
    { href: '/press/', icon: 'reader', label: 'Press kit', body: 'Logos and colours for writing about Kite' },
  ] },
  { label: 'Source', href: '/source/' },
  { label: 'Changelog', href: '/changelog/' },
];

export const footerLinks = [
  { href: '/download/', label: 'Download' },
  { href: '/demo/', label: 'First look' },
  { href: '/status/', label: 'What works today' },
  { href: '/compare/', label: 'Compare' },
  { href: '/privacy/', label: 'Privacy' },
  { href: '/security/', label: 'Security' },
  { href: '/docs/', label: 'Docs' },
  { href: '/source/', label: 'Source code' },
  { href: '/press/', label: 'Press' },
  { href: '/about/', label: 'About' },
];
