import assert from 'node:assert/strict';
import test from 'node:test';
import { fileFrom, manifests } from '../../tools/release-files.mjs';

const asset = (name, tag = 'v0.1.0-beta.1') => ({ name, size: 1000, digest: `sha256:${'a'.repeat(64)}`, browser_download_url: `https://github.com/RL-realhyper/kite/releases/download/${tag}/${name}` });
const release = (tag_name, names, more = {}) => ({ tag_name, name: tag_name, draft: false, published_at: '2026-12-17T10:00:00Z', assets: names.map((name) => asset(name, tag_name)), ...more });

test('every installer gets its platform, kind and processor', () => {
  const cases = {
    'kite-beta-0.1.0-beta.1-windows-x64-setup.exe': 'windows setup x64',
    'kite-beta-0.1.0-beta.1-windows-arm64.msi': 'windows msi arm64',
    'kite-beta-0.1.0-beta.1-windows-x64.zip': 'windows zip x64',
    'kite-beta-0.1.0-beta.1-macos-x86_64.dmg': 'macos dmg x64',
    'kite-beta-0.1.0-beta.1-aarch64.AppImage': 'linux appimage arm64',
    'kite-beta-0.1.0-beta.1-x86_64_linux.tar.xz': 'linux tarball x64',
    'kite-beta_0.1.0-beta.1_amd64.deb': 'linux deb x64',
    'kite-beta-0.1.0-beta.1-android-arm64.apk': 'android apk arm64',
    'kite-1.0.0-windows-x64-setup.exe': 'windows setup x64',
    'kite-1.0.0-macos-arm64.dmg': 'macos dmg arm64',
    'kite-1.0.0-x86_64_linux.tar.xz': 'linux tarball x64',
    'kite_1.0.0_arm64.deb': 'linux deb arm64',
    'kite-1.0.0-android-arm64.apk': 'android apk arm64',
  };
  for (const [name, expected] of Object.entries(cases)) {
    const file = fileFrom(asset(name));
    assert.equal(`${file.platform} ${file.kind} ${file.arch}`, expected);
    assert.match(file.url, /\/releases\/download\/.+/);
  }
});

test('checksum lists, files without a checksum and links elsewhere are left out', () => {
  assert.equal(fileFrom(asset('SHA256SUMS-windows')), null);
  assert.equal(fileFrom({ ...asset('kite-windows-x64-setup.exe'), digest: null }), null);
  assert.equal(fileFrom({ ...asset('kite-windows-x64-setup.exe'), browser_download_url: 'https://example.com/kite.exe' }), null);
});

test('a draft never reaches the website', () => {
  const result = manifests([release('v0.1.0-beta.1', ['kite-windows-x64-setup.exe'], { draft: true, published_at: null })]);
  assert.deepEqual(result.releases, { channel: 'stable', version: null, date: null, files: [] });
});

test('the newest beta is offered, with the most common download first', () => {
  const old = release('v0.1.0-beta.1', ['kite-windows-x64-setup.exe'], { published_at: '2026-12-01T10:00:00Z' });
  const { releases } = manifests([old, release('v0.1.0-beta.2', ['kite-windows-arm64-setup.exe', 'kite-windows-x64.zip', 'kite-windows-x64-setup.exe'])]);
  assert.equal(releases.version, '0.1.0-beta.2');
  assert.equal(releases.channel, 'beta');
  assert.deepEqual(releases.files.map((file) => file.name), ['kite-windows-x64-setup.exe', 'kite-windows-arm64-setup.exe', 'kite-windows-x64.zip']);
});

test('nightlies stay off the website until a first release is out', () => {
  const night = release('nightly-linux', ['kite-nightly-x86_64.AppImage'], { name: 'Kite Nightly 0.1.0-nightly.20261217 for Linux' });
  assert.deepEqual(manifests([night]).nightly, { channel: 'nightly', version: null, date: null, files: [] });
  assert.equal(manifests([night, release('v0.1.0-beta.1', ['kite-windows-x64-setup.exe'])]).nightly.files.length, 1);
});

test('a finished release wins over a beta, and nightlies stay apart', () => {
  const result = manifests([
    release('v1.0.0', ['kite-macos-arm64.dmg']),
    release('v1.1.0-beta.1', ['kite-macos-arm64.dmg'], { published_at: '2026-12-20T10:00:00Z' }),
    release('nightly-linux', ['kite-nightly-x86_64.AppImage'], { name: 'Kite Nightly 1.1.0-nightly.20261217 for Linux' }),
  ]);
  assert.equal(result.releases.channel, 'stable');
  assert.equal(result.releases.version, '1.0.0');
  assert.equal(result.nightly.version, '1.1.0-nightly.20261217');
  assert.equal(result.nightly.files.length, 1);
});
