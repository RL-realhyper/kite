import { t, texts } from './words.ts';

export interface VaneSnapshot {
  available: boolean;
  state: 'none' | 'starting' | 'waiting' | 'added';
  code: string;
  page: string;
  name: string;
  email: string;
  problem: string;
}

export const NO_VANE: VaneSnapshot = { available: false, state: 'none', code: '', page: '', name: '', email: '', problem: '' };

const PROBLEMS: Record<string, string> = texts({
  denied: 'You said no on the sign-in page, so nothing was added.',
  expired: 'The sign-in took too long. Start again.',
  offline: 'Kite can’t reach your Vane account. Check your internet connection.',
  server_problem: 'The Vane account page had a problem. Try again in a moment.',
  signed_out: 'Kite was signed out on your account page. Add the account again if you want it back.',
});

export const vaneProblem = (problem: string): string => (problem ? t(PROBLEMS[problem] ?? PROBLEMS.server_problem) : '');

const DEMO: Record<string, Partial<VaneSnapshot>> = {
  kiteVaneAdd: { state: 'waiting', code: 'WDJB-MJHT' },
  kiteVaneOpen: { state: 'added', name: 'Mira Holm', email: 'mira@example.com' },
};

export const demoVane = (message: string): VaneSnapshot => ({ ...NO_VANE, available: true, ...DEMO[message] });

export function initials(name: string, email: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : [words[0] ?? email];
  return letters.map((word) => [...word][0] ?? '').join('').toUpperCase();
}
