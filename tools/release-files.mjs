import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = 'RL-realhyper/kite';

const KINDS = [
  [/-setup\.exe$/, 'windows', 'setup'],
  [/\.msi$/, 'windows', 'msi'],
  [/-windows-[^/]*\.zip$/, 'windows', 'zip'],
  [/\.dmg$/, 'macos', 'dmg'],
  [/\.AppImage$/, 'linux', 'appimage'],
  [/\.tar\.xz$/, 'linux', 'tarball'],
  [/\.deb$/, 'linux', 'deb'],
  [/\.rpm$/, 'linux', 'rpm'],
  [/\.flatpak$/, 'linux', 'flatpak'],
  [/\.apk$/, 'android', 'apk'],
];

const COMMON_ARCH = { windows: 'x64', macos: 'arm64', linux: 'x64', android: 'arm64' };

const archOf = (name) => (/aarch64|arm64/i.test(name) ? 'arm64' : /x86[_-]64|x64|amd64/i.test(name) ? 'x64' : null);

export function fileFrom(asset) {
  const match = KINDS.find(([pattern]) => pattern.test(asset.name));
  const arch = archOf(asset.name);
  const sha256 = /^sha256:([0-9a-f]{64})$/.exec(asset.digest ?? '')?.[1];
  const direct = asset.browser_download_url?.startsWith(`https://github.com/${REPO}/releases/download/`);
  if (!match || !arch || !sha256 || !direct) return null;
  return { platform: match[1], arch, kind: match[2], name: asset.name, url: asset.browser_download_url, size: asset.size, sha256 };
}

const orderOf = (file) => KINDS.findIndex(([, platform, kind]) => platform === file.platform && kind === file.kind) * 2 + (file.arch === COMMON_ARCH[file.platform] ? 0 : 1);

const filesOf = (releases) => releases.flatMap((release) => release.assets.map(fileFrom)).filter(Boolean).sort((a, b) => orderOf(a) - orderOf(b));

const newestFirst = (a, b) => b.published_at.localeCompare(a.published_at);

const empty = (channel) => ({ channel, version: null, date: null, files: [] });

export function manifests(all) {
  const published = all.filter((release) => !release.draft && release.published_at).sort(newestFirst);
  const versioned = published.filter((release) => /^v\d+\.\d+\.\d+(-beta\.\d+)?$/.test(release.tag_name));
  const main = versioned.find((release) => !release.tag_name.includes('-')) ?? versioned[0];
  const files = main ? filesOf([main]) : [];
  const nights = published.filter((release) => /^nightly-(android|linux|macos|windows)$/.test(release.tag_name) && !(main && release.published_at < main.published_at));
  const nightFiles = files.length ? filesOf(nights) : [];
  return {
    releases: files.length
      ? { channel: main.tag_name.includes('-') ? 'beta' : 'stable', version: main.tag_name.slice(1), date: main.published_at.slice(0, 10), files }
      : empty('stable'),
    nightly: nightFiles.length
      ? { channel: 'nightly', version: /\d+\.\d+\.\d+-nightly\.\d+/.exec(nights[0].name)?.[0] ?? null, date: nights[0].published_at.slice(0, 10), files: nightFiles }
      : empty('nightly'),
  };
}

async function main() {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'kite-website' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const reply = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=100`, { headers });
  if (!reply.ok) throw new Error(`GitHub answered ${reply.status}`);
  const result = manifests(await reply.json());
  const folder = join(dirname(fileURLToPath(import.meta.url)), '..', 'website', 'public');
  for (const [name, manifest] of Object.entries(result)) {
    writeFileSync(join(folder, `${name}.json`), `${JSON.stringify(manifest, null, 2)}\n`);
    console.log(`${name}: ${manifest.version ?? 'nothing published yet'}, ${manifest.files.length} files`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
