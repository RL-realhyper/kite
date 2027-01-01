import { execFileSync, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { setTimeout as sleep } from 'node:timers/promises';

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

const RECORDED = ['viz', 'cc', 'Java', 'android', 'ui', 'benchmark', 'disabled-by-default-viz.quads', 'disabled-by-default-viz.surface_id_flow'];
const SIZES = "JSON.stringify([innerHeight,visualViewport.height,document.documentElement.clientHeight,screen.height,devicePixelRatio])";
const REPAINT = "document.querySelector('h2').style.color='#c00';'done'";

async function connect(address) {
  const socket = new WebSocket(address);
  await new Promise((done) => { socket.onopen = done; });
  let count = 0;
  const waiting = new Map();
  const heard = new Map();
  socket.onmessage = ({ data }) => {
    const answer = JSON.parse(data);
    waiting.get(answer.id)?.(answer.result ?? answer.error);
    heard.get(answer.method)?.(answer.params);
  };
  return {
    ask: (method, params = {}) => new Promise((done) => { waiting.set(++count, done); socket.send(JSON.stringify({ id: count, method, params })); }),
    hear: (method) => new Promise((done) => heard.set(method, done)),
    close: () => socket.close(),
  };
}

async function record(name, seconds, action) {
  adb('forward', `tcp:${DOOR}`, 'localabstract:chrome_devtools_remote');
  const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${DOOR}/json/version`)).json();
  const kite = await connect(webSocketDebuggerUrl);
  const started = await kite.ask('Tracing.start', { transferMode: 'ReturnAsStream', traceConfig: { includedCategories: RECORDED, recordMode: 'recordContinuously' } });
  await action();
  await sleep(seconds * 1000);
  const finished = kite.hear('Tracing.tracingComplete');
  await kite.ask('Tracing.end');
  const { stream } = await finished;
  let text = '';
  for (let part = {}; !part.eof; text += part.data ?? '') part = await kite.ask('IO.read', { handle: stream, size: 1 << 22 });
  kite.close();
  const events = JSON.parse(text).traceEvents;
  note(`${name}: started ${JSON.stringify(started)}, ${events.length} events`);
  writeFileSync(join(folder, `${name}.json.gz`), gzipSync(JSON.stringify(events)));
}

async function watchSizes(path, seconds) {
  const begin = Date.now();
  const seen = [];
  while (Date.now() - begin < seconds * 1000) {
    const sizes = await inPage(SIZES, path).catch((problem) => String(problem));
    if (seen.at(-1)?.sizes !== sizes) seen.push({ at: Date.now() - begin, sizes });
    await sleep(120);
  }
  note(`${path}: ${seen.map(({ at, sizes }) => `${at} ms ${sizes}`).join(' | ')}`);
}

const PAGES = {
  '/early': "setTimeout(() => { document.querySelector('h2').style.color = '#c00'; }, 3600)",
  '/late': "setTimeout(() => { document.querySelector('h2').style.color = '#c00'; }, 6000)",
  '/twice': "for (const time of [3300, 3600, 4000, 4600, 5200]) setTimeout(() => { document.querySelector('h2').style.color = `rgb(${time % 256} 0 0)`; }, time)",
  '/moving': "document.querySelector('h2').animate([{ transform: 'translateX(0)' }, { transform: 'translateX(40px)' }], { duration: 900, iterations: Infinity, direction: 'alternate' })",
};

async function findGlass() {
  for (const path of Object.keys(PAGES)) {
    open(`http://${HOST}:8099${path}`);
    for (const second of [4, 5, 7, 10]) {
      await sleep(second === 4 ? 4300 : second === 5 ? 500 : 1800);
      picture(`${path.slice(1)}-${second}`);
    }
  }
}

const page = `<!doctype html><meta name=viewport content="width=device-width"><meta name=theme-color content="#fbfdff"><title>Test page</title><style>body{margin:0;font:18px/1.6 sans-serif}section{padding:28px 24px;min-height:60vh}section:nth-of-type(even){background:#1d7a5f;color:#fff}section:nth-of-type(3n){background:#b4532a;color:#fff}</style>${[1, 2, 3, 4, 5].map((part) => `<section><h2>Part ${part}</h2><p>Colours under the bar show whether the glass lets the page through.</p></section>`).join('')}`;
createServer(({ url }, answer) => answer.writeHead(200, { 'content-type': 'text/html' }).end(PAGES[url] ? `${page}<script>${PAGES[url]}</script>` : page)).listen(8099);
const open = (address) => shell(`am start -a android.intent.action.VIEW -d ${address} -p ${APP}`);

note(adb('install', '-r', app).stdout.trim());
shell('settings put global window_animation_scale 1; settings put global transition_animation_scale 1; settings put global animator_duration_scale 1');
shell(`monkey -p ${APP} --pct-syskeys 0 -c android.intent.category.LAUNCHER 1`);
await sleep(9000);
for (let turn = 0; turn < 5 && await press(/^(next|start browsing|get started)$/i, 2500); turn++);
await sleep(3000);
if (process.env.LOOK?.includes('record')) {
  await findGlass();
  writeFileSync(join(folder, 'notes.txt'), notes.join('\n'));
  process.exit(0);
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
