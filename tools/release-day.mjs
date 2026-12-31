import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const PLAN = 'engine/rebuild/release.txt';
const PLANNED = /^release (\d+\.\d+\.\d+) at (\S+)(?: with apps since (\S+))?$/;
const EARLIEST_MINUTES = 100;
const LATEST_MINUTES = -180;
const WAKE_MINUTES = 90;
const LONGEST_NAP_MINUTES = 300;
const REPORT = 'https://github.com/RL-realhyper/kite/security/advisories/new';
const SITE = 'https://getkite.pages.dev';

const SYSTEMS = {
  linux: ['x86_64.AppImage', 'x86_64_linux.tar.xz', 'x86_64.deb', 'x86_64.rpm', 'x86_64.flatpak', 'aarch64.AppImage', 'aarch64_linux.tar.xz', 'aarch64.deb', 'aarch64.rpm'],
  windows: ['windows-x64-setup.exe', 'windows-x64.msi', 'windows-x64.zip', 'windows-arm64-setup.exe', 'windows-arm64.msi', 'windows-arm64.zip'],
  macos: ['macos-arm64.dmg', 'macos-x86_64.dmg'],
};

const lastLine = () => readFileSync(PLAN, 'utf8').trim().split('\n').pop().trim();
const minutesUntil = (time) => (Date.parse(time) - Date.now()) / 60000;
const say = (title, text) => console.log(`::notice title=${title}::${text.replace(/%/g, '%25').replace(/\n/g, '%0A')}`);
const inBerlin = (time) => new Date(time).toLocaleString('en-GB', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'medium' });

function plan() {
  const [, version = '', time = '', since = ''] = lastLine().match(PLANNED) ?? [];
  if (!version) return { mode: 'stopped', version, time, since };
  const minutes = minutesUntil(time);
  if (Number.isNaN(minutes)) throw new Error(`unreadable time: ${time}`);
  if (since && Number.isNaN(Date.parse(since))) throw new Error(`unreadable time: ${since}`);
  if (minutes > EARLIEST_MINUTES) return { mode: 'trial', version, time, since };
  return { mode: minutes < LATEST_MINUTES ? 'over' : 'real', version, time, since };
}

function showPlan() {
  const { mode, version, time } = plan();
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `mode=${mode}\nversion=${version}\n`);
  const words = { stopped: 'No release is planned.', over: 'The planned time is long over.', trial: `Trial only. Kite ${version} goes public on ${inBerlin(time)} CET.`, real: `Kite ${version} goes public on ${inBerlin(time)} CET.` };
  say('Plan', words[mode]);
}

async function nap() {
  const until = Math.min(Date.parse(plan().time) - WAKE_MINUTES * 60000, Date.now() + LONGEST_NAP_MINUTES * 60000);
  say('Waiting', `This run waits until ${inBerlin(until)} CET, then a new one takes over.`);
  while (Date.now() < until) await sleep(Math.min(until - Date.now(), 30000));
}

async function wait() {
  const early = Number(process.argv[3] ?? 0) * 1000;
  const until = Date.parse(plan().time) - early;
  while (Date.now() < until) await sleep(Math.min(until - Date.now(), 30000));
}

function expected(version) {
  const files = Object.values(SYSTEMS).flat().map((ending) => `kite-${version}-${ending}`);
  const apps = ['arm64', 'x64'].map((chip) => `kite-stable-${version}-android-${chip}.apk`);
  const sums = ['android', 'linux', 'macos', 'windows'].flatMap((system) => [`SHA256SUMS-${system}`, `SHA256SUMS-${system}.sig`]);
  return [...files, ...apps, ...sums];
}

