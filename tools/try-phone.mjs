import { execFileSync, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [app, folder] = process.argv.slice(2);
const packageName = 'io.github.rl_realhyper.kite';
const results = [];
const notes = [];
mkdirSync(folder, { recursive: true });

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const adb = (...args) => spawnSync('adb', args, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 240000 });
const shell = (command) => adb('shell', command).stdout ?? '';
const check = (name, ok, detail = '') => { results.push({ name, ok: Boolean(ok), detail: String(detail).slice(0, 300) }); console.log(ok ? 'OK' : 'NOT OK', name, String(detail).slice(0, 200)); };

function picture(name) {
  writeFileSync(join(folder, `${name}.png`), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 27 }));
}

function items() {
  shell('uiautomator dump /sdcard/view.xml');
  const xml = shell('cat /sdcard/view.xml');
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

let opened = false;
async function step(name, work) {
  if (!opened && results.length > 1) return;
  try { await work(); } catch (error) { check(name, false, error.message); }
}

const page = '<!doctype html><meta name=viewport content="width=device-width"><title>Test page</title><h1>Test page</h1><p>Kite on a phone</p><div class="adsbygoogle" style="height:60px;background:orange">Ad</div><script src="https://securepubads.g.doubleclick.net/tag/js/gpt.js" onload="document.title=\'Ad loaded\'" onerror="document.title=\'Ad blocked\'"></script>';
const server = createServer((_, answer) => answer.writeHead(200, { 'content-type': 'text/html' }).end(page)).listen(8099);

notes.push(`Phone: Android ${shell('getprop ro.build.version.release').trim()}, ${shell('getprop ro.product.cpu.abilist').trim()}`);
const installed = adb('install', '-r', app);
check('The app installs', /Success/.test(installed.stdout), `${installed.stdout} ${installed.stderr}`.trim());
shell('logcat -c');

await step('The app opens', async () => {
  shell(`monkey -p ${packageName} -c android.intent.category.LAUNCHER 1`);
  await sleep(25000);
  const list = await look('1-first-start');
  opened = Boolean(running()) && list.length > 3;
  check('The app opens', opened, words(list));
});
await step('The first start can be finished', async () => {
  for (let turn = 1; turn <= 10; turn++) {
    const next = await press(/^(get started|start|next|continue|accept.*|skip|done|finish|no thanks|not now|open kite|start browsing|allow|don.t allow)$/i, 3000);
    if (!next) break;
    notes.push(`Pressed ${next.text || next.label}`);
    await look(`2-start-${turn}`);
  }
});
await step('The new tab page shows', async () => {
  const list = await look('3-new-tab');
  check('The new tab page shows', running() && list.length > 3, words(list));
});
await step('A page opens', async () => {
  shell(`am start -a android.intent.action.VIEW -d http://10.0.2.2:8099/ -p ${packageName}`);
  await sleep(9000);
  const list = await look('4-page');
  check('A page opens', /Kite on a phone|Test page/.test(words(list)), words(list));
});
await step('The menu opens', async () => {
  await press(/menu_button$|customi[sz]e and control|more options/i);
  const list = await look('5-menu');
  check('The menu opens', /settings/i.test(words(list)), words(list));
});
await step('Settings open', async () => {
  shell('input swipe 540 1500 540 700 300');
  await sleep(800);
  await press(/^settings$/i, 4000);
  const list = await look('6-settings');
  check('Settings open', /shield|appearance|privacy/i.test(words(list)), words(list));
  shell('input swipe 540 1600 540 400 300');
  await sleep(1200);
  await look('6-settings-more');
  await back();
});
await step('The tab overview opens', async () => {
  await press(/tab_switcher_button$|switch or close tabs|open tabs/i, 3000);
  const list = await look('7-tabs');
  check('The tab overview opens', list.length > 3, words(list));
  await press(/^(private|incognito).*|private tabs/i, 2500);
  await look('7-tabs-private');
  await back();
});
await step('Dark colours', async () => {
  shell('cmd uimode night yes');
  await sleep(4000);
  shell(`am start -a android.intent.action.VIEW -d http://10.0.2.2:8099/ -p ${packageName}`);
  await sleep(5000);
  await look('8-dark');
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

const crashes = shell('logcat -d -b crash').trim();
check('Nothing crashed', !crashes.includes(packageName), crashes.split('\n').slice(0, 12).join(' / '));
writeFileSync(join(folder, 'crash.txt'), crashes);
writeFileSync(join(folder, 'log.txt'), shell(`logcat -d -v brief *:W`).split('\n').filter((line) => /chromium|kite|AndroidRuntime|cr_/i.test(line)).slice(-400).join('\n'));
writeFileSync(join(folder, 'results.json'), JSON.stringify(results, null, 1));
writeFileSync(join(folder, 'notes.txt'), notes.join('\n\n'));
const report = results.map(({ name, ok, detail }) => `${ok ? 'OK' : 'NOT OK'} ${name}${ok ? '' : ` (${detail})`}`).join('\n');
console.log(`::notice title=Trying Kite on a phone::${report.replace(/%/g, '%25').replace(/\n/g, '%0A')}`);
server.close();
