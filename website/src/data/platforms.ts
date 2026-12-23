import releases from '../../public/releases.json';
import nightlyReleases from '../../public/nightly.json';

export interface ReleaseFile { platform: 'windows' | 'macos' | 'linux' | 'android'; arch: 'x64' | 'arm64' | 'universal'; kind: string; name: string; url: string; size: number; sha256: string }
export type ReleaseChannel = 'beta' | 'nightly' | 'stable';
export interface Releases { channel: ReleaseChannel; version: string | null; date: string | null; files: ReleaseFile[] }

export const release = releases as Releases;
export const nightly = nightlyReleases as Releases;
export const isOut = release.files.length > 0;
export const isBeta = release.channel === 'beta';
export const productName = isBeta ? 'Kite Beta' : 'Kite';

export const platforms = [
  { id: 'macos', name: 'macOS', formats: 'Apple silicon & Intel · .dmg', note: 'Unsigned (no paid Apple account), so the first launch needs “Open Anyway”.', guide: '/docs/install-macos/' },
  { id: 'windows', name: 'Windows', formats: 'x64 & Arm64 · Installer, MSI, ZIP', note: 'Unsigned, so SmartScreen shows “More info → Run anyway”.', guide: '/docs/install-windows/' },
  { id: 'linux', name: 'Linux', formats: 'x64 & Arm64 · AppImage, deb, rpm, Flatpak', note: 'Checksums and build attestations for every file.', guide: '/docs/install-linux/' },
  { id: 'android', name: 'Android', formats: 'Phones & tablets · Android 10 or newer · APK', note: 'Not on the Play Store, so Android asks you to allow the install.', guide: '/docs/install-android/' },
] as const;

export type PlatformId = (typeof platforms)[number]['id'];
export type Arch = 'x64' | 'arm64';

export interface Installer { kind: string; name: string; ext: string; description: string; recommended?: boolean; arches: Arch[] }

export const archLabels: Record<PlatformId, Record<Arch, string>> = {
  windows: { x64: 'x64', arm64: 'Arm64' },
  macos: { arm64: 'Apple silicon', x64: 'Intel' },
  linux: { x64: 'x86_64', arm64: 'Arm64' },
  android: { arm64: 'Phones & tablets (Arm64)', x64: 'Chromebooks & emulators (x86_64)' },
};

export const installers: Record<PlatformId, Installer[]> = {
  windows: [
    { kind: 'setup', name: 'Installer', ext: '.exe', recommended: true, arches: ['x64', 'arm64'], description: 'The easiest option. Installs just for you, with no admin rights.' },
    { kind: 'msi', name: 'MSI package', ext: '.msi', arches: ['x64', 'arm64'], description: 'For IT teams and silent installs across many PCs.' },
    { kind: 'zip', name: 'Portable', ext: '.zip', arches: ['x64', 'arm64'], description: 'Unzip anywhere and run chrome.exe from the folder. Nothing is installed.' },
  ],
  macos: [
    { kind: 'dmg', name: 'Disk image', ext: '.dmg', recommended: true, arches: ['arm64', 'x64'], description: 'Open it and drag Kite into Applications. Pick Apple silicon for M-series Macs and Intel for older ones.' },
  ],
  linux: [
    { kind: 'appimage', name: 'AppImage', ext: '.AppImage', recommended: true, arches: ['x64', 'arm64'], description: 'Runs on almost any distribution. Make it executable and open it; nothing is installed.' },
    { kind: 'tarball', name: 'Tarball', ext: '.tar.xz', arches: ['x64', 'arm64'], description: 'Unpack anywhere and run kite. Good for custom setups.' },
    { kind: 'deb', name: 'Debian package', ext: '.deb', arches: ['x64', 'arm64'], description: 'For Debian, Ubuntu, Mint and other apt-based systems.' },
    { kind: 'rpm', name: 'RPM package', ext: '.rpm', arches: ['x64', 'arm64'], description: 'For Fedora, openSUSE and other dnf- or zypper-based systems.' },
    { kind: 'flatpak', name: 'Flatpak', ext: '.flatpak', arches: ['x64', 'arm64'], description: 'Sandboxed install that works the same on every distribution.' },
  ],
  android: [
    { kind: 'apk', name: 'APK', ext: '.apk', recommended: true, arches: ['arm64', 'x64'], description: 'For Android phones and tablets. Almost every phone needs Arm64; pick x86_64 only for Chromebooks with Intel or AMD chips and for emulators.' },
  ],
};

export function fileFor(platform: string, kind: string, arch: Arch) {
  return release.files.find((f) => f.platform === platform && f.kind === kind && f.arch === arch);
}

export function filesFor(platform: string) {
  return release.files.filter((f) => f.platform === platform);
}
