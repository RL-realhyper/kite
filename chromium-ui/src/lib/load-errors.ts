export type LoadError = 'offline' | 'dns' | 'refused' | 'timeout' | 'certificate' | 'blocked' | 'crashed';

export interface ErrorCopy { icon: string; title: string; body: string; tips: string[]; code: string; action: string }

export const LOAD_ERRORS: Record<LoadError, ErrorCopy> = {
  offline: { icon: 'cloud', title: 'No wind right now', body: 'This device isn’t connected to the internet.', tips: ['Check your Wi-Fi or cable', 'Turn airplane mode off', 'Saved pages and local files still open'], code: 'ERR_INTERNET_DISCONNECTED', action: 'Try again' },
  dns: { icon: 'globe', title: 'That address leads nowhere', body: 'Kite couldn’t find a site called {host}.', tips: ['Check the address for typos', 'The site may have moved or closed', 'If other sites fail too, check your DNS setting'], code: 'ERR_NAME_NOT_RESOLVED', action: 'Try again' },
  refused: { icon: 'exit', title: 'The site turned us away', body: '{host} refused the connection.', tips: ['The site may be down for a moment', 'A firewall or VPN may be in the way'], code: 'ERR_CONNECTION_REFUSED', action: 'Try again' },
  timeout: { icon: 'history', title: 'Still waiting for an answer', body: '{host} took too long to respond.', tips: ['The site may be busy', 'Your connection may be slow', 'Try again in a minute'], code: 'ERR_CONNECTION_TIMED_OUT', action: 'Try again' },
  certificate: { icon: 'warning', title: 'This connection isn’t safe', body: 'Kite can’t confirm that this is really {host}. Someone could be trying to read what you send.', tips: ['Don’t enter passwords or card details', 'Check that your device’s clock is right', 'On public Wi-Fi, sign in to the network first'], code: 'ERR_CERT_DATE_INVALID', action: 'Go back' },
  blocked: { icon: 'shield-check', title: 'Shield stopped this page', body: '{host} is on one of your filter lists, so Kite didn’t connect to it.', tips: ['Only continue if you trust the site', 'You can change this per site in the Shield panel'], code: 'ERR_BLOCKED_BY_SHIELD', action: 'Go back' },
  crashed: { icon: 'bolt', title: 'This tab lost its string', body: 'The page stopped working. Your other tabs are fine.', tips: ['Reload to bring it back', 'Close tabs you don’t need if memory is low'], code: 'TAB_CRASHED', action: 'Reload' },
};

const MISSING: LoadError[] = ['dns', 'refused', 'timeout'];

export interface OlderCopies { latest: string; all: string }

export function olderCopies(url: string, kind: LoadError): OlderCopies | null {
  if (!MISSING.includes(kind) || !/^https?:/i.test(url)) return null;
  const address = new URL(url);
  if (!address.hostname.includes('.') || /^[\d.]+$/.test(address.hostname) || address.hostname.startsWith('[')) return null;
  address.username = '';
  address.password = '';
  address.hash = '';
  return { latest: `https://web.archive.org/web/${address.href}`, all: `https://web.archive.org/web/*/${address.href}` };
}

const SAMPLES: Array<[RegExp, LoadError]> = [
  [/(^|\.)invalid$/, 'dns'], [/^refused\./, 'refused'], [/^slow\./, 'timeout'], [/^expired\./, 'certificate'], [/^(ads|tracker)\./, 'blocked'], [/^crash\./, 'crashed'],
];

export function errorFor(url: string, online: boolean): LoadError | null {
  const forced = /^kite:\/\/error\/([a-z]+)/.exec(url)?.[1];
  if (forced && forced in LOAD_ERRORS) return forced as LoadError;
  if (!/^https?:/i.test(url)) return null;
  let host = '';
  try { host = new URL(url).hostname; } catch { return 'dns'; }
  if (!online) return 'offline';
  return SAMPLES.find(([pattern]) => pattern.test(host))?.[1] ?? null;
}
