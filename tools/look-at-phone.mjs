import { execFileSync, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { buildEagerHelper } from './eager-update-helper.mjs';

const [app, folder] = process.argv.slice(2);
const APP = 'io.github.rl_realhyper.kite';
const HOST = process.env.KITE_HOST ?? '10.0.2.2';
const DOOR = 9333;
const notes = [];
mkdirSync(folder, { recursive: true });
const adb = (...args) => spawnSync('adb', args, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 120000 });
const shell = (command) => adb('shell', command).stdout ?? '';
const note = (text) => { notes.push(text); console.log(text); };
const picture = (name) => writeFileSync(join(folder, `${name}.png`), execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 27 }));
const nodes = () => [...shell('rm -f /sdcard/view.xml; uiautomator dump /sdcard/view.xml >/dev/null 2>&1; cat /sdcard/view.xml').matchAll(/<node [^>]*>/g)].map(([node]) => {
  const value = (key) => node.match(new RegExp(` ${key}="([^"]*)"`))?.[1] ?? '';
  const [left, top, right, bottom] = (value('bounds').match(/\d+/g) ?? [0, 0, 0, 0]).map(Number);
  return { text: value('text') || value('content-desc'), id: value('resource-id').split('/').pop(), x: Math.round((left + right) / 2), y: Math.round((top + bottom) / 2) };
});
async function press(pattern, wait = 1500) {
  const found = nodes().find(({ text, id }) => pattern.test(text) || pattern.test(id));
  if (found) { shell(`input tap ${found.x} ${found.y}`); await sleep(wait); }
  return found;
}
const find = (pattern) => nodes().find(({ text, id }) => pattern.test(text) || pattern.test(id));
const touch = (place) => { if (place) shell(`input tap ${place.x} ${place.y}`); };
async function film(name, seconds, action) {
  const camera = spawnSync('adb', ['shell', `(screenrecord --time-limit ${seconds} --bit-rate 12000000 /sdcard/${name}.mp4 >/dev/null 2>&1 &) ; sleep 0.6`]);
  if (camera.status) note(`${name}: no film`);
  await action();
  await sleep(seconds * 1000 + 900);
  adb('pull', `/sdcard/${name}.mp4`, join(folder, `${name}.mp4`));
}
async function inPage(code, path = '') {
  adb('forward', `tcp:${DOOR}`, 'localabstract:chrome_devtools_remote');
  const page = (await (await fetch(`http://127.0.0.1:${DOOR}/json`)).json()).find(({ url }) => url.includes(`:8099/${path}`));
  if (!page) return 'no page';
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done) => { socket.onopen = done; });
  const answer = await new Promise((done) => { socket.onmessage = ({ data }) => done(JSON.parse(data).result?.result?.value); socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: code, returnByValue: true } })); });
  socket.close();
  return answer;
}

function putInto(apk, name, file) {
  const bytes = readFileSync(apk);
  const entry = bytes.indexOf(Buffer.from(name));
  const head = entry - 30;
  const size = bytes.readUInt32LE(head + 22);
  const data = entry + name.length + bytes.readUInt16LE(head + 28);
  const content = readFileSync(file);
  if (entry < 0 || bytes.readUInt32LE(head) !== 0x04034b50 || bytes.readUInt16LE(head + 8) !== 0 || content.length > size) throw new Error(`${name} does not fit: ${content.length} of ${size}`);
  bytes.fill(0, data, data + size);
  content.copy(bytes, data);
  writeFileSync(apk, bytes);
}

async function tryReminder() {
  const installed = shell(`pm path ${APP}`).match(/package:(\S+)/)[1];
  cpSync(app, 'eager.apk');
  buildEagerHelper(resolve('eager-helper'), { GOOS: 'android', GOARCH: 'arm64' });
  putInto('eager.apk', 'lib/arm64-v8a/libkiteupdate.so', 'eager-helper');
  shell(`am force-stop ${APP}`);
  adb('root');
  await sleep(3000);
  adb('connect', process.env.ANDROID_SERIAL);
  adb('push', 'eager.apk', '/data/local/tmp/eager.apk');
  shell(`cat /data/local/tmp/eager.apk > ${installed}`);
  open(`http://${HOST}:8099/`);
  await sleep(112000);
  let reminder;
  for (let turn = 0; turn < 20 && !reminder; turn++) { reminder = find(/^kite [\d.]+ is out$/i); if (!reminder) await sleep(1000); }
  picture('reminder');
  const button = reminder && await press(/^update kite$/i, 4000);
  picture('reminder-pressed');
  const isThere = Boolean(button && find(/version [\d.]+ is out/i));
  note(`::${isThere ? 'notice' : 'error'} title=Update reminder::${reminder ? `"${reminder.text}", ${isThere ? 'the button opens the update' : 'but the button does not open the update'}` : 'No reminder within 150 seconds'}`);
  return isThere;
}

