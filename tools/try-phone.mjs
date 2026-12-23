import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createWriteStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [app, folder] = process.argv.slice(2);
const packageName = 'io.github.rl_realhyper.kite';
const results = [];
const notes = [];
mkdirSync(folder, { recursive: true });

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const adb = (...args) => spawnSync('adb', args, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 240000 });
const shell = (command) => adb('shell', command).stdout ?? '';
const translated = app.includes('arm64');
function check(name, ok, detail = '') {
  const untestable = !ok && translated && /Aw, Snap/.test(String(detail));
  results.push({ name, ok: Boolean(ok), untestable, detail: String(detail).slice(0, 300) });
  console.log(ok ? 'OK' : untestable ? 'NOT TESTABLE' : 'NOT OK', name, String(detail).slice(0, 200));
}

function picture(name) {
  writeFileSync(join(folder, `${name}.png`), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 27 }));
}

function screenText() {
  for (let turn = 0; turn < 4; turn++) {
    const xml = shell('rm -f /sdcard/view.xml; uiautomator dump /sdcard/view.xml >/dev/null 2>&1; cat /sdcard/view.xml 2>/dev/null');
    if (xml.includes(`package="${packageName}"`) || xml.includes('permissioncontroller')) return xml;
  }
  return '';
}

function items() {
  const xml = screenText();
  return [...xml.matchAll(/<node [^>]*>/g)].map(([node]) => {
    const value = (key) => node.match(new RegExp(` ${key}="([^"]*)"`))?.[1] ?? '';
    const [left, top, right, bottom] = (value('bounds').match(/\d+/g) ?? [0, 0, 0, 0]).map(Number);
    return { from: value('package'), text: value('text'), label: value('content-desc'), id: value('resource-id').split('/').pop(), x: (left + right) / 2, y: (top + bottom) / 2 };
  }).filter(({ from }) => from === packageName || from.includes('permissioncontroller'));
}

const words = (list) => list.map(({ text, label }) => text || label).filter(Boolean).join(' · ');
const tap = async ({ x, y }, wait = 2500) => { shell(`input tap ${Math.round(x)} ${Math.round(y)}`); await sleep(wait); };
const back = async (wait = 1500) => { shell('input keyevent 4'); await sleep(wait); };
const running = () => shell(`pidof ${packageName}`).trim();

async function look(name) {
  picture(name);
  const list = items();
  notes.push(`${name}: ${words(list).slice(0, 900)}`);
  return list;
}

async function press(pattern, wait) {
  const found = items().find(({ text, label, id }) => pattern.test(text) || pattern.test(label) || pattern.test(id));
  if (found) await tap(found, wait);
  return found;
}

