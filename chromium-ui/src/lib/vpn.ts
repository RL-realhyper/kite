import { t, texts } from './words.ts';

export interface VpnRoute { location: string; transport: string; blocking: number }

export interface VpnSnapshot {
  ready: boolean;
  on: boolean;
  state: 'off' | 'connecting' | 'connected' | 'reconnecting' | 'failed';
  problem: string;
  country: string;
  city: string;
  server: string;
  verified: boolean;
  signedIn: boolean;
  device: string;
  sealed: boolean;
  expiry: number;
  route: Partial<VpnRoute>;
}

export interface VpnCity { code: string; name: string }
export interface VpnCountry { code: string; name: string; cities: VpnCity[] }

export const VPN_FILTERS = [
  { bit: 1, text: 'Block ads with Mullvad’s DNS' },
  { bit: 2, text: 'Block trackers with Mullvad’s DNS' },
  { bit: 4, text: 'Block malware with Mullvad’s DNS' },
] as const;

const PROBLEMS: Record<string, string> = texts({
  invalid_account: 'Mullvad doesn’t know this account number. Check it and try again.',
  too_many_devices: 'This account already has five devices. Sign one out on mullvad.net, then try again.',
  no_time_left: 'This account has no time left. Add time on mullvad.net, then connect again.',
  device_removed: 'This device was removed from your Mullvad account. Sign out here, then sign in again.',
  signed_out: 'Kite couldn’t open the saved account. Sign in again.',
  slow_down: 'Mullvad asked Kite to wait. Try again in a few minutes.',
  offline: 'Kite can’t reach Mullvad. Check your internet connection.',
  no_answer: 'The server didn’t answer. Kite keeps trying.',
  no_servers: 'There are no servers in this place right now. Pick another one.',
  not_protected: 'The connection didn’t leave through Mullvad, so Kite is not using it.',
  server_problem: 'Mullvad had a problem. Try again in a moment.',
  helper_problem: 'The VPN stopped working for a moment. Kite is starting it again.',
});

export const problemText = (problem: string): string => (problem ? t(PROBLEMS[problem] ?? 'Something went wrong with the VPN. Try again.') : '');

export function cleanAccount(input: string): string {
  const digits = input.replace(/[\s-]/g, '');
  return /^\d{16}$/.test(digits) ? digits : '';
}

export function timeLeft(expiry: number, now = Date.now()): string {
  if (!expiry) return '';
  const days = Math.floor((expiry * 1000 - now) / 86_400_000);
  if (days < 0) return t('No time left');
  if (days === 0) return t('Less than a day left');
  return t(days === 1 ? '{0} day left' : '{0} days left', days);
}

export function statusText(vpn: Pick<VpnSnapshot, 'state' | 'verified'>): string {
  if (vpn.state === 'connected') return t(vpn.verified ? 'Protected by Mullvad' : 'Connected');
  return t(texts({ off: 'Not connected', connecting: 'Connecting…', reconnecting: 'Reconnecting…', failed: 'Not connected' })[vpn.state]);
}

export const pagesArePaused = (vpn: Pick<VpnSnapshot, 'on' | 'state'>): boolean => vpn.on && vpn.state !== 'connected';

export function fullRoute(route: Partial<VpnRoute>): VpnRoute {
  return { location: route.location || 'fastest', transport: route.transport || 'auto', blocking: route.blocking ?? 0 };
}

export function placeOf(location: string, countries: VpnCountry[]): { country: string; city: string } {
  const country = countries.find((item) => item.code === location.split('-')[0]);
  if (!country) return { country: 'fastest', city: '' };
  return { country: country.code, city: country.cities.some((item) => item.code === location) ? location : '' };
}