const page = `<!doctype html><meta name=viewport content="width=device-width"><meta name=theme-color content="#fbfdff"><title>Test page</title><style>body{margin:0;font:18px/1.6 sans-serif}section{padding:28px 24px;min-height:60vh}section:nth-of-type(even){background:#1d7a5f;color:#fff}section:nth-of-type(3n){background:#b4532a;color:#fff}</style>${[1, 2, 3, 4, 5].map((part) => `<section><h2>Part ${part}</h2><p>Colours under the bar show whether the glass lets the page through.</p></section>`).join('')}`;
createServer((_, answer) => answer.writeHead(200, { 'content-type': 'text/html' }).end(page)).listen(8099);
const open = (address) => shell(`am start -a android.intent.action.VIEW -d ${address} -p ${APP}`);

note(adb('install', '-r', app).stdout.trim());
shell('settings put global window_animation_scale 1; settings put global transition_animation_scale 1; settings put global animator_duration_scale 1');
shell(`monkey -p ${APP} --pct-syskeys 0 -c android.intent.category.LAUNCHER 1`);
await sleep(9000);
for (let turn = 0; turn < 5 && await press(/^(next|start browsing|get started)$/i, 2500); turn++);
await sleep(3000);
if (process.env.LOOK?.includes('reminder')) {
  const isThere = await tryReminder();
  writeFileSync(join(folder, 'notes.txt'), notes.join('\n'));
  process.exit(isThere ? 0 : 1);
}
picture('01-home');
note(`Layers on the home page:\n${shell(`dumpsys activity ${APP}/org.chromium.chrome.browser.ChromeTabbedActivity`).split('\n').filter((line) => /hairline|control_container|toolbar_container|ToolbarPhone|CompositorView|SurfaceView/i.test(line)).slice(0, 14).join('\n')}`);
const HOME = { tabs: { x: 97, y: 2047 }, search: { x: 540, y: 2047 }, menu: { x: 984, y: 2047 } };
let place = HOME.search;
await film('a-search', 3, () => touch(place));
picture('02-search');
shell('input text clou');
await sleep(2500);
picture('03-typing');
shell('input keyevent 4');
await sleep(800);
shell('input keyevent 4');
await sleep(1500);
open(`http://${HOST}:8099/`);
await sleep(9000);
picture('04-page');
await sleep(4000);
picture('05-page-later');
note(`Repaint the page: ${await inPage("document.body.style.outline='1px solid red';'done'")}`);
await sleep(1500);
picture('06-after-repaint');
note(`New theme colour: ${await inPage("document.querySelector('meta[name=theme-color]').content='#fafcfe';'done'")}`);
await sleep(1500);
picture('07-after-colour');
shell('input swipe 540 1400 540 1100 300');
await sleep(600);
shell('input swipe 540 1100 540 1400 300');
await sleep(2500);
picture('08-after-scroll');
place = find(/tab_switcher_button/i);
await film('b-tabs', 3, () => touch(place));
picture('09-tabs');
place = find(/new_tab|new tab/i);
await film('c-new-tab', 3, () => touch(place));
picture('10-new-tab');
place = HOME.menu;
await film('d-menu', 3, () => touch(place));
picture('11-menu');
place = find(/^settings$/i);
await film('e-settings', 3, () => touch(place));
picture('12-settings');
await film('f-back', 3, () => { shell('input keyevent 4'); });
await film('g-open-page', 4, () => { open(`http://${HOST}:8099/two`); });
place = find(/tab_switcher_button/i);
await film('h-to-tabs', 3, () => touch(place));
place = find(/test page/i);
await film('i-pick-tab', 3, () => touch(place));
shell('input swipe 540 1400 540 700 250');
await sleep(1200);
await film('j-bar-comes-back', 3, () => shell('input swipe 540 900 540 1500 250'));
picture('13-bar-back');
writeFileSync(join(folder, 'notes.txt'), notes.join('\n'));
process.exit(0);