function files() {
  const { mode, version, since } = plan();
  const listed = readFileSync(0, 'utf8').split('\n').map((line) => line.trim().split(/\s+/)).filter(([name]) => name);
  const found = new Set(listed.map(([name]) => name));
  const old = since ? listed.filter(([name, changed]) => name.endsWith('.apk') && !(Date.parse(changed) >= Date.parse(since))).map(([name]) => name) : [];
  const wanted = expected(version);
  const missing = wanted.filter((name) => !found.has(name));
  const extra = [...found].filter((name) => !wanted.includes(name));
  say('Files', `${wanted.length - missing.length} of ${wanted.length} files are there${missing.length ? `\nMISSING ${missing.join(', ')}` : ''}${extra.length ? `\nNOT EXPECTED ${extra.join(', ')}` : ''}${old.length ? `\nTOO OLD ${old.join(', ')}` : ''}`);
  if (missing.length || (mode === 'real' && old.length)) process.exit(1);
}

function changes(version, day) {
  return [
    ['README.md', '> [!IMPORTANT]\n> Kite isn’t finished, and there’s nothing to download yet. Test builds for all four systems are compiling on GitHub’s free machines right now. [This list]', `> [!NOTE]\n> Kite ${version} is the first release. [Get it here](${SITE}/download/) for Windows, macOS, Linux and Android. [This list]`],
    ['SECURITY.md', 'Only the latest one. Kite has no finished release yet, so please don’t rely on the test builds for anything important.', 'Only the latest one. On a computer Kite looks for updates once a day and installs them when you close it. On Android it tells you when there’s a new version.'],
    ['website/src/pages/security.astro', 'Please report security problems privately rather than in public. A private reporting channel will be listed here, and in <a href="/.well-known/security.txt">security.txt</a>, before the first release. Include what you found', `Please report security problems privately rather than in public: open <a href="${REPORT}">a private report on GitHub</a>. Include what you found`],
    ['website/src/pages/privacy.astro', 'by using HTTPS wherever a site has it. Support for your own Mullvad VPN is on its way.', 'by using HTTPS wherever a site has it. You can also connect your own Mullvad VPN account.'],
    ['tools/site-assets.mjs', 'Contact: ${site}/security/\\nExpires', `Contact: ${REPORT}\\nExpires`],
    ['website/src/data/changelog.ts', `    version: '${version}',\n    status: 'In development',\n    date: '2026-12-09',`, `    version: '${version}',\n    status: 'Released',\n    date: '${day}',`],
  ];
}

function texts(isTrial) {
  const { version, time } = plan();
  const day = new Date(time).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  const report = changes(version, day).map(([name, old, next]) => {
    const text = readFileSync(name, 'utf8').replace(/\r\n/g, '\n');
    if (text.includes(next)) return `already new: ${name}`;
    if (text.split(old).length !== 2) return `NOT FOUND: ${name}`;
    if (!isTrial) writeFileSync(name, text.replace(old, () => next));
    return `${isTrial ? 'ready' : 'written'}: ${name}`;
  });
  say(isTrial ? 'Texts, trial' : 'Texts', report.join('\n'));
  if (isTrial && report.some((line) => line.startsWith('NOT FOUND'))) process.exit(1);
}

async function look() {
  const { version } = plan();
  const list = async () => (await fetch(`${SITE}/releases.json?${Date.now()}`)).json().catch(() => null);
  let online = null;
  for (let turn = 0; turn < 60; turn++) {
    online = await list().catch(() => null);
    if (JSON.stringify(online ?? '').includes(`v${version}/`)) break;
    await sleep(15000);
  }
  const links = [...new Set(JSON.stringify(online ?? '').match(/https:\/\/github\.com\/[^"\\]+\/releases\/download\/[^"\\]+/g) ?? [])];
  const answers = await Promise.all(links.map(async (link) => [(await fetch(link, { method: 'HEAD' })).status, link.split('/').pop()]));
  const broken = answers.filter(([status]) => status !== 200);
  say('Online', `${answers.length} downloads are on the website, ${answers.length - broken.length} open${broken.map(([status, name]) => `\n${status} ${name}`).join('')}`);
  if (!answers.length || broken.length) process.exit(1);
}

const commands = { plan: showPlan, nap, wait, files, 'try-texts': () => texts(true), texts: () => texts(false), look };
await commands[process.argv[2]]();
