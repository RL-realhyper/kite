import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createWriteStream, readFileSync } from 'node:fs';

const [app, packageName, label] = process.argv.slice(2);
const notes = [];
const say = (text) => { notes.push(text); console.log(text); };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const adb = (...args) => spawnSync('adb', args, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 240000 });
const shell = (command) => adb('shell', command).stdout ?? '';
const phoneIsOn = () => adb('get-state').stdout?.trim() === 'device';

function items() {
  const xml = shell('rm -f /sdcard/view.xml; uiautomator dump /sdcard/view.xml >/dev/null 2>&1; cat /sdcard/view.xml 2>/dev/null');
  return [...xml.matchAll(/<node [^>]*>/g)].map(([node]) => {
    const value = (key) => node.match(new RegExp(` ${key}="([^"]*)"`))?.[1] ?? '';
    const [left, top, right, bottom] = (value('bounds').match(/\d+/g) ?? [0, 0, 0, 0]).map(Number);
    return { text: value('text'), label: value('content-desc'), id: value('resource-id').split('/').pop(), x: (left + right) / 2, y: (top + bottom) / 2 };
  });
}

async function press(pattern, wait, optional = false) {
  const list = items();
  const found = list.find(({ text, label: name, id }) => pattern.test(text) || pattern.test(name) || pattern.test(id));
  if (!found && !optional) say(`Not found: ${pattern}. On screen: ${list.map(({ text, label: name }) => text || name).filter(Boolean).join(' · ').slice(0, 300)}`);
  if (found) {
    shell(`input tap ${Math.round(found.x)} ${Math.round(found.y)}`);
    await sleep(wait);
  }
  return Boolean(found);
}

async function stayOn(name, seconds) {
  for (let second = 1; second <= seconds; second++) {
    await sleep(1000);
    if (!phoneIsOn()) {
      say(`${name}: the phone went off after about ${second} s`);
      return false;
    }
  }
  say(`${name}: the phone stayed on`);
  return true;
}

const server = createServer((_, answer) => answer.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>Test page</title><h1>Test page</h1>')).listen(8099);
adb('root');
await sleep(4000);
adb('wait-for-device');
const live = createWriteStream('live.txt');
spawn('adb', ['logcat', '-v', 'time', '*:I'], { stdio: ['ignore', 'pipe', 'ignore'] }).stdout.pipe(live);
const installed = adb('install', '-r', app);
say(`${label}: install ${/Success/.test(installed.stdout) ? 'ok' : `${installed.stdout} ${installed.stderr}`.trim().slice(0, 300)}`);
shell('echo "chrome --disable-fre --no-default-browser-check --js-flags=--jitless" > /data/local/tmp/chrome-command-line');
shell(`am set-debug-app --persistent ${packageName}`);
shell('settings put global animator_duration_scale 0');
shell(`monkey -p ${packageName} -c android.intent.category.LAUNCHER 1`);
await sleep(20000);
for (let turn = 0; turn < 5 && await press(/^(next|start browsing|accept.*|no thanks|not now|use without an account|got it|skip)$/i, 2500, true); turn++);
shell(`am start -a android.intent.action.VIEW -d http://10.0.2.2:8099/ -p ${packageName}`);
await sleep(25000);
const page = items().map(({ text, label: name }) => text || name).filter(Boolean).join(' · ');
say(`Page: ${/Aw, Snap|open this page/.test(page) ? 'crashed' : /Test page/.test(page) ? 'opened' : `unclear, ${page.slice(0, 200)}`}`);
await press(/menu_button$|customi[sz]e and control/i, 3000);
if (await press(/^((new )?(incognito|private) tab)$/i, 500)) {
  if (await stayOn('Private tab', 25)) {
    say(`Private tab shows: ${items().map(({ text, label: name }) => text || name).filter(Boolean).join(' · ').slice(0, 250)}`);
    if (await stayOn('After reading the screen', 5)) {
      const taken = spawnSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 27, timeout: 60000 });
      say(`Picture: ${taken.stdout?.length ?? 0} bytes`);
      await stayOn('After the picture', 10);
    }
  }
}
await sleep(1000);
const lines = readFileSync('live.txt', 'utf8').split('\n');
const crashed = lines.filter((line) => /F\/DEBUG.*(>>>|signal |#0[0-3] pc)|E\/AndroidRuntime/.test(line)).map((line) => line.replace(/^.*?\): /, ''));
say(`Crash lines: ${crashed.length}`);
say(crashed.slice(0, 7).join('\n').slice(0, 900));
say(`Last lines:\n${lines.slice(-9).map((line) => line.slice(6, 170)).join('\n')}`);
const text = notes.join('\n').replace(/%/g, '%25').replace(/\r/g, '').replace(/\n/g, '%0A');
console.log(`::notice title=${label}::${text}`);
server.close();
process.exit(0);
