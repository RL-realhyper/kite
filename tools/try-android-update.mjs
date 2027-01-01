import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const [from, to, chip, folder, manner = 'awake'] = process.argv.slice(2);
const APP = 'io.github.rl_realhyper.kite';
const UNKNOWN_APPS = /unknown apps|allow from this source|for your security/i;
const address = (version) => `https://github.com/RL-realhyper/kite/releases/download/v${version}/kite-stable-${version}-android-${chip}.apk`;
const results = [];
const notes = [];
mkdirSync(folder, { recursive: true });

const adb = (...args) => spawnSync('adb', args, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 240000 });
const shell = (command) => adb('shell', command).stdout ?? '';
const check = (name, passed, detail = '') => {
  results.push(`${passed ? 'OK' : 'NOT OK'} ${name}${detail ? ` (${detail})` : ''}`);
  console.log(results.at(-1));
};
const note = (text) => { notes.push(text); console.log(`   ${text}`); };

function nodes() {
  const xml = shell('rm -f /sdcard/view.xml; uiautomator dump /sdcard/view.xml >/dev/null 2>&1; cat /sdcard/view.xml 2>/dev/null');
  return [...xml.matchAll(/<node [^>]*>/g)].map(([node]) => {
    const value = (key) => node.match(new RegExp(` ${key}="([^"]*)"`))?.[1] ?? '';
    const [left, top, right, bottom] = (value('bounds').match(/\d+/g) ?? [0, 0, 0, 0]).map(Number);
    return { owner: value('package'), text: value('text') || value('content-desc'), id: value('resource-id').split('/').pop(), kind: value('class').split('.').pop(), checked: value('checked') === 'true', x: Math.round((left + right) / 2), y: Math.round((top + bottom) / 2) };
  }).filter(({ owner }) => owner !== 'com.android.systemui');
}
const words = (list) => list.map(({ text }) => text).filter(Boolean).join(' · ');
const tap = async ({ x, y }, wait = 1500) => { shell(`input tap ${x} ${y}`); await sleep(wait); };
const find = (list, pattern) => list.find(({ text, id }) => pattern.test(text) || pattern.test(id));
const pressIn = async (list, pattern, wait) => { const found = find(list, pattern); if (found) await tap(found, wait); return found; };
const press = (pattern, wait) => pressIn(nodes(), pattern, wait);
const running = () => shell(`pidof ${APP}`).trim();
const open = async () => { shell(`monkey -p ${APP} --pct-syskeys 0 -c android.intent.category.LAUNCHER 1`); await sleep(6000); };

let pictures = 0;
function look(name, list = nodes()) {
  writeFileSync(join(folder, `${String(++pictures).padStart(2, '0')}-${name}.png`), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 27 }));
  note(`${name}: ${words(list).slice(0, 420)}`);
  return list;
}

async function until(test, seconds, pause = 3000) {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    const answer = await test();
    if (answer) return answer;
    await sleep(pause);
  }
  return null;
}

const mayInstall = () => /allow/.test(shell(`appops get ${APP} REQUEST_INSTALL_PACKAGES`));
const installedFile = () => shell(`sha256sum $(pm path ${APP} | grep base.apk | cut -d: -f2)`).split(' ')[0];
const about = () => shell(`dumpsys package ${APP}`).match(/versionCode=\d+|versionName=\S+|installerPackageName=\S+/g)?.slice(0, 3).join(', ') ?? 'unknown';
const listed = async (version) => (await (await fetch(address(version).replace(/[^/]+$/, 'SHA256SUMS-android'))).text()).split('\n').find((line) => line.includes(`android-${chip}.apk`))?.split(' ')[0];

const file = join(tmpdir(), `kite-${from}.apk`);
const app = Buffer.from(await (await fetch(address(from))).arrayBuffer());
writeFileSync(file, app);
const oldSum = createHash('sha256').update(app).digest('hex');
const newSum = await listed(to);
note(`Android ${shell('getprop ro.build.version.release').trim()}, ${shell('getprop ro.product.cpu.abi').trim()}`);
const installed = adb('install', '-r', file);
check(`The public ${from} installs`, /Success/.test(installed.stdout), `${installed.stdout}${installed.stderr}`.trim().slice(0, 200));
check('It is the published file', installedFile() === oldSum, about());
shell('logcat -c; logcat -b crash -c; settings put global animator_duration_scale 0; settings put global transition_animation_scale 0');
const MENU = /menu_button$|customi[sz]e and control|more options/i;
await open();
await until(() => words(nodes()).length > 20, 90);
look('opened');
const ready = await until(async () => {
  const list = nodes();
  const next = find(list, /^(get started|start|next|continue|accept.*|skip|done|finish|no thanks|not now|open kite|start browsing|don.t allow)$/i);
  if (next) { note(`Pressed ${next.text}`); await tap(next, 2000); return null; }
  return find(list, MENU);
}, 120, 1500);
check('The welcome pages can be finished', ready);
look('started');

