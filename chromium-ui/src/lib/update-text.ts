import { t, texts } from './words.ts';

export type UpdateStep = 'idle' | 'checking' | 'current' | 'available' | 'downloading' | 'installing' | 'password' | 'confirm' | 'ready' | 'installed' | 'problem';

export interface UpdateState { state: UpdateStep; problem: string; current: string; version: string; percent: number }

const PROBLEMS: Record<string, string> = texts({
  offline: 'Couldn’t reach Kite’s website to check. Try again later.',
  bad_signature: 'The list of versions wasn’t signed by Kite, so nothing was installed.',
  bad_manifest: 'The list of versions couldn’t be read. Try again later.',
  bad_file: 'The download was damaged or changed, so it wasn’t installed.',
  broken_download: 'The download stopped before it was finished. Check your connection and try again.',
  cannot_install_here: 'Kite can’t replace itself in this folder. Download the new version from the website.',
  not_allowed: 'Your system didn’t allow the installation. Try again, or download the new version from the website.',
});

const onAndroid = globalThis.navigator?.userAgent.includes('Android') ?? false;

export function updateText({ state, problem, version, percent }: UpdateState, android = onAndroid): string {
  if (state === 'problem' || (problem && PROBLEMS[problem])) return t(PROBLEMS[problem] ?? 'The update didn’t work. Try again later.');
  switch (state) {
    case 'checking': return t('Checking for updates…');
    case 'current': return t('You have the latest version.');
    case 'available': return android ? t('Version {0} is out. The first time, Android asks if Kite may install apps: allow it, then tap Update. Kite closes when it’s done, so open it again.', version) : t('Version {0} is out.', version);
    case 'downloading': return t('Downloading version {0}: {1}%', version, percent);
    case 'installing': return android ? t('Preparing version {0}. Android asks you to confirm it next. Kite closes when it’s done, so open it again.', version) : t('Checking and preparing version {0}…', version);
    case 'password': return t('Version {0} is downloaded. Your system asks for your password to install it.', version);
    case 'confirm': return t('Version {0} is downloaded. Android asks you to confirm the installation.', version);
    case 'ready': return t('Version {0} is ready. It installs when you close Kite.', version);
    case 'installed': return t('Version {0} is installed. Restart Kite to use it.', version);
    default: return '';
  }
}

export type UpdateAction = 'download' | 'install' | 'restart';

export function updateAction({ state, problem }: UpdateState): UpdateAction | undefined {
  if (problem === 'by_hand' || problem === 'cannot_install_here') return 'download';
  if (['available', 'password', 'confirm'].includes(state)) return 'install';
  return state === 'ready' || state === 'installed' ? 'restart' : undefined;
}
