import brand from '../../../brand.json';

export const site = {
  name: brand.productName,
  tagline: brand.tagline,
  company: brand.company,
  social: brand.social,
  vpnDisclaimer: brand.vpnDisclaimer,
  version: '0.1.0',
  description: 'Kite is a private, calm, Chromium-based browser for Windows, macOS, Linux and Android. It blocks trackers, resists fingerprinting, encrypts your data and lets you make it yours.',
};

export const nav = [
  { href: '/features/', label: 'Features' },
  { href: '/privacy/', label: 'Privacy' },
  { href: '/vpn/', label: 'VPN' },
  { href: '/docs/', label: 'Docs' },
  { href: '/source/', label: 'Source' },
  { href: '/changelog/', label: 'Changelog' },
];

export const footerLinks = [
  { href: '/download/', label: 'Download' },
  { href: '/privacy/', label: 'Privacy' },
  { href: '/security/', label: 'Security' },
  { href: '/docs/', label: 'Docs' },
  { href: '/source/', label: 'Source code' },
  { href: '/press/', label: 'Press' },
  { href: '/about/', label: 'About' },
];
