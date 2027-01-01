import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { READ_PAGE } from './read-page.mjs';

const [from, to, manner = 'patient'] = process.argv.slice(2);
const PORT = 9447;
const onWindows = process.platform === 'win32';
const file = onWindows ? 'windows-x64-setup.exe' : 'x86_64.AppImage';
const address = (version) => `https://github.com/RL-realhyper/kite/releases/download/v${version}`;
const folder = mkdtempSync(join(tmpdir(), 'kite-real-'));
const profile = join(folder, 'profile');
const results = [];
const check = (name, passed, detail = '') => {
  results.push(`${passed ? 'OK' : 'NOT OK'} ${name}${detail ? ` (${detail})` : ''}`);
  console.log(results.at(-1));
};
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

const downloaded = join(folder, `kite-${from}-${file}`);
writeFileSync(downloaded, Buffer.from(await (await fetch(`${address(from)}/kite-${from}-${file}`)).arrayBuffer()));
let program = downloaded;
if (onWindows) {
  execFileSync(downloaded, ['--do-not-launch-chrome']);
  program = join(process.env.LOCALAPPDATA, 'Kite', 'Application', 'chrome.exe');
} else chmodSync(program, 0o755);

const installing = () => (onWindows ? execFileSync('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Name -match '^(kite-update|kite-installer|setup|kite-[0-9].*setup)' } | ForEach-Object { $_.Name }"], { encoding: 'utf8' }).split(/\r?\n/).filter(Boolean) : []);
const open = () => spawn(program, ['--no-first-run', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, 'about:blank'], { detached: true, stdio: 'ignore' }).unref();
const isOpen = () => fetch(`http://127.0.0.1:${PORT}/json/version`).then((answer) => answer.json()).catch(() => null);

async function until(test, seconds) {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    const answer = await test();
    if (answer) return answer;
    await sleep(2000);
  }
  return null;
}

async function call(socketAddress, method, params = {}) {
  const socket = new WebSocket(socketAddress);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  const answer = await Promise.race([
    new Promise((done) => { socket.onmessage = ({ data }) => done(JSON.parse(data).result); socket.send(JSON.stringify({ id: 1, method, params })); }),
    sleep(15000),
  ]);
  socket.close();
  return answer;
}

async function read(url) {
  const page = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' })).json();
  await sleep(4000);
  const answer = await call(page.webSocketDebuggerUrl, 'Runtime.evaluate', { expression: url.startsWith('chrome://version') ? 'document.body.innerText' : `(${READ_PAGE}).text`, returnByValue: true });
  await fetch(`http://127.0.0.1:${PORT}/json/close/${page.id}`);
  return String(answer?.result?.value ?? '');
}

const version = async () => (await read('chrome://version/')).match(/Kite:?\s*(\d+\.\d+\.\d+)/)?.[1] ?? 'unknown';

open();
check('The public version opens', await until(isOpen, 90));
check(`It is ${from}`, (await version()) === from, await version());
const started = Date.now();
const wanted = from === to ? /You have the latest version/ : new RegExp(`Version ${to.replaceAll('.', '\\.')} is (ready|installed)`);
let last = '';
const found = await until(async () => {
  last = (await read('chrome://kite/settings#about')).match(/(Version [\d.]+ is [^.]*\.|You have the latest version|Checking[^.…]*|Downloading version [^%]*%|Couldn’t[^.]*\.|The (list|update|download) [^.]*\.)/)?.[1] ?? '';
  return wanted.test(last);
}, 600);
check(from === to ? 'It knows that it is the newest' : `It finds ${to} by itself`, found, `${last}, after ${Math.round((Date.now() - started) / 1000)} s`);

if (from !== to && found) {
  const before = onWindows ? '' : sha(program);
  await call((await isOpen()).webSocketDebuggerUrl, 'Browser.close').catch(() => {});
  check('Kite closes', await until(async () => !(await isOpen()), 60));
  if (onWindows) {
    const closed = Date.now();
    const seen = new Set();
    if (manner === 'patient') {
      await sleep(3000);
      const done = await until(() => { const names = installing(); names.forEach((name) => seen.add(name)); return !names.length; }, 420);
      check('The installer finishes', done, `${Math.round((Date.now() - closed) / 1000)} s after closing, saw ${[...seen].join(', ') || 'nothing'}`);
    } else await sleep(8000);
  } else await sleep(20000);
  if (!onWindows) {
    const listed = (await (await fetch(`${address(to)}/SHA256SUMS-linux`)).text()).split('\n').find((line) => line.endsWith(`kite-${to}-${file}`))?.split(' ')[0];
    check('The file was replaced by the published one', sha(program) !== before && sha(program) === listed);
  }
  if (!(await isOpen())) open();
  check('Kite opens again', await until(isOpen, 90));
  let now = await version();
  if (manner !== 'patient' && now !== to) {
    console.log(`opened too soon, still ${now}`);
    await until(() => !installing().some((name) => /^(kite-installer|setup)/.test(name)), 420);
    const during = await version();
    check('Kite keeps working while the installer runs', during === from || during === to, during);
    await call((await isOpen()).webSocketDebuggerUrl, 'Browser.close').catch(() => {});
    await until(async () => !(await isOpen()), 60);
    await sleep(5000);
    check('The update finishes after Kite closes again', await until(() => !installing().length, 420));
    open();
    await until(isOpen, 90);
    now = await version();
  }
  check(`It is ${to} now`, now === to, now);
  const news = await until(async () => (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).some(({ url }) => url.includes('kite/whats-new')), 30);
  check('What’s new opens by itself', news);
}
await call((await isOpen())?.webSocketDebuggerUrl ?? '', 'Browser.close').catch(() => {});
mkdirSync('shots', { recursive: true });
writeFileSync('shots/real-update.txt', `${results.join('\n')}\n`);
const failed = results.some((line) => line.startsWith('NOT'));
console.log(`::${failed ? 'error' : 'notice'} title=From ${from} to ${to} on ${process.platform}, ${manner}::${results.join('%0A')}`);
process.exit(failed ? 1 : 0);