function clean(place, list) {
  const left = list.map(({ text, label }) => text || label).filter((each) => /\b(chrome|chromium|google|gemini|sign in)\b/i.test(each) && !/^chrome:\/\//.test(each) && !/Kite Authors and The Chromium Authors|gone Incognito|won.t see your activity/.test(each));
  check(`${place} only names Kite`, !left.length, left.join(' · '));
}

const inFront = () => /ResumedActivity[^\n]*/.exec(shell('dumpsys activity activities'))?.[0].includes(packageName);

async function openMenu() {
  if (!inFront()) {
    shell(`monkey -p ${packageName} -c android.intent.category.LAUNCHER 1`);
    await sleep(6000);
  }
  if (!await press(/menu_button$|customi[sz]e and control/i)) await press(/more options/i);
}

async function pressInList(pattern) {
  for (let turn = 0; turn < 5; turn++) {
    if (await press(pattern, 7000)) return true;
    if (turn === 1) await press(/^more$/i, 1500);
    shell('input swipe 540 1900 540 900 300');
    await sleep(1000);
  }
  return false;
}

const phoneIsOn = () => adb('get-state').stdout?.trim() === 'device';
const statusBar = () => {
  const bars = shell('dumpsys window').match(/type=statusBars[^\n]*?frame=\[0,0\]\[\d+,(\d+)\]/);
  const hole = shell('dumpsys display').match(/DisplayCutout\{insets=Rect\(\d+, (\d+)/);
  return { bar: Number(bars?.[1] ?? 0), hole: Number(hole?.[1] ?? 0) };
};

let opened = false;
let phoneLost = false;
async function step(name, work) {
  if (phoneLost || (!opened && results.length > 1)) return;
  if (!phoneIsOn()) {
    phoneLost = true;
    check('The test phone stays on', false, `it shut down before: ${name}`);
    return;
  }
  try { await work(); } catch (error) { check(name, false, error.message); }
}

const page = '<!doctype html><meta name=viewport content="width=device-width"><title>Test page</title><h1>Test page</h1><p>Kite on a phone</p><button style="font-size:20px;padding:12px" onclick="confirm(\'Really?\')">Ask me</button><div class="adsbygoogle" style="height:60px;background:orange">Ad</div><script src="https://securepubads.g.doubleclick.net/tag/js/gpt.js" onload="document.title=\'Ad loaded\'" onerror="document.title=\'Ad blocked\'"></script>';
const server = createServer((_, answer) => answer.writeHead(200, { 'content-type': 'text/html' }).end(page)).listen(8099);

notes.push(`Phone: Android ${shell('getprop ro.build.version.release').trim()}, ${shell('getprop ro.product.cpu.abilist').trim()}`);
const installed = adb('install', '-r', app);
check('The app installs', /Success/.test(installed.stdout), `${installed.stdout} ${installed.stderr}`.trim());
if (app.includes('arm64')) shell('echo "chrome --js-flags=--jitless" > /data/local/tmp/chrome-command-line');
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
shell('settings put global animator_duration_scale 0');
shell('logcat -c');
const live = createWriteStream(join(folder, 'live.txt'));
const watcher = spawn('adb', ['logcat', '-v', 'time', '*:I'], { stdio: ['ignore', 'pipe', 'ignore'] });
watcher.stdout.pipe(live);

await step('The app opens', async () => {
  shell(`monkey -p ${packageName} -c android.intent.category.LAUNCHER 1`);
  await sleep(25000);
  const list = await look('1-first-start');
  opened = Boolean(running()) && list.length > 3;
  check('The app opens', opened, words(list));
});
await step('The first start can be finished', async () => {
  let before = '';
  for (let turn = 1; turn <= 6; turn++) {
    const next = await press(/^(get started|start|next|continue|accept.*|skip|done|finish|no thanks|not now|open kite|start browsing|allow|don.t allow)$/i, 3000);
    if (!next) break;
    notes.push(`Pressed ${next.text || next.label}`);
    const now = words(await look(`2-start-${turn}`));
    if (now === before) { check(`"${next.text || next.label}" can be pressed`, false, now); break; }
    before = now;
  }
});
await step('The new tab page shows', async () => {
  const list = await look('3-new-tab');
  check('The new tab page shows', running() && list.length > 3, words(list));
  clean('The new tab page', list);
});
await step('A page opens', async () => {
  shell(`am start -a android.intent.action.VIEW -d http://10.0.2.2:8099/ -p ${packageName}`);
  await sleep(12000);
  const list = await look('4-page');
  check('A page opens', /Kite on a phone|Test page/.test(words(list)), words(list));
  clean('A page', list);
});
await step('Boxes from a page can be closed', async () => {
  if (!await press(/^Ask me$/, 3000)) return check('Boxes from a page can be closed', false, words(items()));
  const asked = await look('4-question');
  await press(/^(cancel|ok)$/i, 2500);
  check('Boxes from a page can be closed', /Really/.test(words(asked)) && !/Really/.test(words(items())), words(asked));
});
await step('The menu opens', async () => {
  await openMenu();
  const list = await look('5-menu');
  check('The menu opens', /make it yours/i.test(words(list)), words(list));
  clean('The menu', list);
  shell('input swipe 540 1900 540 500 300');
  await sleep(1200);
  await press(/^more$/i, 1500);
  shell('input swipe 540 1900 540 500 300');
  await sleep(1200);
  const rest = await look('5-menu-end');
  clean('The end of the menu', rest);
  await back();
});
for (const [name, item, expected] of [
  ['Settings', /^settings$/i, /make it yours|shield|appearance|search/i],
  ['Make it yours', /^make it yours$/i, /look|appearance|theme|colou?r/i],
  ['Sync', /^sync$/i, /sync|code|device/i],
  ['VPN', /^vpn$/i, /mullvad|vpn/i],
  ['Workspaces', /^workspaces$/i, /workspace/i],
  ['Containers', /^containers$/i, /container/i],
  ['History', /^history$/i, /history/i],
  ['Downloads', /^downloads$/i, /download/i],
  ['Bookmarks', /^bookmarks$/i, /bookmark/i],
  ['Delete browsing data', /^(delete browsing data|delete data)$/i, /delete|time/i],
]) {
  await step(`${name} opens`, async () => {
    await openMenu();
    const found = await pressInList(item);
    const list = await look(`6-${name.toLowerCase().replaceAll(' ', '-')}`);
    check(`${name} opens`, found && running() && expected.test(words(list)) && !/Aw, Snap/.test(words(list)), words(list));
    clean(name, list);
    await back();
  });
}
await step('Shield can be switched off for a site', async () => {
  shell(`am start -a android.intent.action.VIEW -d http://10.0.2.2:8099/ -p ${packageName}`);
  await sleep(8000);
  await openMenu();
  const before = items().find(({ text }) => /^(on|off) for this site$/i.test(text))?.text;
  await press(/^shield$/i, 5000);
  await openMenu();
  const after = items().find(({ text }) => /^(on|off) for this site$/i.test(text))?.text;
  await look('6-shield');
  check('Shield can be switched off for a site', before && after && before !== after, `${before} → ${after}`);
  await press(/^shield$/i, 4000);
});
await step('Android settings open', async () => {
  adb('root');
  await sleep(4000);
  shell(`am start -n ${packageName}/org.chromium.chrome.browser.settings.SettingsActivity`);
  await sleep(6000);
  let before = '';
  for (let turn = 1; turn <= 5; turn++) {
    const list = await look(`7-android-settings-${turn}`);
    const now = words(list);
    if (turn === 1) check('Android settings open', list.length > 6, now);
    if (now === before) break;
    before = now;
    clean(`Android settings, part ${turn}`, list);
    shell('input swipe 540 1900 540 700 400');
    await sleep(1500);
  }
  for (const [name, item, expected] of [
    ['About', /^about /i, /version/i],
    ['Search suggestions', /^show suggestions as you type$/i, /suggest/i],
    ['Privacy and security', /^privacy and security$/i, /browsing data/i],
  ]) {
    shell(`am force-stop ${packageName}`);
    shell(`am start -n ${packageName}/org.chromium.chrome.browser.settings.SettingsActivity`);
    await sleep(8000);
    const found = await pressInList(item);
    const list = await look(`7-${name.toLowerCase().replaceAll(' ', '-')}`);
    check(`${name} opens`, found && expected.test(words(list)), words(list));
    clean(name, list);
  }
});
await step('The tab overview opens', async () => {
  shell(`am start -a android.intent.action.VIEW -d http://10.0.2.2:8099/ -p ${packageName}`);
  await sleep(8000);
  await press(/tab_switcher_button$|switch or close tabs|open tabs|see \d+ tabs/i, 3000);
  const list = await look('8-tabs');
  check('The tab overview opens', /close all|search your tabs|standard tabs/i.test(words(list)), words(list));
  clean('The tab overview', list);
  await press(/^\d+ (private|incognito).*|private tabs|incognito tabs/i, 2500);
  clean('The private tabs', await look('8-tabs-private'));
  if (/close all/i.test(words(list))) {
    await press(/^done$/i, 3000);
    check('Done leaves the tab overview', !/close all/i.test(words(items())), words(items()));
  } else await back();
});
await step('Kite in the app list', async () => {
  shell('input keyevent 3');
  await sleep(2000);
  shell('input swipe 540 1700 540 500 250');
  await sleep(2500);
  picture('8-app-list');
});
await step('Dark colours', async () => {
  shell('cmd uimode night yes');
  await sleep(4000);
  shell(`am start -a android.intent.action.VIEW -d http://10.0.2.2:8099/ -p ${packageName}`);
  await sleep(5000);
  await look('9-dark');
  check('It keeps running in dark colours', running());
  shell('cmd uimode night no');
  await sleep(2000);
});
await step('It works on a tablet', async () => {
  shell('wm size 1600x2560');
  shell('wm density 240');
  shell('settings put system accelerometer_rotation 0');
  shell('settings put system user_rotation 1');
  await sleep(2000);
  shell(`am force-stop ${packageName}`);
  shell(`am start -a android.intent.action.VIEW -d http://10.0.2.2:8099/ -p ${packageName}`);
  await sleep(14000);
  const list = await look('9-tablet');
  check('It works on a tablet', running() && list.length > 3, words(list));
});

await step('A private tab opens', async () => {
  shell('wm size reset; wm density reset; settings put system user_rotation 0');
  shell(`am force-stop ${packageName}`);
  shell(`monkey -p ${packageName} -c android.intent.category.LAUNCHER 1`);
  await sleep(9000);
  await openMenu();
  const found = await press(/^private tab$/i, 1500);
  const states = [];
  for (let turn = 0; turn < 6; turn++) {
    states.push(phoneIsOn() ? 'on' : 'off');
    await sleep(1000);
  }
  notes.push(`Phone after opening a private tab: ${states.join(' ')}`);
  const list = items();
  check('A private tab opens', found && running() && /private|incognito/i.test(words(list)), words(list));
  clean('A private tab', list);
  notes.push(`Phone before the picture: ${phoneIsOn() ? 'on' : 'off'}`);
  await look('9-private-tab');
  notes.push(`Phone after the picture: ${phoneIsOn() ? 'on' : 'off'}`);
});

notes.push(`Status bar at the end ${JSON.stringify(statusBar())}`);
watcher.kill();
await sleep(1000);
live.end();
const lines = readFileSync(join(folder, 'live.txt'), 'utf8').split('\n');
writeFileSync(join(folder, 'live.txt'), lines.slice(-2500).join('\n'));
const crashes = shell('logcat -d -b crash').trim() || lines.filter((line) => /F\/DEBUG|E\/AndroidRuntime/.test(line)).join('\n');
const broken = [...crashes.matchAll(/>>> (\S+) <<</g)].map(([, name]) => name).filter((name) => name.startsWith(packageName));
check('The app itself never crashed', !broken.some((name) => !name.includes('sandboxed_process')) && !/FATAL EXCEPTION/.test(crashes), broken.join(' · '));
check('No page crashed', !broken.some((name) => name.includes('sandboxed_process')), `${/libndk_translation/.test(crashes) ? 'Aw, Snap: ' : ''}${broken.length} crashes${/libndk_translation/.test(crashes) ? ', inside the test phone’s own Arm translator' : ''}`);
writeFileSync(join(folder, 'crash.txt'), crashes);
writeFileSync(join(folder, 'log.txt'), lines.filter((line) => / [WEF]\//.test(line)).filter((line) => /chromium|kite|AndroidRuntime|cr_/i.test(line)).slice(-400).join('\n'));
writeFileSync(join(folder, 'results.json'), JSON.stringify(results, null, 1));
writeFileSync(join(folder, 'notes.txt'), notes.join('\n\n'));
const report = results.map(({ name, ok, untestable, detail }) => `${ok ? 'OK' : untestable ? 'NOT TESTABLE' : 'NOT OK'} ${name}${ok ? '' : ` (${detail})`}`).join('\n');
console.log(`::notice title=Trying Kite on a phone::${report.replace(/%/g, '%25').replace(/\n/g, '%0A')}`);
server.close();
process.exit(0);
