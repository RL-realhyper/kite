import releases from '../../public/releases.json';
import nightlyReleases from '../../public/nightly.json';

export interface ReleaseFile { platform: 'windows' | 'macos' | 'linux'; arch: 'x64' | 'arm64' | 'universal'; kind: string; name: string; url: string; size: number; sha256: string }
export type ReleaseChannel = 'beta' | 'nightly' | 'stable';
export interface Releases { channel: ReleaseChannel; version: string | null; date: string | null; files: ReleaseFile[] }

export const release = releases as Releases;
export const nightly = nightlyReleases as Releases;
export const isBeta = release.channel === 'beta';
export const productName = isBeta ? 'Kite Beta' : 'Kite';

export const platforms = [
  { id: 'macos', name: 'macOS', formats: 'Apple silicon & Intel · .dmg', note: 'Unsigned (no paid Apple account), so the first launch needs “Open Anyway”.', guide: '/docs/install-macos/' },
  { id: 'windows', name: 'Windows', formats: 'x64 & Arm64 · Installer, MSI, ZIP', note: 'Unsigned, so SmartScreen shows “More info → Run anyway”.', guide: '/docs/install-windows/' },
  { id: 'linux', name: 'Linux', formats: 'x64 & Arm64 · AppImage, deb, rpm, Flatpak', note: 'Checksums and build attestations for every file.', guide: '/docs/install-linux/' },
] as const;

export function filesFor(platform: string) {
  return release.files.filter((f) => f.platform === platform);
}
