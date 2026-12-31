import { spawn, spawnSync } from 'node:child_process';
import { cpSync, createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { writeSampleProfiles } from './sample-profiles.mjs';
import { inWords, isTight, tryCall } from './call-leak.mjs';
import { VANE_FLAG, tryVane } from './fake-vane.mjs';

const [program, shots = 'shots'] = process.argv.slice(2);
const starter = join(dirname(program), 'kite');
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const PORT = 9333;
const results = [];
mkdirSync(shots, { recursive: true });

const GERMAN = '<!doctype html><html lang="de"><title>Wetterbericht</title><body><h1 id="h">Das Wetter ist heute <em>schön</em>.</h1><p id="p">Wir gehen mit unseren Freunden an den Strand und essen ein Eis. <a id="a" href="/land">Hier ist der Weg zum Meer.</a></p><p>Morgen soll es regnen, deshalb bleiben wir zu Hause und lesen ein gutes Buch.</p><code id="c">nicht übersetzen</code></body></html>';
const server = createServer((request, reply) => {
  reply.setHeader('Content-Type', 'text/html; charset=utf-8');
  reply.end(request.url.startsWith('/german') ? GERMAN : request.url.startsWith('/land') ? '<title>Landed</title><h1>Landed</h1>' : `<title>Test page</title><h1>Test page</h1><div class="desktop-ad-banner" id="ad">Advert</div><div id="gpt-ad-banner">Advert</div><div class="article" id="text">Text</div><a id="go" href="http://other.localhost:8099/land?utm_source=x&fbclid=abc&id=5">Go</a><canvas id="c" width="220" height="60"></canvas><script>const x=document.getElementById('c').getContext('2d');x.font='18px Arial';x.fillStyle='#f60';x.fillRect(5,5,80,30);x.fillStyle='#069';x.fillText('Kite check 123',8,30);let h=0;for(const v of x.getImageData(0,0,220,60).data)h=(h*31+v)|0;window.fingerprint=h;</script>`);
}).listen(8099);

const settings = mkdtempSync(join(tmpdir(), 'kite-others-'));
writeSampleProfiles(settings);

const profile = mkdtempSync(join(tmpdir(), 'kite-try-'));
const languageFiles = process.env.KITE_LANGUAGE_FILES;
if (languageFiles && existsSync(languageFiles)) cpSync(languageFiles, join(profile, 'Kite Translator'), { recursive: true });
let log = '';
const NOISE = /Loading the font 'data:|dbus\/(bus|object_proxy)\.cc/;
const notes = [];
const kiteLines = [];

function start() {
  const started = spawn(existsSync(starter) ? starter : program, ['--no-sandbox', '--enable-logging=stderr', '--log-level=1', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--window-size=1280,860', '--window-position=0,0', VANE_FLAG], { stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, XDG_CONFIG_HOME: settings } });
  started.stderr.on('data', (data) => { for (const line of String(data).split('\n')) if (/Kite /.test(line)) kiteLines.push(line.slice(0, 300)); log = (log + String(data).split('\n').filter((line) => !NOISE.test(line)).join('\n')).slice(-20000); });
  started.on('exit', (code, signal) => { log += `\nKite stopped: code ${code}, signal ${signal}\n`; });
  return started;
}

let child = start();

const pages = async () => (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).filter((item) => item.type === 'page');

async function connect(target) {
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  let id = 0;
  const waiting = new Map();
  socket.onmessage = ({ data }) => { const message = JSON.parse(data); waiting.get(message.id)?.(message.result); waiting.delete(message.id); };
  const send = (method, params = {}) => new Promise((done) => { waiting.set(++id, done); socket.send(JSON.stringify({ id, method, params })); });
  const run = async (expression, userGesture = false) => { const reply = await send('Runtime.evaluate', { expression, userGesture, awaitPromise: true, returnByValue: true }); return reply?.exceptionDetails ? `error: ${reply.exceptionDetails.exception?.description?.slice(0, 120)}` : reply?.result?.value; };
  const go = async (url, wait = 2500) => { await send('Page.navigate', { url }); await sleep(wait); };
  return { send, run, go, close: () => socket.close() };
}

function screen(name) {
  return new Promise((done) => spawn('import', ['-window', 'root', join(shots, `${name}.png`)], { stdio: 'ignore' }).on('close', done).on('error', done));
}

function press(keys) {
  return new Promise((done) => spawn('xdotool', ['key', '--clearmodifiers', keys], { stdio: 'ignore' }).on('close', done).on('error', done));
}

const targets = async () => (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).map(({ type, url }) => `${type} ${url}`);

function click(x, y) {
  return new Promise((done) => spawn('xdotool', ['mousemove', String(x), String(y), 'sleep', '0.3', 'mousedown', '1', 'sleep', '0.1', 'mouseup', '1'], { stdio: 'ignore' }).on('close', done).on('error', done));
}

function point(x, y, ...then) {
  return new Promise((done) => spawn('xdotool', ['mousemove', String(x), String(y), 'sleep', '0.3', ...then], { stdio: 'ignore' }).on('close', done).on('error', done));
}

function drag(fromX, fromY, toX, toY) {
  const steps = [0.25, 0.5, 0.75, 1].flatMap((part) => ['mousemove', String(Math.round(fromX + (toX - fromX) * part)), String(Math.round(fromY + (toY - fromY) * part)), 'sleep', '0.1']);
  return new Promise((done) => spawn('xdotool', ['mousemove', String(fromX), String(fromY), 'sleep', '0.3', 'mousedown', '1', 'sleep', '0.1', ...steps, 'mouseup', '1'], { stdio: 'ignore' }).on('close', done).on('error', done));
}

const savedScreenshots = () => {
  const folder = join(homedir(), 'Downloads');
  return existsSync(folder) ? readdirSync(folder).filter((name) => /^Screenshot .*\.png$/.test(name)) : [];
};

async function programHas(words) {
  let tail = '';
  for await (const part of createReadStream(program, { encoding: 'latin1', highWaterMark: 1 << 24 })) {
    if ((tail + part).includes(words)) return true;
    tail = part.slice(-words.length);
  }
  return false;
}

const panels = async () => (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).filter(({ url }) => url.startsWith('chrome://kite/panel'));

function check(name, ok, detail = '') {
  results.push({ name, ok, detail: String(detail).slice(0, 160) });
}

async function step(name, action) {
  try { await action(); } catch (error) { check(name, false, error.message); }
}

const TRANSLATOR_PROBE = `(async()=>{
  const said=[];
  const get=(address)=>new Promise((done)=>{const request=new XMLHttpRequest();request.open('GET',address);request.responseType='arraybuffer';request.onload=()=>{said.push(address+' '+request.status+' '+(request.response?.byteLength??0));done(request.response)};request.onerror=()=>{said.push(address+' failed');done(null)};request.send()});
  const worker=new Worker('/translator/worker.js');
  const answer=new Promise((done)=>{
    worker.onerror=(event)=>done('stopped: '+event.message);
    worker.onmessage=async({data})=>{if(!('ask' in data))return done(JSON.stringify(data));const bytes=await get(data.address);worker.postMessage(bytes?{ask:data.ask,bytes}:{ask:data.ask,problem:'missing'})};
    setTimeout(()=>done('no answer'),25000);
  });
  worker.postMessage({id:1,steps:[{from:'de',to:'en',name:'MODEL'}],texts:['Das Wetter ist heute schön.']});
  return said.concat(await answer).join(' | ');
})()`;

const germanModel = () => JSON.parse(readFileSync(new URL('../engine/translator/models.json', import.meta.url), 'utf8')).find(({ from, to }) => from === 'de' && to === 'en');

function languageFileSize() {
  const model = germanModel();
  const file = join(profile, 'Kite Translator', model.name);
  return `${existsSync(file) ? statSync(file).size : 'missing'} bytes here, Kite expects ${model.size}`;
}

async function openBeside(url) {
  const opened = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${url}`, { method: 'PUT' })).json();
  await sleep(2500);
  const page = await connect(opened);
  return { ...page, discard: async () => { page.close(); await fetch(`http://127.0.0.1:${PORT}/json/close/${opened.id}`); await sleep(500); } };
}

async function askTranslator() {
  const model = germanModel();
  const all = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
  const found = all.find(({ url }) => url.startsWith('chrome://kite/translator'));
  if (!found) return 'its page is not open';
  const page = await connect(found);
  const answer = await page.run(TRANSLATOR_PROBE.replace('MODEL', model.name));
  page.close();
  return answer;
}

async function openPage(url, wait = 3500) {
  for (let i = 0; i < 60; i++) {
    const found = await pages().catch(() => []);
    if (found.length) {
      const page = await connect(found[0]);
      await page.go(url, wait);
      return page;
    }
    await sleep(500);
  }
  throw new Error('no window');
}

const READ_PAGE = `(()=>{const read=(root)=>[...root.childNodes].map(n=>n.nodeType===3?n.textContent:n.nodeType===1&&!['STYLE','SCRIPT'].includes(n.tagName)?(n.shadowRoot?read(n.shadowRoot)+' ':'')+read(n):'').join(' ');return read(document.body).replace(/\\s+/g,' ').trim()})()`;
const useLock = `window.ask=(name,...args)=>new Promise((done)=>{const id='kite-test-'+Math.random();const old=window.cr.webUIResponse;window.cr.webUIResponse=(key,ok,value)=>key===id?done(value):old(key,ok,value);chrome.send(name,[id,...args])})`;
const readPasswords = `(async()=>{const list=await chrome.passwordsPrivate.getSavedPasswordList();const entries=list.filter(e=>e.username?.startsWith('cloud'));const plain=[];for(const e of entries)plain.push(await chrome.passwordsPrivate.requestPlaintextPassword(e.id,'VIEW').catch(x=>'no: '+x.message));return JSON.stringify(entries.map((e,i)=>e.username+'='+plain[i]).sort())})()`;
const savePassword = (name, password) => `chrome.passwordsPrivate.addPassword({url:'https://${name}.example/',username:'${name}',password:'${password}',note:'a note',useAccountStore:false}).then(()=>'saved',e=>'error '+e.message)`;

async function tryPasswordLock() {
  const look = async () => { const page = await openPage('chrome://password-manager/passwords'); const found = await page.run(readPasswords); page.close(); return found; };
  const lock = async (...args) => { const page = await openPage('chrome://kite/passwords', 2500); await page.run(useLock); const done = await page.run(`ask('kiteRunPasswordLock',${args.map((arg) => JSON.stringify(arg)).join()})`); const now = await page.run(`ask('kiteGetPasswordLock').then(x=>x.state)`); page.close(); return `${done} ${now}`; };
  const keep = async (name, password) => { const page = await openPage('chrome://password-manager/passwords'); const saved = await page.run(savePassword(name, password)); page.close(); return saved; };
  const one = '["cloud1=first secret"]';
  const both = '["cloud1=first secret","cloud2=second secret"]';
  const expect = (name, found, wanted) => check(name, found === wanted, found);
  expect('A password can be saved', await keep('cloud1', 'first secret'), 'saved');
  expect('A saved password can be read', await look(), one);
  expect('Saved passwords can be locked', await lock('set', 'calm sky 12', ''), 'true open');
  expect('Passwords survive being locked', await look(), one);
  expect('Locking works', await lock('lock', '', ''), 'true locked');
  expect('Locked passwords cannot be read', await look(), '[]');
  expect('A password can be saved while locked', await keep('cloud2', 'second secret'), 'saved');
  child.kill();
  await sleep(5000);
  child = start();
  await sleep(6000);
  expect('Passwords are locked after a restart', await lock('unlock', 'wrong password', ''), 'false locked');
  expect('Nothing is deleted while locked', `${await look()} ${await lock('unlock', 'calm sky 12', '')}`, '[] true open');
  expect('Unlocking brings every password back', await look(), both);
  expect('The password for the lock can be changed', await lock('change', 'calm sky 12', 'new calm sky'), 'true open');
  expect('The old password stops working', `${await lock('lock', '', '')} ${await lock('unlock', 'calm sky 12', '')}`, 'true locked false locked');
  expect('The lock can be turned off', await lock('remove', 'new calm sky', ''), 'true off');
  expect('Passwords survive turning it off', await look(), both);
}

try {
  let open = [];
  for (let i = 0; i < 120 && !open.length; i++) { await sleep(500); try { open = await pages(); } catch { open = []; } }
  check('The window opens', open.length > 0, open.map(({ url }) => url).join(' '));
  const named = (pattern) => (spawnSync('xdotool', ['search', '--onlyvisible', '--class', pattern], { encoding: 'utf8' }).stdout ?? '').trim();
  let mine = '';
  for (let i = 0; i < 40 && !(mine = named('^kite')); i++) await sleep(250);
  check('The window goes by the name Kite', mine && !named('chromium'), `Kite ${mine || 'none'}, Chromium ${named('chromium') || 'none'}`);
  if (open.length) {
    await sleep(4000);
    await screen('1-first-start');
    await sleep(6000);
    await screen('1-first-start-later');
    open = await pages();
    check('The welcome opens on the first start', open.some(({ url }) => url.includes('kite/welcome')), open.map(({ url }) => url).join(' '));
    check('Nothing else opens next to the welcome', open.length === 1, open.map(({ url }) => url).join(' '));
    const tab = await connect(open[0]);
    await click(1246, 121);
    await sleep(1000);
    const readPage = READ_PAGE;
    await step('DuckDuckGo is the search engine', async () => {
      await tab.go('chrome://settings/searchEngines', 4000);
      const text = String(await tab.run(readPage));
      await screen('10-search-engines');
      check('DuckDuckGo is the search engine', /DuckDuckGo \(Default\)|DuckDuckGo[^.]{0,40}Default/.test(text) && !text.includes('No Search'), text.match(/.{0,60}(?:Default|No Search).{0,40}/)?.[0] ?? text.slice(0, 120));
    });
    for (const [name, url, words] of [['2-new-tab', 'chrome://newtab/', ''], ['3-settings', 'chrome://kite/settings', 'Appearance'], ['4-shield', 'chrome://kite/shield', 'Shield'], ['5-vpn', 'chrome://kite/vpn', 'Mullvad'], ['6-sync', 'chrome://kite/sync', 'Sync'], ['7-workspaces', 'chrome://kite/workspaces', 'Workspaces']]) {
      await step(`${url} works`, async () => {
        await tab.go(url, 3000);
        const text = await tab.run(readPage);
        await screen(name);
        check(`${url} works`, typeof text === 'string' && text.length > 20 && text.includes(words), text);
      });
    }
    await step('A normal page loads', async () => { await tab.go('http://news.localhost:8099/'); check('A normal page loads', (await tab.run('document.title')) === 'Test page', await tab.run('document.title')); });
    await step('Fingerprints differ between sites', async () => {
      const first = await tab.run('window.fingerprint');
      await tab.go('http://shop.localhost:8099/');
      const second = await tab.run('window.fingerprint');
      check('Fingerprints differ between sites', typeof first === 'number' && typeof second === 'number' && first !== second, `${first} ${second}`);
    });
    await step('Tracking codes are removed from links', async () => {
      await tab.go('http://news.localhost:8099/');
      await tab.run(`document.getElementById('go').click()`);
      await sleep(2500);
      const address = await tab.run('location.href');
      check('Tracking codes are removed from links', /\?id=5$/.test(address), address);
    });
    await step('Calls keep your IP address to themselves', async () => {
      const page = 'http://news.localhost:8099/';
      const setCalls = async (choice) => {
        await tab.go('chrome://kite/shield');
        await tab.run(`chrome.send('kiteSetSiteRule', ['calls-test', 'news.localhost', 'calls', '${choice}'])`);
        await sleep(800);
        await tab.go(page);
      };
      await tab.go(page);
      const strict = await tryCall(tab.run);
      check('Calls keep your IP address to themselves', isTight(strict), inWords(strict));
      await setCalls('allow');
      const allowed = await tryCall(tab.run);
      check('Calls can be allowed for one site', allowed.packets > 0, inWords(allowed));
      await setCalls('default');
      const again = await tryCall(tab.run);
      check('The site is protected again afterwards', isTight(again), inWords(again));
    });
    await step('A Vane account can be added', () => tryVane({ ...tab, check, savedIn: join(profile, 'Default', 'Preferences'), port: PORT }));
    await step('Ad servers are blocked', async () => {
      await tab.go('https://example.com/', 4000);
      const reply = await tab.run(`new Promise(d=>{const s=document.createElement('script');s.src='https://securepubads.g.doubleclick.net/tag/js/gpt.js';s.onload=()=>d('loaded');s.onerror=()=>d('blocked');document.head.append(s);setTimeout(()=>d('no answer'),8000)})`);
      const normal = await tab.run(`fetch('https://example.com/').then(r=>r.status).catch(e=>String(e))`);
      check('Ad servers are blocked', reply === 'blocked' && normal === 200, `${reply}, normal page ${normal}`);
    });
    await step('Empty ad boxes are hidden', async () => {
      await tab.go('http://news.localhost:8099/');
      const shown = await tab.run(`['ad','gpt-ad-banner','text'].map(id=>getComputedStyle(document.getElementById(id)).display).join(' ')`);
      check('Empty ad boxes are hidden', shown === 'none none block', shown);
    });
    await step('The scratchpad opens beside the page', async () => {
      await tab.go('http://news.localhost:8099/');
      await tab.run(`Promise.all([1,2,3].map(n=>new Promise(d=>{const s=document.createElement('script');s.src='https://securepubads.g.doubleclick.net/tag/js/gpt.js?'+n;s.onload=s.onerror=d;document.head.append(s)})))`);
      const ways = [
        ['shortcut', () => press('ctrl+shift+e')],
        ['button', () => click(163, 20)],
        ['shortcut from the address bar', async () => { await press('ctrl+l'); await sleep(500); await press('ctrl+shift+e'); }],
        ['menu', async () => { await press('alt+f'); await sleep(1200); await press('l'); await sleep(900); await press('s'); await sleep(300); await press('Return'); }],
      ];
      await tab.run(`window.keysSeen=[];for(const type of ['keydown','keyup'])addEventListener(type,e=>keysSeen.push([type,e.key,e.code,e.keyCode,e.isComposing].join(' ')),true)`);
      const opened = [];
      for (const [way, open] of ways) {
        await tab.run('keysSeen.length=0');
        await open();
        const moments = [];
        for (let i = 0; i < 12; i++) { moments.push((await panels()).length); await sleep(250); }
        notes.push(`Scratchpad by ${way}: open ${moments.join('')}, keys the page saw: ${await tab.run('keysSeen.join(", ")')}`);
        const [found] = await panels();
        await screen(`13-scratchpad-${way.replaceAll(' ', '-')}`);
        if (found) opened.push(way);
        else notes.push(`Scratchpad by ${way}: ${(await targets()).join(' , ')}`);
        if (found) await open();
        await press('Escape');
        await sleep(1500);
      }
      check('The scratchpad opens beside the page', opened.length === ways.length, `opened by ${opened.join(' ') || 'nothing'}`);
      check('The scratchpad closes again', (await panels()).length === 0);
    });
    await step('Cards open under their buttons', async () => {
      await tab.run(`(()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['a cloud'.repeat(4000)]));a.download='cloud-atlas.txt';document.body.append(a);a.click()})()`);
      await sleep(3000);
      await screen('14-after-download');
      await press('Return');
      await sleep(1500);
      await tab.run(`Promise.all([4,5].map(n=>new Promise(d=>{const s=document.createElement('script');s.src='https://securepubads.g.doubleclick.net/tag/js/gpt.js?'+n;s.onload=s.onerror=d;document.head.append(s)})))`);
      await sleep(1500);
      const seen = new Map();
      let listHeight = 0;
      const places = [[95, 20]];
      for (let x = 1264; x >= 940; x -= 15) places.push([x, 65]);
      for (const [x, y] of places) {
        await click(x, y);
        await sleep(900);
        const [card] = await panels();
        const name = card?.url.split('#')[1]?.split('&')[0];
        if (name && !seen.has(name)) {
          await sleep(900);
          await screen(`14-card-${name}`);
          const view = await connect(card);
          seen.set(name, String(await view.run(READ_PAGE)));
          if (name === 'downloads') listHeight = Number(await view.run("document.querySelector('kite-panel').shadowRoot.querySelector('kite-downloads-bubble').shadowRoot.querySelector('ul')?.offsetHeight ?? 0"));
          view.close();
        }
        await press('Escape');
        await sleep(300);
      }
      notes.push(`Cards: ${[...seen].map(([name, text]) => `${name}: ${text.slice(0, 120)}`).join(' | ')}`);
      for (const [name, title] of [['shield', 'Shield'], ['vpn', 'VPN'], ['downloads', 'Downloads'], ['workspaces', 'Workspaces']]) check(`The ${title} card opens under its button`, seen.has(name), seen.get(name) ?? [...seen.keys()].join(' '));
      if (seen.has('shield')) check('The Shield card knows the page', seen.get('shield').includes('news.localhost'), seen.get('shield'));
      if (seen.has('downloads')) check('The Downloads card lists the file', seen.get('downloads').includes('cloud-atlas'), seen.get('downloads'));
      if (seen.has('downloads')) check('The list in the Downloads card can be seen', listHeight > 40, `${listHeight} pixels high`);
    });
    await step('The Downloads page is Kite’s own', async () => {
      await press('ctrl+j');
      await sleep(3500);
      await screen('15-downloads-page');
      const found = (await pages()).find(({ url }) => url.includes('downloads'));
      if (!found) throw new Error((await targets()).join(' '));
      const page = await connect(found);
      const text = await page.run(`(function read(root){return [...root.children].map((e)=>(e.shadowRoot?read(e.shadowRoot):'')+(e.children.length?read(e):e.textContent)).join(' ')})(document.body)`);
      check('The Downloads page is Kite’s own', found.url.includes('kite/downloads') && String(text).includes('cloud-atlas'), `${found.url} ${String(text).replace(/\s+/g, ' ')}`);
      page.close();
      await press('ctrl+w');
      await sleep(800);
    });
    await step('Kite’s menu opens', async () => {
      await tab.go('http://news.localhost:8099/');
      await press('alt+f');
      await sleep(1500);
      await screen('16-menu');
      await press('Escape');
    });
    await step('Containers keep cookies apart', async () => {
      const address = 'http://news.localhost:8099/';
      await tab.go(address);
      await tab.run(`document.cookie='who=main;path=/'`);
      await click(163, 20);
      await sleep(3000);
      const [shown] = await panels();
      if (!shown) throw new Error('the panel did not open');
      const panel = await connect(shown);
      const before = new Set((await pages()).map(({ id }) => id));
      await panel.run(`chrome.send('kiteOpenContainer',['banking',''])`);
      await sleep(3000);
      const inside = (await pages()).find(({ id, url }) => !before.has(id) && url === address);
      check('A container tab opens', Boolean(inside), inside?.url);
      if (!inside) return;
      const container = await connect(inside);
      check('Containers keep cookies apart', (await container.run('document.cookie')) === '', await container.run('document.cookie'));
      await container.run(`document.cookie='who=bank;path=/'`);
      await screen('17-container');
      const known = new Set((await pages()).map(({ id }) => id));
      await container.run(`(()=>{const a=document.createElement('a');a.href='${address}?child';a.target='_blank';a.rel='noopener';document.body.append(a);a.click()})()`, true);
      await sleep(3000);
      const opened = (await pages()).find(({ id, url }) => !known.has(id) && url.includes('?child'));
      const child = opened && (await connect(opened));
      check('Links stay in their container', (await child?.run('document.cookie')) === 'who=bank', child ? await child.run('document.cookie') : 'the link did not open');
      check('The normal tab keeps its own cookies', (await tab.run('document.cookie')) === 'who=main', await tab.run('document.cookie'));
      child?.close();
      container.close();
      panel.close();
      await press('ctrl+shift+e');
      await sleep(1000);
    });
    await step('The screenshot tool starts', async () => {
      await press('ctrl+shift+s');
      await sleep(1500);
      await screen('16-screenshot-tool');
      await drag(300, 250, 900, 550);
      await sleep(1200);
      await screen('16b-screenshot-chosen');
      await click(662, 588);
      await sleep(1500);
      await screen('16c-screenshot-saved');
      await sleep(2500);
      const saved = savedScreenshots();
      check('The screenshot tool saves a picture', saved.length === 1, saved.join());
    });
    await step('The Chrome Web Store can install', async () => {
      await tab.go('https://chromewebstore.google.com/detail/ublock-origin-lite/ddkjiahejlhfcafbddmgiahcphecmpfh', 7000);
      await screen('8-web-store');
      check('The Chrome Web Store can install', (await tab.run('typeof chrome?.webstorePrivate')) === 'object', await tab.run('location.host+" "+document.title'));
    });
    await step('YouTube plays without ads', async () => {
      await tab.send('Page.bringToFront');
      await sleep(800);
      await tab.go('https://www.youtube.com/', 6000);
      await tab.run(`[...document.querySelectorAll('button')].find(b=>/reject all/i.test(b.innerText||b.ariaLabel||''))?.click()`);
      await sleep(4000);
      let ads = 0;
      let played = 0;
      const reasons = [];
      for (const id of ['dQw4w9WgXcQ', 'QxdXh-aPwOk', 'MW_OU5duS3w']) {
        await tab.go(`https://www.youtube.com/watch?v=${id}`, 3000);
        await tab.run(`document.querySelector('video')?.play?.().catch(()=>0)`);
        await sleep(5000);
        await tab.run(`document.querySelector('video')?.paused&&document.querySelector('.ytp-large-play-button, .ytp-play-button')?.click()`, true);
        await sleep(6000);
        if (await tab.run(`Boolean(document.querySelector('#movie_player')?.classList.contains('ad-showing')||window.ytInitialPlayerResponse?.adPlacements?.length)`)) ads += 1;
        if ((await tab.run(`document.querySelector('video')?.currentTime??0`)) > 1) played += 1;
        else reasons.push(await tab.run(`(()=>{const video=document.querySelector('video');const state=(document.querySelector('#movie_player')?.getPlayerResponse?.()??window.ytInitialPlayerResponse)?.playabilityStatus;return [document.visibilityState,state?.status,state?.reason,'ready '+video?.readyState,video?.paused?'paused':'running','at '+(video?.currentTime??0).toFixed(1),video?.error?.message,document.querySelector('.ytp-error')?.innerText].filter(Boolean).join(', ')})()`));
      }
      await screen('9-youtube');
      const refused = played === 0 && (/not a bot|LOGIN_REQUIRED/.test(reasons.join()) || (await tab.run(`document.body.innerText.includes('not a bot')||location.host==='www.google.com'`)));
      check(refused ? 'YouTube could not be checked here' : 'YouTube plays without ads', refused || (ads === 0 && played > 0), `${played} of 3 played, ${ads} with ads, ${reasons.join(' / ') || (await tab.run('document.title'))}`);
    });
    await step('Bookmarks and history come over from other browsers', async () => {
      await tab.go('chrome://settings/importData', 5000);
      await tab.run(`window.findDeep=(name,root=document)=>{for(const item of root.querySelectorAll('*')){if(item.localName===name)return item;const inside=item.shadowRoot&&findDeep(name,item.shadowRoot);if(inside)return inside}return null}`);
      const offered = await tab.run(`[...findDeep('settings-import-data-dialog').shadowRoot.querySelectorAll('option')].map(o=>o.innerText.trim())`);
      check('Chrome, Edge and Brave are found', ['Google Chrome - Home', 'Google Chrome - Work', 'Microsoft Edge', 'Brave'].every((name) => offered?.includes(name)), JSON.stringify(offered));
      await screen('11-import');
      for (const name of ['Google Chrome - Home', 'Brave']) {
        await tab.go('chrome://settings/importData', 4000);
        await tab.run(`window.findDeep=(name,root=document)=>{for(const item of root.querySelectorAll('*')){if(item.localName===name)return item;const inside=item.shadowRoot&&findDeep(name,item.shadowRoot);if(inside)return inside}return null}`);
        await tab.run(`(()=>{const root=findDeep('settings-import-data-dialog').shadowRoot;const select=root.querySelector('select');select.selectedIndex=[...select.options].findIndex(o=>o.innerText.trim()===${JSON.stringify(name)});select.dispatchEvent(new Event('change'))})()`);
        await sleep(800);
        await tab.run(`findDeep('settings-import-data-dialog').shadowRoot.querySelector('#import').click()`);
        await sleep(5000);
      }
      await screen('12-import-done');
      await tab.go('chrome://bookmarks/', 3000);
      const titles = await tab.run(`new Promise(d=>chrome.bookmarks.getTree(tree=>{const out=[];const walk=(n,p)=>{const at=p+'/'+n.title;if(n.url)out.push(at+'='+n.url);else if(!n.children?.length)out.push(at+'/');(n.children||[]).forEach(c=>walk(c,at))};tree.forEach(n=>walk(n,''));d(out.join(' | '))}))`);
      check('Bookmarks are imported', ['chrome.example/start', 'chrome.example/deep', 'chrome.example/other', 'brave.example/start', 'Wölkchen'].every((part) => titles?.includes(part)), titles);
      check('Pages only the old browser has are left out', typeof titles === 'string' && !titles.includes('chrome://settings'), titles);
      await tab.go('chrome://history/', 4000);
      const visited = String(await tab.run(readPage));
      check('History is imported', visited.includes('Chrome visited page') && visited.includes('Brave visited page') && !visited.includes('hidden frame'), visited.slice(0, 160));
    });
    await step('Pages are translated on the device', async () => {
      await tab.go('chrome://kite/settings', 3000);
      await tab.run(useLock);
      await tab.run(`ask('kiteSetPref','translate.enabled',true)`);
      await tab.run(`ask('kiteSetPref','kite.translate_automatically',true)`);
      const chosen = await tab.run(`ask('kiteGetPrefs').then((prefs)=>JSON.stringify({offer:prefs?.native?.['translate.enabled']?.value,automatic:prefs?.native?.['kite.translate_automatically']?.value}))`).catch((error) => error.message);
      const watcher = await openBeside('chrome://translate-internals/');
      await tab.send('Page.bringToFront');
      await sleep(800);
      await tab.go('http://news.localhost:8099/german', 4000);
      const shown = await tab.run('document.visibilityState');
      const read = () => tab.run(`JSON.stringify([document.getElementById('h').innerText,document.getElementById('p').innerText,document.getElementById('c').innerText,document.querySelector('#h em')?.innerText,document.documentElement.lang])`);
      for (let i = 0; i < 40 && !/weather/i.test(await read()); i++) await sleep(500);
      const english = await read();
      await screen('18-translated');
      const translated = /weather/i.test(english) && /beach/i.test(english) && english.includes('nicht übersetzen');
      check('Pages are translated on the device', translated, `${shown} ${english}`);
      if (!translated) {
        notes.push(`Pages open while translating: ${(await targets()).join(' , ')}`);
        notes.push(`Translator alone: ${await askTranslator()}`);
        notes.push(`Translation settings: ${chosen}`);
        notes.push(`Language file: ${languageFileSize()}`);
        notes.push(`Translate internals: ${String(await watcher.run(readPage)).split('Detection Logs Dump').pop().slice(0, 4000)}`);
      }
      await watcher.discard();
      await tab.send('Page.bringToFront');
      await tab.go('chrome://kite/settings', 2000);
      await tab.run(useLock);
      await tab.run(`ask('kiteSetPref','kite.translate_automatically',false)`);
    });
    await step('Small boxes keep Kite’s look', async () => {
      const address = 'http://news.localhost:8099/';
      const boxes = {
        'right-click': () => point(600, 500, 'click', '3'),
        'right-click-address': () => point(500, 65, 'click', '3'),
        'right-click-tab': () => point(270, 20, 'click', '3'),
        'tab-card': () => point(270, 20, 'sleep', '1'),
        tooltip: () => point(26, 20, 'sleep', '1.2'),
        site: () => click(141, 65),
        bookmark: () => press('ctrl+d'),
        find: () => press('ctrl+f'),
        suggestions: async () => { await press('ctrl+l'); await press('w'); await press('e'); },
        question: () => tab.run(`setTimeout(()=>confirm('Delete this note?'),100)`),
        permission: () => tab.run(`navigator.geolocation.getCurrentPosition(()=>{},()=>{});1`, true),
        print: () => press('ctrl+p'),
      };
      for (const [name, open] of Object.entries(boxes)) {
        await tab.go(address, 1200);
        await point(640, 780);
        await open();
        await sleep(name === 'print' ? 4000 : 1300);
        await screen(`20-${name}`);
        await press('Escape');
        await sleep(300);
        await press('Escape');
        await sleep(300);
      }
      await tab.go('http://no-such-place.invalid/', 2500);
      await screen('20-missing-site');
      await tab.go(address, 1200);
      check('Kite still runs after opening its small boxes', (await tab.run('document.title')) === 'Test page', await tab.run('document.title'));
    });
    tab.close();
    await step('Password saving and its lock', tryPasswordLock);
    await step('Kite remembers its pages', async () => {
      const page = 'http://news.localhost:8099/german';
      const again = async (signal, wait) => {
        child.kill(signal);
        await sleep(4000);
        child = start();
        await sleep(wait);
        return (await targets()).filter((target) => target.startsWith('page ')).join(' , ');
      };
      (await openPage(page, 5000)).close();
      const closed = await again('SIGTERM', 7000);
      check('Closed pages come back at the next start', closed.includes(page), closed);
      const crashed = await again('SIGKILL', 9000);
      await screen('19-tabs-back');
      check('Pages come back after an unexpected close', crashed.includes(page), crashed);
    });
  }
} catch (error) {
  check('The test finished', false, error.message);
}
child.kill();
server.close();
writeFileSync(join(shots, 'results.json'), JSON.stringify(results, null, 1));
for (const { name, ok, detail } of results) console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`);
writeFileSync(join(shots, 'log.txt'), log);
writeFileSync(join(shots, 'notes.txt'), [...notes, `Kite's own log lines:\n${kiteLines.join('\n')}`].join('\n\n'));
if (!results[0]?.ok) console.log(`::error title=Kite's own output::${log.slice(-3500).replace(/%/g, '%25').replace(/\r?\n/g, '%0A')}`);
console.log(`::notice title=Trying the finished Kite::${results.map(({ name, ok, detail }) => `${ok ? 'OK' : 'NOT OK'} ${name}${ok ? '' : ` (${detail})`}`).join('%0A').replaceAll('\n', ' ')}`);
process.exit(0);
