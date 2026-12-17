import brand from '../../../brand.json';

export const site = {
  name: brand.productName,
  tagline: brand.tagline,
  company: brand.company,
  social: brand.social,
  vpnDisclaimer: brand.vpnDisclaimer,
  version: '0.1.0',
  description: 'Kite is a private, calm, Chromium-based browser for Windows, macOS, Linux and Android. It blocks trackers, resists fingerprinting and lets you make it yours.',
};

export const nav = [
  { label: 'Product', items: [
    { href: '/features/', icon: 'sparkle', label: 'Features', body: 'Everything Kite does, and what’s still coming' },
    { href: '/privacy/', icon: 'shield-check', label: 'Privacy', body: 'What Kite protects you from, in plain words' },
    { href: '/vpn/', icon: 'vpn', label: 'VPN', body: 'Bring your own Mullvad account' },
    { href: '/security/', icon: 'lock', label: 'Security', body: 'How Kite stays safe, and how to report a problem' },
  ] },
  { label: 'Compare', href: '/compare/' },
  { label: 'Help', items: [
    { href: '/docs/', icon: 'browser', label: 'Install guides', body: 'Windows, macOS, Linux and Android' },
    { href: '/docs/faq/', icon: 'help', label: 'Questions', body: 'Short answers, and fixes when something breaks' },
    { href: '/docs/verify/', icon: 'check', label: 'Verify a download', body: 'Make sure a file is really ours' },
    { href: '/docs/build/', icon: 'code', label: 'Build it yourself', body: 'Make Kite from its source code' },
  ] },
  { label: 'Source', href: '/source/' },
  { label: 'Changelog', href: '/changelog/' },
];

export const footerLinks = [
  { href: '/download/', label: 'Download' },
  { href: '/compare/', label: 'Compare' },
  { href: '/privacy/', label: 'Privacy' },
  { href: '/security/', label: 'Security' },
  { href: '/docs/', label: 'Docs' },
  { href: '/source/', label: 'Source code' },
  { href: '/press/', label: 'Press' },
  { href: '/about/', label: 'About' },
];
