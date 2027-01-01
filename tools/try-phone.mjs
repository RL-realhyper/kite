import { reverse } from 'node:dns/promises';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inWords, isTight, tryCall } from './call-leak.mjs';
import { VANE_FLAG, VANE_PORT, tryVane } from './fake-vane.mjs';
import { APP_PAGES, CATEGORIES, READ_PAGE, lookInside } from './read-page.mjs';

const [app, folder, device = 'phone'] = process.argv.slice(2);
const packageName = 'io.github.rl_realhyper.kite';
const HOST_COMPUTER = process.env.KITE_HOST ?? '10.0.2.2';
const TEST_PAGE = `http://${HOST_COMPUTER}:8099/`;
const FLAGS_FILE = '/data/local/tmp/chrome-command-line';
const PAGE_FLAGS = ['--enable-low-end-device-mode', '--enable-low-end-device-mode --js-flags=--jitless'];
const results = [];
const notes = [];
const times = [];
const written = [];
mkdirSync(folder, { recursive: true });

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const adb = (...args) => spawnSync('adb', args, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 240000 });
const shell = (command) => adb('shell', command).stdout ?? '';
const FIRST_ANDROID_WITH_SPLIT = 32;
const canSplit = () => Number(shell('getprop ro.build.version.sdk')) >= FIRST_ANDROID_WITH_SPLIT;
const translated = app.includes('arm64') && !shell('getprop ro.product.cpu.abi').startsWith('arm64');
function check(name, ok, detail = '', room = 300) {
  const untestable = !ok && translated && /Aw, Snap/.test(String(detail));
  results.push({ name, ok: Boolean(ok), untestable, detail: String(detail).slice(0, room) });
  console.log(ok ? 'OK' : untestable ? 'NOT TESTABLE' : 'NOT OK', name, String(detail).slice(0, room));
}

function picture(name) {
  writeFileSync(join(folder, `${name}.png`), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 27 }));
}

const dump = () => shell('rm -f /sdcard/view.xml; uiautomator dump /sdcard/view.xml >/dev/null 2>&1; cat /sdcard/view.xml 2>/dev/null');
const nodesOf = (xml) => [...xml.matchAll(/<node [^>]*>/g)].map(([node]) => {
  const value = (key) => node.match(new RegExp(` ${key}="([^"]*)"`))?.[1] ?? '';
  const [left, top, right, bottom] = (value('bounds').match(/\d+/g) ?? [0, 0, 0, 0]).map(Number);
  return { from: value('package'), kind: value('class').split('.').pop(), text: value('text'), label: value('content-desc'), id: value('resource-id').split('/').pop(), box: [left, top, right, bottom], x: (left + right) / 2, y: (top + bottom) / 2 };
});

function items() {
  for (let turn = 0; turn < 4; turn++) {
    const nodes = nodesOf(dump());
    const wait = nodes.find(({ id }) => id === 'aerr_wait');
    if (wait) {
      notes.push('Android said that Kite isn’t responding; pressed Wait');
      shell(`input tap ${Math.round(wait.x)} ${Math.round(wait.y)}`);
      spawnSync('sleep', ['3']);
      continue;
    }
    const ours = nodes.filter(({ from }) => from === packageName || from.includes('permissioncontroller'));
    if (ours.length) return ours;
  }
  return [];
}

const words = (list) => list.map(({ text, label }) => text || label).filter(Boolean).join(' · ');
const has = (pattern) => (list) => pattern.test(words(list));
const tap = async ({ x, y }, wait = 1500) => { shell(`input tap ${Math.round(x)} ${Math.round(y)}`); await sleep(wait); };
const back = async (wait = 1000) => { shell('input keyevent 4'); await sleep(wait); };
const running = () => shell(`pidof ${packageName}`).trim();

async function until(done, limit) {
  const end = Date.now() + limit;
  let list = items();
  while (!done(list) && Date.now() < end) {
    await sleep(500);
    list = items();
  }
  return list;
}

