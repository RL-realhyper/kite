import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const [program, films = 'films'] = process.argv.slice(2);
const PORT = 9334;
const RATE = 30;
const notes = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const say = (text) => { notes.push(text); console.log(text); };
mkdirSync(films, { recursive: true });

const page = (name, color) => `<!doctype html><title>${name}</title><body style="margin:0;background:${color};font:700 64px sans-serif;color:#fff"><div style="border:14px solid #fff;box-sizing:border-box;height:100vh;padding:40px">${name}<p style="font-size:26px;font-weight:400">${'The whole page should shrink, blur and fade. '.repeat(14)}</p></div>`;
const server = createServer((request, reply) => {
  reply.setHeader('Content-Type', 'text/html; charset=utf-8');
  reply.end(request.url.startsWith('/two') ? page('Two', '#1d7a5f') : page('One', '#b4532a'));
}).listen(8099);

const starter = join(dirname(program), 'kite');
const profile = mkdtempSync(join(tmpdir(), 'kite-film-'));
const child = spawn(existsSync(starter) ? starter : program, ['--no-sandbox', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--window-size=1280,860', '--window-position=0,0'], { stdio: 'ignore' });

const run = (command, args) => new Promise((done) => spawn(command, args, { stdio: 'ignore' }).on('close', done).on('error', done));
const press = (keys) => run('xdotool', ['key', '--clearmodifiers', keys]);
const click = (x, y, button = '1') => run('xdotool', ['mousemove', String(x), String(y), 'sleep', '0.15', 'click', button]);
const move = (x, y) => run('xdotool', ['mousemove', String(x), String(y)]);
const list = async () => (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json());

async function evaluate(target, expression) {
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  const answer = await new Promise((done) => {
    socket.onmessage = ({ data }) => done(JSON.parse(data).result?.result?.value);
    socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true, userGesture: true } }));
    setTimeout(() => done('no answer'), 8000);
  });
  socket.close();
  return answer;
}

async function film(name, seconds, action) {
  const file = join(films, `${name}.mp4`);
  const camera = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'x11grab', '-framerate', String(RATE), '-video_size', '1280x860', '-i', process.env.DISPLAY, '-t', String(seconds), '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '12', file], { stdio: 'ignore' });
  const finished = new Promise((done) => camera.on('close', done));
  await sleep(500);
  await action();
  await finished;
  const frames = join(films, `${name}.jpg`);
  spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', file, '-vf', `mpdecimate=hi=300:lo=120:frac=0.02,scale=420:-1,drawtext=text='%{pts\\:ms}':x=6:y=6:fontsize=16:fontcolor=yellow:box=1:boxcolor=black,tile=5x5`, '-frames:v', '1', '-fps_mode', 'vfr', frames]);
  say(`${name}: ${existsSync(frames) ? 'filmed' : 'no pictures'}`);
}

async function step(name, action) {
  try { await action(); } catch (error) { say(`${name} failed: ${error.message}`); }
}

