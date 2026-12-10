import versionText from '../../../engine/version.txt?raw';
import { currentChannel } from './channel';
import { isNewerFor, type ReleaseChannel } from './version-compare';

export type UpdateStatus = 'current' | 'available' | 'off' | 'offline';

export interface UpdateInfo {
  status: UpdateStatus;
  current: string;
  latest?: string;
  downloadUrl?: string;
  checkedAt: number;
}

interface Manifest {
  channel?: string;
  version?: string | null;
}

const MANIFEST_FILE: Record<ReleaseChannel, string> = { stable: 'releases.json', beta: 'releases.json', nightly: 'nightly.json' };

const coreVersion = versionText.trim();

export function installedVersion(channel: ReleaseChannel = currentChannel()): string {
  if (channel === 'stable') return coreVersion.replace(/-.*$/, '');
  if (channel === 'beta') return coreVersion;
  const built = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_KITE_VERSION;
  return built ?? `${coreVersion.replace(/-.*$/, '')}-nightly.0`;
}

export function updateSite(): string | null {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const site = env?.VITE_KITE_SITE_URL?.trim();
  return site ? site.replace(/\/$/, '') : null;
}

export async function checkForUpdate(enabled: boolean, fetchImpl: typeof fetch = fetch): Promise<UpdateInfo> {
  const channel = currentChannel();
  const current = installedVersion(channel);
  const checkedAt = Date.now();
  if (!enabled) return { status: 'off', current, checkedAt };
  const site = updateSite();
  if (!site) return { status: 'offline', current, checkedAt };
  try {
    const response = await fetchImpl(`${site}/${MANIFEST_FILE[channel]}`, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) return { status: 'offline', current, checkedAt };
    const manifest = (await response.json()) as Manifest;
    const latest = manifest.version ?? undefined;
    if (!isNewerFor(channel, current, latest)) return { status: 'current', current, latest, checkedAt };
    return { status: 'available', current, latest, downloadUrl: `${site}/download/`, checkedAt };
  } catch {
    return { status: 'offline', current, checkedAt };
  }
}