const started = Date.now();
const row = await until(async () => {
  if (!running()) { note(`Kite is not running after ${Math.round((Date.now() - started) / 1000)} s`); await open(); }
  if (!(await press(MENU, 1800))) return null;
  const found = find(nodes(), /^update kite$/i);
  if (!found) shell('input keyevent 4');
  return found;
}, 420, 15000);
check('Update Kite appears in the menu', row, `after ${Math.round((Date.now() - started) / 1000)} s`);
if (row) {
  look('menu');
  await tap(row, 5000);
  look('update-page');
  const pressed = await until(async () => {
    const list = nodes();
    return /Version [\d.]+ is out/.test(words(list)) && pressIn(list, /^install$/i, 2500);
  }, 60);
  check('Install can be pressed', pressed);

  if (manner === 'asleep') {
    shell('input keyevent 223');
    note(`Screen off: ${/mWakefulness=(\w+)/.exec(shell('dumpsys power'))?.[1]}`);
    await sleep(100000);
    shell('input keyevent 224; wm dismiss-keyguard; input keyevent 82');
    await sleep(4000);
    look('awake-again');
  }
  let last = '';
  const asked = await until(async () => {
    const list = nodes();
    const status = words(list).match(/Downloading version [^·]*|Checking and preparing[^·]*|Version [\d.]+ is downloaded[^·]*|Couldn’t[^·]*|The (download|list|update)[^·]*|Your system didn[^·]*/)?.[0].trim() ?? '';
    if (status && status.replace(/\d+%/, '') !== last.replace(/\d+%/, '')) note(`${Math.round((Date.now() - started) / 1000)} s ${status}`);
    last = status || last;
    const system = list.some(({ owner }) => /packageinstaller|settings/.test(owner));
    return system ? 'question' : /didn’t|Couldn’t|damaged|isn’t|wasn’t/.test(status) ? 'problem' : null;
  }, 600, 2000);
  check('Android asks to install it', asked === 'question', last);
  look('question');

  for (let turn = 0; turn < 12 && installedFile() !== newSum; turn++) {
    const list = nodes();
    const all = words(list);
    const button = find(list, /^(update|install|update anyway)$/i);
    const toggle = find(list, /^allow from this source$/i);
    if (list.some(({ owner }) => /packageinstaller/.test(owner)) && button) { note(`Pressed ${button.text}`); await tap(button, 12000); }
    else if (toggle) {
      look(`source-${turn}`, list);
      if (!mayInstall()) await tap(toggle, 2500);
      note(`Allowed this source: ${mayInstall()}`);
      note(`Kite ${running() ? 'still runs' : 'was closed by Android'} after allowing`);
      await sleep(3000);
      if (!nodes().some(({ owner }) => /packageinstaller/.test(owner))) { note('Went back'); shell('input keyevent 4'); await sleep(2500); }
    } else if (find(list, /^settings$/i) && UNKNOWN_APPS.test(all)) { note('Pressed Settings'); await press(/^settings$/i, 3000); }
    else { look(`waiting-${turn}`, list); await sleep(6000); }
  }
}
const done = await until(() => installedFile() === newSum, 90, 4000);
check(`Kite is ${to} now`, done, about());
await sleep(3000);
look('after');
note(`Kite ${running() ? 'runs' : 'is closed'} right after the update`);
await open();
look('opened-again');
check('Kite opens after the update', running());
await sleep(20000);
check('Kite keeps running', running());
if (find(nodes(), /^(got it|close)$/i)) await press(/^(got it|close)$/i);
if (/what.s new/i.test(words(nodes()))) { look('whats-new'); note('What’s new opened by itself'); shell('input keyevent 4'); await sleep(2000); }
await sleep(110000);
await press(MENU, 2500);
const offered = find(nodes(), /^update kite$/i);
look('menu-after');
check('Kite does not offer the same update again', !offered);
await press(/^settings$/i, 5000);
for (let turn = 0; turn < 8 && !(await press(/^about kite$|^about$/i, 4000)); turn++) {
  shell('input swipe 540 1700 540 700 300');
  await sleep(1200);
}
const aboutText = words(nodes());
look('about-after');
check(`Kite knows that it is ${to}`, aboutText.includes(`Version ${to}`), aboutText.slice(0, 200));
const crash = shell(`logcat -d -b crash | grep -A 12 -E "${APP}" | head -n 40`);
check('Kite never crashed', !crash.trim(), crash.replace(/\s+/g, ' ').slice(0, 900));
writeFileSync(join(folder, 'log.txt'), shell('logcat -d | grep -i -E "PackageInstaller|kite|ActivityTaskManager" | tail -n 1500'));
writeFileSync(join(folder, 'notes.txt'), `${results.join('\n')}\n\n${notes.join('\n')}\n`);
const failed = results.some((line) => line.startsWith('NOT'));
const announce = (kind, title, lines) => console.log(`::${kind} title=${title}::${lines.join('\n').replace(/%/g, '%25').replace(/\n/g, '%0A').slice(0, 3900)}`);
announce(failed ? 'error' : 'notice', `Android update from ${from} to ${to}`, results);
announce('notice', 'What happened', notes.slice(Math.max(0, notes.findIndex((line) => line.startsWith('menu:')) + 1)).map((line) => line.slice(0, 260)));
process.exit(failed ? 1 : 0);