for (let turn = 0; turn < 40; turn++) {
  await sleep(1000);
  if (await list().then((items) => items.length > 0, () => false)) break;
}
await sleep(6000);
const open = async (url) => { await press('ctrl+t'); await sleep(900); await press('ctrl+l'); await run('xdotool', ['type', '--delay', '6', url]); await press('Return'); await sleep(2200); };
await step('Pages', async () => {
  await open('http://localhost:8099/one');
  await open('http://localhost:8099/two');
});
say((await list()).filter(({ type }) => type === 'page').map(({ url }) => url).join(' '));
await step('Tabs', () => film('1-switch-tabs', 3, async () => { await press('ctrl+shift+Tab'); await sleep(1100); await press('ctrl+Tab'); }));
await step('New tab', () => film('2-new-tab', 3, () => press('ctrl+t')));
await step('Close tab', () => film('3-close-tab', 2.5, () => press('ctrl+w')));
await step('Menu', () => film('4-menu', 3, async () => { await press('alt+f'); await sleep(1200); await press('Escape'); }));
await step('Right click', () => film('5-right-click', 3, async () => { await click(500, 500, '3'); await sleep(1100); await press('Escape'); }));
await step('Address menu', () => film('6-address-menu', 3, async () => { await click(560, 62, '3'); await sleep(1100); await press('Escape'); }));
await step('Scratchpad', () => film('7-scratchpad', 4, async () => { await press('ctrl+shift+e'); await sleep(1500); await press('ctrl+shift+e'); }));
await step('Inspect', async () => {
  await film('8-inspect', 6, () => press('ctrl+shift+i'));
  await sleep(3000);
  const inspect = (await list()).filter(({ url }) => url.startsWith('devtools://'));
  say(`Inspect: ${inspect.length} open, ${inspect.length ? await evaluate(inspect[0], 'document.body.innerText.length + " letters, " + document.querySelectorAll("*").length + " parts"') : ''}`);
  await run('import', ['-window', 'root', join(films, '8-inspect-open.png')]);
  await press('ctrl+shift+i');
  await sleep(800);
});
const USE_NATIVE = `window.ask=(name,...args)=>new Promise((done)=>{const id='kite-film-'+Math.random();const old=window.cr.webUIResponse;window.cr.webUIResponse=(key,ok,value)=>key===id?done(value):old(key,ok,value);chrome.send(name,[id,...args])});1`;
const EMPTY_LIST = `(() => {
  const list = document.querySelector('extensions-manager')?.shadowRoot?.querySelector('extensions-item-list');
  const message = list?.shadowRoot?.querySelector('#no-items');
  return JSON.stringify({ list: Boolean(list), hidden: message?.hidden, text: message?.textContent.trim().slice(0, 90), color: message && getComputedStyle(message).color, top: message?.getBoundingClientRect().top, height: message?.getBoundingClientRect().height, apps: list?.apps?.length, extensions: list?.extensions?.map(({ name }) => name) });
})()`;
const picture = (name) => run('import', ['-window', 'root', join(films, `${name}.png`)]);
await step('Black theme', async () => {
  await open('chrome://kite/settings');
  const settings = (await list()).find(({ url }) => url.startsWith('chrome://kite/settings'));
  await evaluate(settings, USE_NATIVE);
  say(`Black theme: ${await evaluate(settings, `Promise.all([ask('kiteSetPref','browser.theme.color_scheme2',2),ask('kiteSetKitePrefs',{'appearance.theme':'oled'})]).then(()=>'set')`)}`);
  await sleep(1200);
  for (const name of ['extensions', 'history', 'bookmarks', 'settings', 'password-manager/passwords']) {
    await open(`chrome://${name}`);
    const place = (await list()).find(({ type, url }) => type === 'page' && url.startsWith(`chrome://${name}`));
    say(`${name}: ${place ? await evaluate(place, 'getComputedStyle(document.body).backgroundColor + " " + getComputedStyle(document.documentElement).backgroundColor + " " + getComputedStyle(document.documentElement).getPropertyValue("--color-sys-base")') : 'not open'}`);
    if (name === 'extensions' && place) say(`Empty list: ${await evaluate(place, EMPTY_LIST)}`);
    await picture(`12-${name.replaceAll('/', '-')}`);
    await press('ctrl+w');
    await sleep(700);
  }
  await press('ctrl+w');
  await sleep(700);
  await film('13-menu-black', 3, async () => { await press('alt+f'); await sleep(1200); await press('Escape'); });
});
const SPOTS = { on: [1111, 371], autohide: [1042, 334] };
for (const mode of ['on', 'autohide']) {
  await step(`Sidebar ${mode}`, async () => {
    await press('alt+f');
    await sleep(1200);
    await picture(`9-menu-before-${mode}`);
    const place = spawnSync('xdotool', ['getdisplaygeometry'], { encoding: 'utf8' }).stdout.trim();
    say(`Screen ${place}`);
    await click(...SPOTS[mode]);
    await sleep(1500);
    await picture(`9-menu-after-${mode}`);
    await press('Escape');
    await sleep(700);
    await move(700, 500);
    await sleep(2200);
    await picture(`9-sidebar-${mode}-away`);
    if (mode === 'on') {
      await film('10-sidebar-new-tab', 2.5, () => press('ctrl+t'));
      await film('11-sidebar-close-tab', 2.5, () => press('ctrl+w'));
    }
    await film(`9-sidebar-${mode}`, 4, async () => { await move(2, 400); await sleep(1600); await move(700, 500); });
    if (mode === 'autohide') await film('12-sidebar-pick-tab', 5, async () => { await move(2, 400); await sleep(1500); await click(120, 116); await sleep(1200); await move(700, 500); });
  });
}
writeFileSync(join(films, 'notes.txt'), notes.join('\n'));
child.kill();
server.close();
console.log(readdirSync(films).join(' '));
process.exit(0);