function show(name, list) {
  picture(name);
  notes.push(`${name}: ${words(list).slice(0, 900)}`);
  for (const { kind, text, box } of list) {
    if (/^[\p{L}\p{N} ’'.,&-]{5,44}$/u.test(text) && /TextView|Button|EditText/.test(kind)) written.push({ picture: `${name}.png`, text, box });
  }
  return list;
}

const look = (name) => show(name, items());

async function press(pattern, wait) {
  const found = items().find(({ text, label, id }) => pattern.test(text) || pattern.test(label) || pattern.test(id));
  if (found) await tap(found, wait);
  return found;
}

function clean(place, list) {
  const left = list.map(({ text, label }) => text || label).filter((each) => /\b(chrome|chromium|google|gemini|sign in)\b/i.test(each) && !/^chrome:\/\//.test(each) && !/Kite Authors and The Chromium Authors|with your Mullvad account|^Sign in$|gone Incognito|won.t see your activity|command-line file/.test(each));
  check(`${place} only names Kite`, !left.length, left.join(' · '));
}

const inFront = () => /ResumedActivity[^\n]*/.exec(shell('dumpsys activity activities'))?.[0].includes(packageName);
const MENU_BUTTON = /menu_button$|customi[sz]e and control|more options/i;

function screen() {
  const [, width, height] = shell('dumpsys window displays').match(/cur=(\d+)x(\d+)/) ?? [0, 1080, 2340];
  return { width: Number(width), height: Number(height) };
}

const swipeUp = async (from = 0.8, to = 0.35, across = 0.5) => {
  const { width, height } = screen();
  shell(`input swipe ${Math.round(width * across)} ${Math.round(height * from)} ${Math.round(width * across)} ${Math.round(height * to)} 300`);
  await sleep(900);
};

function setFlags(flags) {
  shell(flags ? `echo "chrome ${flags}" > ${FLAGS_FILE}; chmod 644 ${FLAGS_FILE}` : `rm -f ${FLAGS_FILE}`);
}

const openPage = (address = TEST_PAGE) => shell(`am start -a android.intent.action.VIEW -d ${address} -p ${packageName}`);

async function start(flags = '', address = '') {
  shell(`am force-stop ${packageName}`);
  setFlags(flags);
  if (address) openPage(address);
  else shell(`monkey -p ${packageName} --pct-syskeys 0 -c android.intent.category.LAUNCHER 1`);
  await sleep(5000);
  return until((list) => list.length > 3, 45000);
}

async function openMenu() {
  if (!inFront()) {
    shell(`monkey -p ${packageName} --pct-syskeys 0 -c android.intent.category.LAUNCHER 1`);
    await sleep(3000);
  }
  const hasButton = (list) => list.some(({ label, id }) => MENU_BUTTON.test(label) || MENU_BUTTON.test(id));
  if (!hasButton(await until(hasButton, 8000))) {
    const { width, height } = screen();
    shell(`input swipe ${Math.round(width / 2)} ${Math.round(height * 0.4)} ${Math.round(width / 2)} ${Math.round(height * 0.7)} 300`);
    await until(hasButton, 4000);
  }
  return press(MENU_BUTTON, 1300);
}

async function pressInList(pattern) {
  for (let turn = 0; turn < 5; turn++) {
    if (await press(pattern, 1800)) return true;
    if (turn === 1) await press(/^more$/i, 1200);
    await swipeUp(0.8, 0.45, device === 'tablet' ? 0.86 : 0.5);
  }
  return false;
}

const menuIsOpen = (list) => list.some(({ text }) => /^(leaves no history|history and cookies|start fresh)$/i.test(text));

const stripped = (line) => line.replace(/^\S+ \S+\s+\d+\s+\d+ \w \S+\s*: ?/, '').trim();

function crashes() {
  const lines = shell('logcat -d -b crash -v threadtime').split('\n').filter((line) => /AndroidRuntime|DEBUG/.test(line));
  const ours = [];
  let pages = 0;
  let current = null;
  const finish = () => {
    if (!current) return;
    const process = current.name.trim();
    if (process.includes('sandboxed_process') || (process !== packageName && current.translator)) pages++;
    else if (process.startsWith(packageName)) ours.push(current.lines.join('\n'));
    current = null;
  };
  for (const line of lines) {
    const text = stripped(line);
    if (/FATAL EXCEPTION/.test(text) || /^\*\*\* \*\*\* \*\*\*/.test(text)) {
      finish();
      current = { name: '', lines: [], translator: false };
      continue;
    }
    if (!current) continue;
    const name = text.match(/^Process: ([^,]+), PID/)?.[1] ?? text.match(/^Cmdline: (\S+)/)?.[1] ?? text.match(/^pid: .*>>> (\S+) <<</)?.[1];
    if (name) current.name = name;
    if (/libndk_translation/.test(text)) current.translator = true;
    if (current.lines.length < 9 && /^(at |#0|Caused by|signal |Abort message|[\w.$]+(Exception|Error)\b)/.test(text)) current.lines.push(text.slice(0, 190));
  }
  finish();
  return { ours, pages };
}

function freeze() {
  const last = shell('dumpsys activity lastanr');
  const when = last.match(/ANR time: ([^\n]+)/)?.[1];
  if (!when) return null;
  const who = shell('logcat -d -b system,main -v brief | grep "ANR in" | tail -n 1').match(/ANR in (\S+)/)?.[1] ?? packageName;
  if (!who.startsWith(packageName)) return null;
  const traces = shell('dumpsys activity lastanr-traces');
  const full = traces.includes('"main"') ? traces : shell('cat "/data/anr/$(ls -t /data/anr | head -n 1)" 2>/dev/null');
  const mine = full.split(/^----- pid /m).find((part) => part.includes(`Cmd line: ${packageName}\n`)) ?? full;
  const main = mine.slice(Math.max(0, mine.indexOf('"main" '))).split('\n\n')[0].split('\n').filter((line) => !/^\s+\|/.test(line));
  const reason = last.match(/Reason: ([^\n]+)/)?.[1] ?? '';
  writeFileSync(join(folder, 'anr.txt'), full.slice(0, 700000));
  return { when, text: [reason.trim(), ...main.slice(0, 18).map((line) => line.trim())].filter(Boolean).join('\n') };
}

let crashesSeen = 0;
let freezeSeen = '';
function watch(name) {
  const { ours } = crashes();
  for (const crash of ours.slice(crashesSeen)) {
    check(`KITE CRASHED during "${name}"`, false, crash, 1200);
    console.log(`::error title=Kite crashed during ${name}::${crash.replace(/%/g, '%25').replace(/\n/g, '%0A')}`);
  }
  crashesSeen = ours.length;
  const frozen = freeze();
  if (!frozen || frozen.when === freezeSeen) return;
  freezeSeen = frozen.when;
  check(`KITE FROZE during "${name}"`, false, frozen.text, 1600);
}

const phoneIsOn = () => adb('get-state').stdout?.trim() === 'device';
const statusBar = () => {
  const bars = shell('dumpsys window').match(/type=statusBars[^\n]*?frame=\[0,0\]\[\d+,(\d+)\]/);
  const hole = shell('dumpsys display').match(/DisplayCutout\{insets=Rect\(\d+, (\d+)/);
  const stable = shell('dumpsys window displays').match(/mStable=\[\d+,(\d+)\]/);
  return { bar: Number(bars?.[1] ?? stable?.[1] ?? 0), hole: Number(hole?.[1] ?? 0) };
};
const cameraHole = () => (shell('dumpsys display').match(/DisplayCutout\{insets=Rect\((\d+), (\d+) - (\d+), (\d+)\)/) ?? []).slice(1).some((side) => Number(side) > 0);

let opened = false;
let phoneLost = false;
async function step(name, work) {
  if (phoneLost || (!opened && results.length > 1)) return;
  if (!phoneIsOn()) {
    phoneLost = true;
    check('The test phone stays on', false, `it shut down before: ${name}`);
    return;
  }
  const from = Date.now();
  try { await work(); } catch (error) { check(name, false, error.message); }
  watch(name);
  times.push(`${Math.round((Date.now() - from) / 1000)} s ${name}`);
}

const page = `<!doctype html><meta name=viewport content="width=device-width"><title>Test page</title>
<style>body{margin:0;font:18px/1.6 sans-serif;color:#13233f;background:linear-gradient(#fff,#cfe3ff)}section{padding:28px 24px;min-height:60vh}section:nth-child(even){background:#1d7a5f;color:#fff}section:nth-child(3n){background:#b4532a;color:#fff}</style>
<section><h1>Test page</h1><p>Kite on a phone</p><button style="font-size:20px;padding:12px" onclick="confirm('Really?')">Ask me</button> <button style="font-size:20px;padding:12px" onclick="navigator.geolocation.getCurrentPosition(()=>{})">Find me</button><p><a href="/clouds">Clouds explained</a></p><div class="desktop-ad-banner" id="ad" style="height:60px;background:orange">Ad</div></section>
${Array.from({ length: 8 }, (_, part) => `<section><h2>Part ${part + 2}</h2><p>Colours under the bar show whether the glass lets the page through.</p></section>`).join('')}
<script src="https://securepubads.g.doubleclick.net/tag/js/gpt.js" onload="document.title='Ad loaded'" onerror="document.title='Ad blocked'+(getComputedStyle(document.getElementById('ad')).display==='none'?', box gone':'')"></script>`;
const TITLES = { '/clouds': 'Clouds explained', '/briefing': 'Morning briefing', '/storms': 'Storm season', '/coast': 'Coast path, day two' };
let browserName = '';
const server = createServer(({ url, headers }, answer) => {
  browserName ||= headers['user-agent'] ?? '';
  if (url === '/clouds-poster.png') return answer.writeHead(200, { 'content-type': 'image/png', 'content-disposition': 'attachment' }).end(readFileSync('assets/art/banner.png'));
  answer.writeHead(200, { 'content-type': 'text/html' }).end(TITLES[url] ? `<!doctype html><meta name=viewport content="width=device-width"><title>${TITLES[url]}</title><h1>${TITLES[url]}</h1><p>Kite on a phone</p>` : page);
}).listen(8099);

notes.push(`Phone: Android ${shell('getprop ro.build.version.release').trim()}, ${shell('getprop ro.product.model').trim()}, ${shell('getprop ro.product.cpu.abilist').trim()}`);
const installed = adb('install', '-r', app);
check('The app installs', /Success/.test(installed.stdout), `${installed.stdout} ${installed.stderr}`.trim());

async function becomeRoot() {
  adb('root');
  await sleep(2500);
  adb('wait-for-device');
  notes.push(`Root: ${shell('id -u').trim() === '0'}`);
}

async function hideCameraHole() {
  if (!cameraHole()) return;
  const overlays = shell('cmd overlay list').split('\n').filter((line) => /cutout|emulation\.pixel/i.test(line));
  for (const line of overlays) {
    const name = line.trim().split(/\s+/).pop();
    if (/^\s*\[x\]/.test(line)) shell(`cmd overlay disable --user 0 ${name}`);
  }
  const none = overlays.map((line) => line.trim().split(/\s+/).pop()).find((name) => /noCutout/i.test(name));
  if (none) shell(`cmd overlay enable-exclusive --user 0 --category ${none}`);
  await sleep(1500);
  notes.push(`Camera hole left: ${cameraHole()}, overlays: ${overlays.map((line) => line.trim()).join(', ')}`);
}

if (device === 'phone') {
  let bar = statusBar();
  notes.push(`Status bar ${bar.bar}, camera hole ${bar.hole}`);
  if (bar.bar < bar.hole) {
    adb('reboot');
    adb('wait-for-device');
    for (let turn = 0; turn < 60 && shell('getprop sys.boot_completed').trim() !== '1'; turn++) await sleep(3000);
    await sleep(15000);
    bar = statusBar();
    notes.push(`After a restart: status bar ${bar.bar}, camera hole ${bar.hole}`);
  }
}
await becomeRoot();
shell('settings put global animator_duration_scale 0');
shell('logcat -c; logcat -b crash -c');
const live = createWriteStream(join(folder, 'live.txt'));
const watcher = spawn('adb', ['logcat', '-v', 'time', '*:I'], { stdio: ['ignore', 'pipe', 'ignore'] });
watcher.stdout.pipe(live);

async function finishFirstStart() {
  let before = '';
  for (let turn = 1; turn <= 6; turn++) {
    const next = await press(/^(get started|start|next|continue|accept.*|skip|done|finish|no thanks|not now|open kite|start browsing|allow|don.t allow)$/i, 1500);
    if (!next) break;
    notes.push(`Pressed ${next.text || next.label}`);
    const now = words(await look(`2-start-${turn}`));
    if (now === before) { check(`"${next.text || next.label}" can be pressed`, false, now); break; }
    before = now;
  }
}

async function firstStart() {
  await step('The app opens', async () => {
    const list = show('1-first-start', await start());
    opened = Boolean(running()) && list.length > 3;
    check('The app opens', opened, words(list));
  });
  await step('The first start can be finished', finishFirstStart);
}

let pageFlags = '';
async function findPageFlags() {
  for (const flags of translated ? PAGE_FLAGS : ['']) {
    pageFlags = flags;
    await start(flags, TEST_PAGE);
    const list = await until(has(/Kite on a phone|Aw, Snap/), 25000);
    if (/Kite on a phone/.test(words(list))) {
      notes.push(`Web pages work${flags ? ` with ${flags}` : ''}`);
      return list;
    }
  }
  notes.push('Web pages crash on this test phone');
  pageFlags = PAGE_FLAGS[0];
  return items();
}

async function openFromMenu(name, item, expected, own) {
  await openMenu();
  const found = await pressInList(item);
  const list = await until((now) => !menuIsOpen(now) && (own || expected.test(words(now)) || /Aw, Snap/.test(words(now))), 9000);
  const inside = own ? await windowText(own) : '';
  show(`6-${name.toLowerCase().replaceAll(' ', '-')}`, own ? items() : list);
  const seen = `${words(list)} ${inside}`;
  check(`${name} opens`, found && running() && expected.test(own ? inside : seen) && !/Aw, Snap/.test(seen), seen.slice(0, 500));
  clean(name, list);
  if (found || menuIsOpen(items())) await back();
}

async function windowText(own) {
  adb('forward', `tcp:${DOOR}`, 'localabstract:chrome_devtools_remote');
  for (let turn = 0; turn < 14; turn++) {
    await sleep(700);
    const list = await fetch(`http://127.0.0.1:${DOOR}/json`).then((answer) => answer.json()).catch(() => []);
    const target = list.find(({ url, webSocketDebuggerUrl }) => webSocketDebuggerUrl && url.startsWith(`chrome://kite/${own}`));
    if (!target) continue;
    const page = await insidePage(target);
    const seen = await page.run(READ_PAGE);
    page.close();
    if (seen?.text.length > 60) return seen.text;
  }
  return '';
}

async function fillLists() {
  for (const path of Object.keys(TITLES)) {
    openPage(`${TEST_PAGE}${path.slice(1)}`);
    await until(has(/Kite on a phone|Aw, Snap/), 12000);
    await sleep(1200);
    if (path === '/clouds' || path === '/coast') {
      await openMenu();
      await press(/^(save|bookmark|bookmark this page)$/i, 2500);
      await back(600);
    }
  }
  openPage(`${TEST_PAGE}clouds-poster.png`);
  await sleep(5000);
  await press(/^(download|keep|download anyway|ok)$/i, 3000);
}

const PAGE_SPOTS = { ask: [70, 205], find: [172, 205], link: [92, 263] };
function spotOnPage(name) {
  const scale = Number(shell('wm density').match(/(\d+)\s*$/)?.[1] ?? 440) / 160;
  const { bar, hole } = statusBar();
  const top = Math.max(bar, hole) || 24 * scale;
  return { x: PAGE_SPOTS[name][0] * scale, y: top + PAGE_SPOTS[name][1] * scale };
}

const hasPlace = ({ box }) => box[2] > box[0] && box[3] > box[1];
function siteIcon() {
  const list = items();
  const icon = list.find(({ text, label }) => /your connection to this|connection is/i.test(`${text} ${label}`));
  const line = [icon, list.find(({ id }) => id === 'url_bar'), list.find(({ label }) => /^customize and control/i.test(label))].filter(Boolean).find(hasPlace);
  return icon && line ? { x: screen().width * 0.193, y: line.y } : null;
}

async function pressSiteIcon() {
  const icon = siteIcon();
  if (icon) await tap(icon, 2500);
  return Boolean(icon);
}

const LISTS = [['History', /^history$/i, /history/i], ['Bookmarks', /^bookmarks$/i, /bookmark/i], ['Downloads', /^downloads$/i, /download/i]];

async function showLists(ending) {
  for (const [name, item, expected] of LISTS) {
    await openMenu();
    const found = await pressInList(item);
    const list = await until((now) => !menuIsOpen(now) && expected.test(words(now)), 9000);
    show(`6-${name.toLowerCase()}-${ending}`, list);
    let seen = words(list);
    if (name === 'Bookmarks' && await press(/^mobile bookmarks/i, 1800)) {
      seen += words(await look(`6-bookmarks-${ending}-folder`));
      await back(900);
    }
    if (ending === 'full') check(`${name} shows what was used`, found && /clouds/i.test(seen), seen);
    if (name === 'Downloads') await slideDownloads(ending);
    if (ending === 'full' && name === 'History') {
      check('Ads are blocked on pages', /ad blocked/i.test(seen) && !/ad loaded/i.test(seen), seen);
      check('Empty ad boxes are hidden', /box gone/i.test(seen), seen);
    }
    await back();
  }
}

async function slideDownloads(ending) {
  const file = items().find(({ text }) => /clouds-poster/i.test(text));
  if (!file) return;
  const { width } = screen();
  const place = items().filter(({ y }) => Math.abs(y - file.y) < 60).map(({ x }) => x);
  const left = Math.min(...place, file.x);
  const reach = Math.min(width * 0.9, left + width * 0.5);
  const hold = async (from, to, name) => {
    shell(`input motionevent DOWN ${Math.round(from)} ${file.y}`);
    for (let part = 1; part <= 6; part++) shell(`input motionevent MOVE ${Math.round(from + ((to - from) * part) / 6)} ${file.y}`);
    await sleep(500);
    picture(`6-downloads-${name}-${ending}`);
  };
  await hold(left + 40, left + 40 + width * 0.22, 'open');
  shell(`input motionevent UP ${Math.round(left + 40)} ${file.y}`);
  await sleep(900);
  await hold(reach, reach - width * 0.3, 'delete');
  shell(`input motionevent UP ${Math.round(reach - width * 0.3)} ${file.y}`);
  await sleep(900);
  picture(`6-downloads-buttons-${ending}`);
  if (ending !== 'full') return back(900);
  const findFile = () => items().find(({ text }) => /clouds-poster/i.test(text));
  if (!(findFile()?.x < file.x)) {
    if (items().some(({ text }) => /^\d+ selected$/i.test(text))) await back(900);
    shell(`input swipe ${Math.round(reach)} ${file.y} ${Math.round(reach - width * 0.3)} ${file.y} 700`);
    await sleep(900);
    picture('6-downloads-slid');
  }
  const file2 = findFile();
  check('A download can be slid', Boolean(file2) && file2.x < file.x, `${file.x} → ${file2?.x}`);
}

const ADDRESS = /^url_bar$|search or type|address bar|search duckduckgo/i;

async function typeAddress(name) {
  await press(ADDRESS, 1800);
  await look(`${name}-focus`);
  shell('input text "cl"');
  await sleep(2500);
  const list = await look(name);
  await back(700);
  if (items().some(({ id, text }) => id === 'url_bar' && text === 'cl')) await back(700);
  return list;
}

async function longPress({ x, y }, name) {
  shell(`input swipe ${Math.round(x)} ${Math.round(y)} ${Math.round(x)} ${Math.round(y)} 900`);
  await sleep(2000);
  const list = await look(name);
  await back(900);
  return list;
}

const DOOR = 9333;
async function insidePage(wanted) {
  adb('forward', `tcp:${DOOR}`, 'localabstract:chrome_devtools_remote');
  const list = wanted ? [] : await (await fetch(`http://127.0.0.1:${DOOR}/json`)).json();
  const target = wanted ?? list.find(({ type, url }) => type === 'page' && url.startsWith(TEST_PAGE)) ?? list.find(({ type }) => type === 'page');
  if (!target) throw new Error('no page to look into');
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = () => fail(new Error('the page did not answer')); });
  const waiting = new Map();
  const problems = [];
  let id = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') problems.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') problems.push(message.params.args.map(({ value, description }) => value ?? description).join(' '));
    waiting.get(message.id)?.(message.result);
    waiting.delete(message.id);
  };
  const send = (method, params = {}) => Promise.race([
    new Promise((done) => { waiting.set(++id, done); socket.send(JSON.stringify({ id, method, params })); }),
    sleep(15000).then(() => null),
  ]);
  const run = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }))?.result?.value;
  await send('Runtime.enable');
  return { send, run, problems, go: async (url, wait = 4000) => { problems.length = 0; await send('Page.navigate', { url }); await sleep(wait); }, close: () => socket.close() };
}

async function tryCalls() {
  await start('', TEST_PAGE);
  await sleep(4000);
  const page = await insidePage();
  const callAfter = async (message, ...rest) => {
    await page.go('chrome://kite/shield');
    await page.run(`chrome.send('${message}', ${JSON.stringify(['calls-test', ...rest])})`);
    await sleep(1000);
    await page.go(TEST_PAGE);
    return tryCall(page.run, HOST_COMPUTER);
  };
  const strict = await tryCall(page.run, HOST_COMPUTER);
  check('Calls keep your IP address to themselves', isTight(strict), inWords(strict));
  const open = await callAfter('kiteSetPref', 'webrtc.ip_handling_policy', 'default');
  check('The test would notice a leak', open.packets > 0, inWords(open));
  const closed = await callAfter('kiteSetPref', 'webrtc.ip_handling_policy', 'disable_non_proxied_udp');
  check('The protection can be switched back on', isTight(closed), inWords(closed));
  page.close();
}

async function addVaneAccount() {
  adb('reverse', `tcp:${VANE_PORT}`, `tcp:${VANE_PORT}`);
  await start(VANE_FLAG, TEST_PAGE);
  await sleep(3000);
  const page = await insidePage();
  await tryVane({ ...page, check, port: DOOR });
  page.close();
  setFlags('');
}

async function lookInsideApp(kind) {
  await start('', TEST_PAGE);
  await sleep(4000);
  const page = await insidePage();
  const told = await page.run('JSON.stringify({ agent: navigator.userAgent, brands: navigator.userAgentData?.brands, languages: navigator.languages })');
  check('Pages see a current version', /Chrome\/1\d\d\./.test(told ?? ''), told);
  const box = await page.run("document.title + ' / ' + getComputedStyle(document.getElementById('ad')).display");
  check('The page itself says the ad is gone', /ad blocked/i.test(box ?? '') && /none$/.test(box ?? ''), box);
  await page.go(`${TEST_PAGE}clouds?utm_source=kite&fbclid=abc&x=1`);
  const address = await page.run('location.href');
  check('Tracking codes are removed from links on Android', /x=1/.test(address ?? '') && !/fbclid|utm_source/.test(address ?? ''), address);
  await lookInside({ urls: [...APP_PAGES, ...CATEGORIES], go: page.go, run: page.run, resize: async () => {}, widths: [0], problems: page.problems, check, picture: (name) => picture(`i-${kind}-${name}`) });
  const version = shell(`dumpsys package ${packageName}`).match(/versionName=(\S+)/)?.[1];
  await page.go('chrome://kite/settings#about');
  await sleep(2500);
  const about = (await page.run(READ_PAGE))?.text ?? '';
  const known = about.match(/Version\s+([\d.]+\d)/)?.[1];
  check('Kite knows its own version', known === version, `the app is ${version}, the page says ${known ?? about.slice(0, 160)}`);
  page.close();
}

const ANDROID_PAGES = ['theme', 'homepage', 'address-bar', 'toolbar-shortcut', 'tabs', 'clear-data', 'sites', 'privacy', 'languages', 'downloads', 'accessibility', 'all'];
const pageInFront = () => shell('dumpsys activity activities').match(/ResumedActivity[^\n]*?\/([\w.$]+)/)?.[1] ?? 'nothing';

async function openEveryRow() {
  const openSettings = async () => {
    await start('', TEST_PAGE);
    await sleep(3000);
    const page = await insidePage();
    await page.go('chrome://kite/settings');
    return page;
  };
  let page = await openSettings();
  for (const name of ANDROID_PAGES) {
    const before = running();
    await page.run(`chrome.send('kiteOpenAndroidSettings', ['${name}'])`);
    await sleep(2000);
    const isAlive = running() === before;
    check(`The settings row "${name}" opens`, isAlive && /Settings/.test(pageInFront()), isAlive ? `${pageInFront()}: ${words(items())}` : 'Kite closed');
    picture(`7-row-${name}`);
    if (isAlive) await back(1000);
    else page = await openSettings();
  }
  page.close();
}

const OWN_NETWORK = /^(172\.(6[4-9]|7[01])\.|104\.(1[6-9]|2[0-7])\.|188\.114\.(9[6-9]|1[01]\d)\.|2606:4700:|2a06:98c1:)/;

function readAddress(hex) {
  const bytes = hex.match(/.{8}/g).flatMap((word) => word.match(/../g).reverse()).map((byte) => parseInt(byte, 16));
  if (bytes.length === 4) return bytes.join('.');
  if (bytes.slice(0, 10).every((byte) => !byte) && bytes[10] === 255) return bytes.slice(12).join('.');
  return Array.from({ length: 8 }, (_, group) => (bytes[group * 2] * 256 + bytes[group * 2 + 1]).toString(16)).join(':');
}

function watchConnections() {
  const user = shell(`dumpsys package ${packageName}`).match(/(?:appId|userId)=(\d+)/)?.[1];
  const places = new Map();
  const peek = () => {
    for (const line of shell('cat /proc/net/tcp /proc/net/tcp6 /proc/net/udp /proc/net/udp6').split('\n')) {
      const part = line.trim().split(/\s+/);
      if (part[7] !== user || /^0+:/.test(part[2])) continue;
      const [address, port] = part[2].split(':');
      const place = readAddress(address);
      if (!/^(127\.|10\.0\.2\.|0:0:0:0:0:0:0:1$)/.test(place)) places.set(place, parseInt(port, 16));
    }
  };
  return {
    listen: async (time) => { for (const end = Date.now() + time; Date.now() < end; await sleep(400)) peek(); },
    judge: async () => {
      const named = await Promise.all([...places].map(async ([place, port]) => `${place}:${port} ${(await reverse(place).catch(() => [])).join(' ')}`));
      const strangers = [...places.keys()].filter((place) => !OWN_NETWORK.test(place));
      notes.push(`Connections by itself, user ${user}\n${named.join('\n')}`);
      check('A fresh app connects only to Kite’s own address', Boolean(user) && places.size > 0 && !strangers.length, named.join(' / ') || `no connection seen for user ${user}`);
    },
  };
}

async function listenAlone() {
  const file = `/data/data/${packageName}/files/net.json`;
  shell(`am force-stop ${packageName}; pm clear ${packageName}`);
  const connections = watchConnections();
  await Promise.all([start(`--log-net-log=${file}`), connections.listen(55000)]);
  await finishFirstStart();
  await connections.listen(60000);
  shell('input keyevent 3');
  await sleep(3000);
  shell(`am force-stop ${packageName}`);
  const log = shell(`cat ${file}`);
  await connections.judge();
  const hosts = [...new Set([...log.matchAll(/"(?:url|host)":"(?:(?:https?|wss?):\/\/)?([a-z0-9.-]+\.[a-z]{2,})(?=[:/"])/gi)].map(([, host]) => host.toLowerCase()))];
  const asked = [...new Set(log.split('\n').map((line) => [line.match(/"url":"([^"]+)"/)?.[1], line.match(/"traffic_annotation":(\d+)/)?.[1]]).filter(([url, reason]) => url && reason).map(([url, reason]) => `${url.slice(0, 200)} (${reason})`))];
  notes.push(`Requests by itself\n${asked.join('\n')}`);
  const strangers = hosts.filter((host) => !/^(getkite\.pages\.dev|github\.com|(objects|release-assets)\.githubusercontent\.com)$/.test(host));
  check('A fresh app contacts only Kite’s own addresses', log.length > 2000 && !strangers.length, log.length > 2000 ? `${hosts.join(', ') || 'nobody'} / ${asked.join(' ')}` : `the log has only ${log.length} letters`);
  for (const host of strangers) notes.push(`Lines about ${host}\n${log.split('\n').filter((line) => line.includes(host)).slice(0, 14).map((line) => line.slice(0, 420)).join('\n')}`);
  setFlags('');
}

async function switchColours(rounds) {
  for (let round = 1; round <= rounds; round++) {
    for (const [colours, setting] of [['dark', 'yes'], ['light', 'no']]) {
      const before = running();
      shell(`cmd uimode night ${setting}`);
      await sleep(3500);
      check(`A page stays open when the phone turns ${colours}, round ${round}`, running() && running() === before, before ? 'the app was started again' : 'the app was not running');
    }
  }
}

const SIZES = "JSON.stringify({ wide: innerWidth, high: innerHeight, scale: devicePixelRatio, shown: document.visibilityState, body: document.body.getBoundingClientRect().width, top: scrollY, zoom: visualViewport.scale, offset: visualViewport.offsetTop })";

const STARTS = 4;

function pageIsDrawn() {
  const raw = execFileSync('adb', ['exec-out', 'screencap'], { maxBuffer: 1 << 27 });
  const width = raw.readUInt32LE(0);
  const height = raw.readUInt32LE(4);
  const first = raw.length - width * height * 4;
  const colours = new Map();
  let seen = 0;
  for (let y = Math.round(height * 0.15); y < height * 0.85; y += 3) {
    for (let x = Math.round(width * 0.4); x < width * 0.95; x += 3) {
      const colour = raw.readUInt32LE(first + (y * width + x) * 4) & 0xffffff;
      colours.set(colour, (colours.get(colour) ?? 0) + 1);
      seen++;
    }
  }
  return Math.max(...colours.values()) / seen < 0.995;
}

function isEvenAcross() {
  const raw = execFileSync('adb', ['exec-out', 'screencap'], { maxBuffer: 1 << 27 });
  const width = raw.readUInt32LE(0);
  const height = raw.readUInt32LE(4);
  const first = raw.length - width * height * 4;
  const colour = (x, y) => [0, 1, 2].map((part) => raw[first + (Math.round(height * y) * width + Math.round(width * x)) * 4 + part]);
  return [0.27, 0.29, 0.31].every((y) => {
    const left = colour(0.03, y);
    return colour(0.21, y).every((part, index) => Math.abs(part - left[index]) < 14);
  });
}

async function untilDrawn(limit) {
  const begin = Date.now();
  while (Date.now() - begin < limit) {
    if (pageIsDrawn()) return Math.round((Date.now() - begin) / 100) / 10;
    await sleep(300);
  }
  return -1;
}

async function lookAtEmptyPage(name) {
  picture(`r-${name}-empty`);
  writeFileSync(join(folder, `r-${name}-layers.txt`), shell('dumpsys SurfaceFlinger'));
  const attempts = [
    ['the sidebar button', () => press(/show or hide the sidebar/i, 2500)],
    ['the sidebar button again', () => press(/show or hide the sidebar/i, 2500)],
    ['leaving and coming back', async () => {
      shell('input keyevent 3');
      await sleep(2500);
      shell(`monkey -p ${packageName} --pct-syskeys 0 -c android.intent.category.LAUNCHER 1`);
      await sleep(5000);
    }],
  ];
  for (const [what, attempt] of attempts) {
    await attempt();
    notes.push(`${name}, after ${what}: ${pageIsDrawn() ? 'drawn' : 'still empty'}`);
  }
}

async function startAgainAndAgain() {
  let drawn = 0;
  for (let turn = 1; turn <= STARTS; turn++) {
    await start('', TEST_PAGE);
    await until(has(/Kite on a phone|Ad blocked|Your connection/), 25000);
    const seconds = await untilDrawn(15000);
    notes.push(`Start ${turn}: ${seconds < 0 ? 'still empty after 15 s' : `the page showed ${seconds} s after its title`}`);
    if (seconds >= 0) drawn++;
    else await lookAtEmptyPage(`start-${turn}`);
  }
  check('The page shows after every start', drawn === STARTS, `${drawn} of ${STARTS}`);
}

async function turnedPage(name) {
  picture(`r-${name}`);
  const seconds = await untilDrawn(15000);
  check(`The page shows: ${name}`, seconds >= 0, seconds < 0 ? 'the page area is empty' : `after ${seconds} s`);
  const page = await insidePage();
  const sizes = await page.run(SIZES);
  const frames = await page.run('new Promise((done) => { let count = 0; const end = Date.now() + 1000; const next = () => { count++; Date.now() < end ? requestAnimationFrame(next) : done(count); }; next(); setTimeout(() => done(count), 2500); })');
  const shot = await page.send('Page.captureScreenshot', { format: 'png' });
  if (shot?.data) writeFileSync(join(folder, `r-${name}-inside.png`), Buffer.from(shot.data, 'base64'));
  page.close();
  notes.push(`${name}: ${sizes}, ${frames} frames`);
  await sleep(1500);
  picture(`r-${name}-after`);
}

async function turnedTour() {
  const isWide = device === 'turned';
  if (isWide) {
    shell('wm size 1920x1200');
    shell('wm density 240');
    await hideCameraHole();
    await turn(false);
  }
  await firstStart();
  await startAgainAndAgain();
  await turnedPage('1-before');
  await turn(isWide);
  await sleep(1500);
  await turnedPage('2-turned');
  await swipeUp(0.7, 0.4, 0.7);
  await sleep(1500);
  picture('r-3-scrolled');
  openPage();
  await sleep(6000);
  await turnedPage('4-new-page');
  await openMenu();
  await sleep(800);
  picture('r-5-menu');
  await back(1200);
  await turn(!isWide);
  await sleep(1500);
  await turnedPage('6-back');
  check('The page can be turned', running(), 'the app stopped');
}

const SEEDS = [11, 23, 42, 77];
const TAPS = 3000;

async function wildTour() {
  if (device === 'wildtablet') {
    shell('wm size 1920x1200');
    shell('wm density 240');
    await hideCameraHole();
    await turn(false);
  }
  await firstStart();
  for (const seed of SEEDS) await step(`Wild tapping, round ${seed}`, async () => {
    await start('', TEST_PAGE);
    const said = shell(`monkey -p ${packageName} -s ${seed} --throttle 60 --pct-syskeys 0 --pct-anyevent 0 --pct-appswitch 4 --ignore-crashes --ignore-timeouts --ignore-security-exceptions ${TAPS} 2>&1 | tail -n 4`);
    await sleep(3000);
    picture(`w-${seed}`);
    notes.push(`Round ${seed}: ${said.trim().replace(/\s+/g, ' ')}`);
    shell('input keyevent 3');
    const list = await start();
    check(`Kite still opens after wild tapping, round ${seed}`, running() && list.length > 3, words(list));
  });
}

async function smallTour() {
  await firstStart();
  await start('', TEST_PAGE);
  await sleep(6000);
  const during = async (name, action) => {
    shell('logcat -c');
    const list = await action();
    writeFileSync(join(folder, `${name}-log.txt`), shell(`logcat -d -v time | grep -E '\\( *(${running().split(/\s+/).join('|')})\\)|InputDispatcher|WindowManager'`).split('\n').slice(-1500).join('\n'));
    writeFileSync(join(folder, `${name}-windows.txt`), shell('dumpsys window windows'));
    return list;
  };
  for (let turn = 1; turn <= 3; turn++) {
    const held = await during(`s-hold-${turn}`, () => longPress(spotOnPage('link'), `s-hold-${turn}`));
    check(`A long press opens a menu, round ${turn}`, /new tab|copy link/i.test(words(held)), words(held));
    const info = await during(`s-info-${turn}`, async () => {
      const icon = siteIcon();
      notes.push(`Places in the bar, round ${turn}: ${items().filter(({ text, label }) => text || label).map(({ text, label, box }) => `${(label || text).slice(0, 30)} [${box.join(' ')}]`).join(' · ')}`);
      if (icon) await tap(icon, 100);
      await sleep(2500);
      return look(`s-info-${turn}`);
    });
    const isOpen = /permissions|cookies|site settings/i.test(words(info));
    check(`The site info opens, round ${turn}`, isOpen, words(info));
    if (isOpen) await back(1500);
  }
  await step('Every settings row opens', openEveryRow);
}

async function quietTour() {
  setFlags('');
  await step('Who Kite talks to by itself', listenAlone);
}

async function phoneTour() {
  await firstStart();
  await step('The new tab page shows', async () => {
    const list = await look('3-new-tab');
    check('The new tab page shows', running() && list.length > 3, words(list));
    clean('The new tab page', list);
  });
  await step('Typing an address', async () => {
    const list = await typeAddress('3-typing');
    check('Typing an address shows suggestions', list.length > 4, words(list));
    clean('The suggestions', list);
  });
  for (const [name, item, expected] of [
    ['History', /^history$/i, /history/i],
    ['Downloads', /^downloads$/i, /download/i],
    ['Bookmarks', /^bookmarks$/i, /bookmark/i],
    ['Delete browsing data', /^(delete browsing data|delete data)$/i, /delete|time/i],
  ]) await step(`${name} opens`, () => openFromMenu(name, item, expected));

  await step('A page opens', async () => {
    const list = show('4-page', await findPageFlags());
    check('A page opens', (/Kite on a phone|Test page/.test(words(list)) || words(list).includes(HOST_COMPUTER)) && !/Aw, Snap/.test(words(list)), words(list));
    clean('A page', list);
    check('Websites see a current version', /Chrome\/1\d\d\./.test(browserName), browserName);
  });
  await step('The bar over a page', async () => {
    await swipeUp(0.7, 0.3);
    await sleep(900);
    await look('4-page-scrolled');
    const { width, height } = screen();
    shell(`input swipe ${Math.round(width / 2)} ${Math.round(height * 0.4)} ${Math.round(width / 2)} ${Math.round(height * 0.55)} 300`);
    await sleep(900);
    await look('4-page-back-up');
  });
  if (!translated) await step('Lists with content', async () => {
    openPage();
    await sleep(5000);
    await fillLists();
    await start(pageFlags, TEST_PAGE);
    await showLists('full');
  });
  await step('Boxes from a page can be closed', async () => {
    openPage();
    await sleep(5000);
    await tap(spotOnPage('ask'), 2000);
    const asked = await look('4-question');
    await press(/^(cancel|ok)$/i, 1500);
    check('Boxes from a page can be closed', /Really/.test(words(asked)) && !/Really/.test(words(items())), words(asked));
  });
  if (!translated) await step('Small windows over a page', async () => {
    await start('', TEST_PAGE);
    await sleep(4000);
    const hasIcon = await pressSiteIcon();
    const info = await look('4-site-info');
    const isOpen = /permissions|cookies|site settings/i.test(words(info));
    check('The site info opens', isOpen, `${hasIcon ? 'tapped' : 'no icon found'}: ${words(info)}`);
    if (isOpen) await back(1200);
    const held = await longPress(spotOnPage('link'), '4-long-press');
    check('A long press opens a menu', /new tab|copy/i.test(words(held)), words(held));
    await start(`--unsafely-treat-insecure-origin-as-secure=${TEST_PAGE.replace(/\/$/, '')}`, TEST_PAGE);
    await sleep(6000);
    await tap(spotOnPage('find'), 2500);
    const asked = await look('4-permission');
    const isAsking = /location/i.test(words(asked));
    check('A permission question shows', isAsking, words(asked));
    if (isAsking) await back(1200);
    await typeAddress('4-typing');
  });
  await step('The menu opens', async () => {
    await openMenu();
    const list = await look('5-menu');
    clean('The menu', list);
    await swipeUp(0.82, 0.22);
    await press(/^more$/i, 1200);
    await swipeUp(0.82, 0.22);
    const rest = await look('5-menu-end');
    check('The menu opens', menuIsOpen(list) && /make it yours/i.test(`${words(list)} ${words(rest)}`), `${words(list)} / ${words(rest)}`, 700);
    clean('The end of the menu', rest);
    await back(600);
    await back();
  });
  for (const [name, item, expected, own] of [
    ['Settings', /^settings$/i, /shield|appearance|search/i, 'settings'],
    ['Make it yours', /^make it yours$/i, /look|appearance|theme|colou?r/i, 'settings'],
    ['Sync', /^sync$/i, /sync|code|device/i, 'sync'],
    ['VPN', /^vpn$/i, /mullvad|vpn/i, 'vpn'],
    ['Workspaces', /^workspaces$/i, /workspace/i, 'workspaces'],
    ['Containers', /^containers$/i, /container/i, 'containers'],
  ]) await step(`${name} opens`, () => openFromMenu(name, item, expected, own));
  await step('Shield can be switched off for a site', async () => {
    openPage();
    await until(has(/Kite on a phone|Aw, Snap/), 12000);
    const state = () => items().find(({ text }) => /^(on|off) for this site$|\d blocked here$/i.test(text))?.text;
    await openMenu();
    const before = state();
    await press(/^shield$/i, 3500);
    await openMenu();
    const after = state();
    await look('6-shield');
    check('Shield can be switched off for a site', before && after && before !== after, `${before} → ${after}`);
    await press(/^shield$/i, 3000);
  });
  await step('Dark and light with a page open', async () => {
    openPage();
    await until(has(/Kite on a phone|Aw, Snap/), 12000);
    await sleep(2000);
    await switchColours(2);
    shell('cmd uimode night yes');
    await sleep(3500);
    await look('9-dark');
    await openMenu();
    await look('9-dark-menu');
    await back();
    if (!translated) await showLists('dark');
    openPage();
    await until(has(/Ask me|Aw, Snap/), 12000);
    await typeAddress('9-dark-typing');
    await openMenu();
    await pressInList(/^settings$/i);
    await sleep(3500);
    await look('9-dark-settings');
    await back();
    shell('cmd uimode night no');
    await sleep(2500);
  });

  await step('Android settings open', async () => {
    const settings = `am start -n ${packageName}/org.chromium.chrome.browser.settings.SettingsActivity`;
    shell(settings);
    await until(has(/navigate up/i), 9000);
    let before = '';
    for (let turn = 1; turn <= 5; turn++) {
      const list = await look(`7-android-settings-${turn}`);
      const now = words(list);
      if (turn === 1) check('Android settings open', list.length > 6, now);
      if (now === before) break;
      before = now;
      clean(`Android settings, part ${turn}`, list);
      await swipeUp(0.8, 0.3);
    }
    for (const [name, item, expected] of [
      ['About', /^about /i, /version/i],
      ['Search suggestions', /^show suggestions as you type$/i, /improve search/i],
      ['Privacy and security', /^privacy and security$/i, /browsing data/i],
    ]) {
      shell(`am force-stop ${packageName}`);
      shell(settings);
      await until(has(/navigate up/i), 15000);
      const found = await pressInList(item);
      const list = show(`7-${name.toLowerCase().replaceAll(' ', '-')}`, await until(has(expected), 5000));
      check(`${name} opens`, found && expected.test(words(list)), words(list));
      clean(name, list);
    }
  });
  await step('The tab overview opens', async () => {
    await start('', TEST_PAGE);
    await press(/tab_switcher_button$|switch or close tabs|open tabs|see \d+ tabs/i, 2000);
    const list = await look('8-tabs');
    check('The tab overview opens', /close all|search your tabs|standard tabs/i.test(words(list)), words(list));
    clean('The tab overview', list);
    await press(/^(\d+|no) (private|incognito).*|private tabs|incognito tabs/i, 1800);
    clean('The private tabs', await look('8-tabs-private'));
    if (/close all/i.test(words(list))) {
      await press(/^done$/i, 2000);
      check('Done leaves the tab overview', !/close all/i.test(words(items())), words(items()));
    } else await back();
  });
  await step('Kite in the app list', async () => {
    shell('input keyevent 3');
    await sleep(1500);
    await swipeUp(0.73, 0.21);
    await sleep(1500);
    picture('8-app-list');
  });
  await step('A private tab opens', async () => {
    await start();
    await openMenu();
    const found = await press(/^private tab$/i, 2500);
    const list = show('9-private-tab', await until(has(/private|incognito/i), 9000));
    check('A private tab opens', found && running() && /private|incognito/i.test(words(list)), words(list));
    clean('A private tab', list);
  });
  if (!translated) await step('A website on the internet opens', async () => {
    openPage('https://example.com/');
    await sleep(9000);
    const list = await look('9-internet');
    check('A website on the internet opens', /example\.com/.test(words(list)) && !/Aw, Snap|can.t be reached/i.test(words(list)), words(list));
  });
  if (!translated) await step('Calls keep your IP address to themselves', tryCalls);
  if (!translated) await step('Kite’s pages from the inside', () => lookInsideApp('phone'));
  if (!translated) await step('Every settings row opens', openEveryRow);
  if (!translated) await step('A Vane account can be added', addVaneAccount);
}

async function turn(portrait) {
  shell('settings put system accelerometer_rotation 0');
  for (const rotation of [0, 1]) {
    shell(`settings put system user_rotation ${rotation}`);
    await sleep(2500);
    const { width, height } = screen();
    if ((height > width) === portrait) return;
  }
}

function setBlack(on) {
  const file = `/data/data/${packageName}/shared_prefs/${packageName}_preferences.xml`;
  shell(`am force-stop ${packageName}`);
  shell(`f=${file}; o=$(stat -c %u:%g $f); if grep -q '"kite_oled"' $f; then sed -i 's/name="kite_oled" value="[a-z]*"/name="kite_oled" value="${on}"/' $f; else sed -i 's#</map>#<boolean name="kite_oled" value="${on}" /></map>#' $f; fi; chown $o $f; chmod 660 $f; restorecon $f`);
  notes.push(`Black theme: ${shell(`grep -o '"kite_oled" value="[a-z]*"' ${file}`).trim() || 'could not be set'}`);
}

async function tabletTour() {
  const [, wide, high] = shell('wm size').match(/(\d+)x(\d+)/) ?? [0, 2560, 1600];
  shell(Number(wide) > Number(high) ? 'wm size 1920x1200' : 'wm size 1200x1920');
  shell('wm density 240');
  await hideCameraHole();
  await turn(false);
  await firstStart();
  const pressInSidebar = async (name, pattern, expected, file, isWindow = false, own = '') => step(name, async () => {
    const found = await press(pattern, 2000);
    const list = await until((now) => own || expected.test(words(now)), 9000);
    const inside = own ? await windowText(own) : '';
    show(file, own ? items() : list);
    check(name, found && expected.test(own ? inside : words(list)), found ? `${words(list)} ${inside}`.slice(0, 500) : `not found on: ${words(list)}`);
    clean(name, list);
    if (isWindow) await back(1500);
  });
  const newTab = async () => { await press(/^new tab$/i, 1500); return until(has(/trackers? blocked/i), 8000); };

  await step('The tablet home page', async () => {
    const list = await look('t01-home');
    check('The sidebar shows its room and the add button', /personal/i.test(words(list)) && /new tab/i.test(words(list)), words(list), 600);
    check('The sidebar has its four buttons', ['bookmarks', 'history', 'downloads', 'settings'].every((name) => list.some(({ text, label }) => new RegExp(`^${name}$`, 'i').test(text || label))), words(list), 600);
    check('The bar has the sidebar and split buttons', /show or hide the sidebar/i.test(words(list)) && /split view/i.test(words(list)) === canSplit(), words(list), 600);
    clean('The tablet home page', list);
  });
  await step('Typing on the tablet', async () => {
    const list = await typeAddress('t01-typing');
    check('Typing on the tablet shows suggestions', list.length > 4, words(list), 500);
  });
  await step('The tablet menu', async () => {
    await openMenu();
    const list = await look('t02-menu');
    check('The tablet menu', menuIsOpen(list), words(list), 600);
    clean('The tablet menu', list);
    await back();
  });
  await step('A page on the tablet', async () => {
    const list = show('t03-page', await findPageFlags());
    check('A page on the tablet', /Kite on a phone|Ad blocked/.test(words(list)) && !/Aw, Snap/.test(words(list)), words(list));
    if (await press(/^your connection to this|connection is/i, 2500)) {
      const card = await look('t03-site-card');
      check('The tablet site card opens', /permissions|cookies|site settings/i.test(words(card)), words(card));
      await back();
    }
    await openMenu();
    await look('t04-page-menu');
    await back();
  });
  await step('The sidebar hides and comes back', async () => {
    const button = /show or hide the sidebar/i;
    const found = await press(button, 1500);
    const hidden = await look('t05-sidebar-hidden');
    check('The sidebar hides', found && !/personal/i.test(words(hidden)), words(hidden));
    await press(button, 1500);
    const shown = await look('t06-sidebar-back');
    check('The sidebar comes back', /personal/i.test(words(shown)), words(shown));
  });
  if (!translated) await step('A heavy page fills the room of the sidebar', async () => {
    const button = /show or hide the sidebar/i;
    openPage('https://getkite.pages.dev/docs/');
    await sleep(10000);
    await press(button, 1200);
    picture('t06-heavy-soon');
    const soon = isEvenAcross();
    await sleep(5000);
    picture('t06-heavy-later');
    check('A heavy page fills the room of the sidebar', isEvenAcross(), soon ? 'right away' : 'after a moment');
    await press(button, 1500);
    openPage();
    await sleep(5000);
  });
  await pressInSidebar('Settings from the sidebar', /^settings$/i, /shield|appearance|search/i, 't07-settings', true, 'settings');
  await pressInSidebar('History from the sidebar', /^history$/i, /clear|delete browsing data/i, 't08-history', true);
  await pressInSidebar('Bookmarks from the sidebar', /^bookmarks$/i, /bookmark/i, 't08-bookmarks', true);
  await pressInSidebar('Downloads from the sidebar', /^downloads$/i, /download|files/i, 't08-downloads', true);
  for (const [name, item, expected, own] of [
    ['VPN', /^vpn$/i, /mullvad|vpn/i, 'vpn'],
    ['Sync', /^sync$/i, /sync|code|device/i, 'sync'],
    ['Workspaces', /^workspaces$/i, /workspace/i, 'workspaces'],
    ['Containers', /^containers$/i, /container/i, 'containers'],
    ['Delete browsing data', /^delete data$/i, /history|cookies/i, ''],
  ]) await step(`${name} opens on the tablet`, () => openFromMenu(name, item, expected, own));
  await pressInSidebar('Private tabs from the sidebar', /^(\d+|no) private tabs?$|private tabs/i, /new private tab|incognito/i, 't09-private');
  await pressInSidebar('Normal tabs from the sidebar', /^\d+ (standard )?tabs?$/i, /personal/i, 't10-normal-again');
  await step('The tablet in dark', async () => {
    await switchColours(1);
    shell('cmd uimode night yes');
    await sleep(3500);
    await look('t11-dark-page');
    for (const [name, pattern] of [['settings', /^settings$/i], ['history', /^history$/i], ['downloads', /^downloads$/i]]) {
      await press(pattern, 3500);
      if (name === 'settings') {
        check('Dark settings on the tablet', /privacy/i.test(await windowText(name)), 'the card stayed empty');
        await sleep(1000);
      }
      picture(`t11-dark-${name}`);
      await back(1500);
    }
    await newTab();
    await look('t12-dark-home');
    await openMenu();
    await look('t13-dark-menu');
    await back();
  });
  await step('The tablet in black', async () => {
    setBlack(true);
    await start(pageFlags);
    await newTab();
    await look('t14-black-home');
    await openMenu();
    await look('t15-black-menu');
    await back();
    setBlack(false);
    shell('cmd uimode night no');
    await sleep(2000);
  });
  await step('The tablet upright', async () => {
    await start(pageFlags, TEST_PAGE);
    await turn(true);
    await sleep(2500);
    const list = await look('t16-upright');
    await sleep(5000);
    picture('t16-upright-later');
    await press(/^history$/i, 3500);
    picture('t16-upright-history');
    await back(1500);
    check('The tablet upright', running() && list.length > 3, words(list));
    await newTab();
    await look('t17-upright-home');
    await turn(false);
  });
  if (canSplit()) await step('Two windows side by side', async () => {
    const found = await press(/split view/i, 6000);
    const list = show('t18-split', items());
    check('Two windows side by side', found && running() && /mode=multi-window|windowingMode=multi-window/.test(shell('dumpsys activity activities')), words(list));
  });
  await step('The tablet without test options', async () => {
    const list = show('t19-plain', await start());
    check('The tablet without test options', running() && list.length > 3, words(list));
  });
  if (!translated) await step('Kite’s pages from the inside', () => lookInsideApp('tablet'));
}

if (device === 'tablet') await tabletTour();
else if (device === 'small') await smallTour();
else if (device === 'quiet') await quietTour();
else if (device.startsWith('turned')) await turnedTour();
else if (device.startsWith('wild')) await wildTour();
else await phoneTour();

notes.push(`Status bar at the end ${JSON.stringify(statusBar())}`);
notes.push(`Time per step\n${times.join('\n')}`);
watcher.kill();
await sleep(1000);
live.end();
const lines = readFileSync(join(folder, 'live.txt'), 'utf8').split('\n');
writeFileSync(join(folder, 'live.txt'), lines.slice(-6000).join('\n'));
const { ours, pages } = crashes();
check('The app itself never crashed', !ours.length, `${ours.length} times`);
check('Kite always answered', !freezeSeen, freezeSeen);
check('No page crashed', !pages, `${translated ? 'Aw, Snap: ' : ''}${pages} page crashes${translated ? ', most of them where the test phone starts pages the way it can’t' : ''}`);
writeFileSync(join(folder, 'crash.txt'), shell('logcat -d -b crash'));
writeFileSync(join(folder, 'log.txt'), lines.filter((line) => / [WEF]\//.test(line)).filter((line) => /chromium|kite|AndroidRuntime|cr_/i.test(line)).slice(-400).join('\n'));
writeFileSync(join(folder, 'results.json'), JSON.stringify(results, null, 1));
writeFileSync(join(folder, 'letters.json'), JSON.stringify(written));
writeFileSync(join(folder, 'notes.txt'), notes.join('\n\n'));
adb('pull', '/system/fonts/Roboto-Regular.ttf', join(folder, '..', 'phone-letters.ttf'));
const urgent = ({ name }) => (/^KITE (CRASHED|FROZE)/.test(name) ? 0 : 1);
const report = [...results].sort((one, other) => urgent(one) - urgent(other)).map(({ name, ok, untestable, detail }) => `${ok ? 'OK' : untestable ? 'NOT TESTABLE' : 'NOT OK'} ${name}${ok ? '' : ` (${detail})`}`).join('\n');
console.log(`::notice title=Trying Kite on a ${device}::${report.replace(/%/g, '%25').replace(/\n/g, '%0A')}`);
server.close();
process.exit(0);
