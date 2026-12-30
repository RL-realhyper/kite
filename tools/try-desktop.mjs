import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inWords, isTight, tryCall } from './call-leak.mjs';
import { VANE_FLAG, tryVane } from './fake-vane.mjs';
import { CATEGORIES, OWN_PAGES, lookInside } from './read-page.mjs';

const [program, shots = 'shots', name = 'desktop'] = process.argv.slice(2);
const PORT = 9335;
const results = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const check = (title, ok, detail = '') => {
  results.push({ title, ok: Boolean(ok), detail: String(detail ?? '').replace(/\s+/g, ' ').slice(0, 260) });
  console.log(ok ? 'OK' : 'NOT OK', title, results.at(-1).detail);
};
mkdirSync(shots, { recursive: true });

const PAGE = `<!doctype html><title>Test page</title><h1>Test page</h1><p id="text">Kite on ${name}</p><div class="desktop-ad-banner" id="ad">Advert</div><a id="go" href="http://landed.localhost:8098/landed?id=5&utm_source=test&fbclid=abc">Go</a>
<script>const c=document.createElement('canvas');c.width=60;c.height=20;const d=c.getContext('2d');d.fillStyle='#357';d.fillRect(0,0,60,20);d.fillStyle='#fc3';d.font='14px serif';d.fillText('Kite',4,15);let h=0;for(const v of d.getImageData(0,0,60,20).data)h=(h*31+v)|0;window.fingerprint=h</script>`;
const server = createServer((_, reply) => {
  reply.setHeader('Content-Type', 'text/html; charset=utf-8');
  reply.end(PAGE);
}).listen(8098);

const profile = mkdtempSync(join(tmpdir(), 'kite-desktop-'));
let log = '';
let stopped = '';
const child = spawn(program, ['--enable-logging=stderr', '--log-level=1', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--window-size=1280,860', '--window-position=0,0', VANE_FLAG, ...(process.platform === 'darwin' ? ['--use-mock-keychain'] : [])], { stdio: ['ignore', 'ignore', 'pipe'] });
child.stderr.on('data', (data) => { log = (log + data).slice(-20000); });
child.on('exit', (code, signal) => { stopped = `code ${code}, signal ${signal}`; });

const pages = async () => (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).filter(({ type }) => type === 'page');

async function connect(target) {
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  let id = 0;
  const waiting = new Map();
  const problems = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') problems.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') problems.push(message.params.args.map(({ value, description }) => value ?? description).join(' '));
    waiting.get(message.id)?.(message.result);
    waiting.delete(message.id);
  };
  const send = (method, params = {}) => new Promise((done) => {
    const mine = ++id;
    waiting.set(mine, done);
    socket.send(JSON.stringify({ id: mine, method, params }));
    setTimeout(() => { waiting.delete(mine); done(null); }, 20000);
  });
  const run = async (expression) => {
    const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    return reply?.exceptionDetails ? `error: ${reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text}` : reply?.result?.value;
  };
  const go = async (url, wait = 2500) => { await send('Page.navigate', { url }); await sleep(wait); };
  const picture = async (title) => {
    const reply = await send('Page.captureScreenshot', { format: 'png' });
    if (reply?.data) writeFileSync(join(shots, `${name}-${title}.png`), Buffer.from(reply.data, 'base64'));
  };
  await send('Runtime.enable');
  const resize = async (width) => {
    if (width) await send('Emulation.setDeviceMetricsOverride', { width, height: 860, deviceScaleFactor: 0, mobile: false });
    else await send('Emulation.clearDeviceMetricsOverride');
    await sleep(700);
  };
  return { run, go, picture, resize, problems };
}

const TEXT = `(()=>{const read=(root)=>[...root.querySelectorAll('*')].reduce((all,each)=>all+(each.shadowRoot?read(each.shadowRoot):''),root.innerText??root.textContent??'');return read(document.body??document.documentElement)})()`;

async function step(title, work) {
  if (stopped) return check(title, false, `Kite stopped: ${stopped}`);
  try { await work(); } catch (error) { check(title, false, error.message); }
}

let open = [];
for (let turn = 0; turn < 120 && !open.length && !stopped; turn++) {
  await sleep(500);
  try { open = await pages(); } catch { open = []; }
}
check('The window opens', open.length > 0, stopped || open.map(({ url }) => url).join(' '));
if (open.length) {
  await sleep(6000);
  open = await pages();
  check('The welcome opens on the first start', open.some(({ url }) => url.includes('kite/welcome')), open.map(({ url }) => url).join(' '));
  const tab = await connect(open[0]);
  await tab.picture('1-welcome');
  for (const [title, url, words] of [
    ['2-new-tab', 'chrome://newtab/', /./],
    ['3-settings', 'chrome://kite/settings', /Appearance/],
    ['4-shield', 'chrome://kite/shield', /Shield/],
    ['5-vpn', 'chrome://kite/vpn', /Mullvad/],
    ['6-sync', 'chrome://kite/sync', /sync|code/i],
    ['7-workspaces', 'chrome://kite/workspaces', /Workspace/i],
    ['8-extensions', 'chrome://extensions/', /Extensions/i],
    ['9-history', 'chrome://history/', /History/i],
    ['10-version', 'chrome://version/', /Kite/],
  ]) {
    await step(`${url} works`, async () => {
      await tab.go(url, 3500);
      const text = String(await tab.run(TEXT));
      await tab.picture(title);
      check(`${url} works`, text.length > 20 && words.test(text) && !/can’t be reached|temporarily down/.test(text), text);
    });
  }
  await step('A normal page loads', async () => {
    await tab.go('http://news.localhost:8098/');
    await tab.picture('11-page');
    const title = await tab.run('document.title');
    check('A normal page loads', title === 'Test page', title);
  });
  await step('Empty ad boxes are hidden', async () => {
    const shown = await tab.run(`['ad','text'].map(id=>getComputedStyle(document.getElementById(id)).display).join(' ')`);
    check('Empty ad boxes are hidden', shown === 'none block', shown);
  });
  await step('Fingerprints differ between sites', async () => {
    const first = await tab.run('window.fingerprint');
    await tab.go('http://shop.localhost:8098/');
    const second = await tab.run('window.fingerprint');
    check('Fingerprints differ between sites', typeof first === 'number' && typeof second === 'number' && first !== second, `${first} ${second}`);
  });
  await step('Tracking codes are removed from links', async () => {
    await tab.run(`document.getElementById('go').click()`);
    await sleep(2500);
    const address = await tab.run('location.href');
    check('Tracking codes are removed from links', /\?id=5$/.test(address), address);
  });
  await step('Calls keep your IP address to themselves', async () => {
    const page = 'http://shop.localhost:8098/';
    const setCalls = async (choice) => {
      await tab.go('chrome://kite/shield');
      await tab.run(`chrome.send('kiteSetSiteRule', ['calls-test', 'shop.localhost', 'calls', '${choice}'])`);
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
  await step('A Vane account can be added', () => tryVane({ ...tab, check, addresses: async () => (await pages()).map(({ url }) => url) }));
  await step('A website on the internet opens', async () => {
    await tab.go('https://example.com/', 5000);
    const title = await tab.run('document.title');
    check('A website on the internet opens', title === 'Example Domain', title);
  });
  await step('Ad servers are blocked', async () => {
    const reply = await tab.run(`new Promise(d=>{const s=document.createElement('script');s.src='https://securepubads.g.doubleclick.net/tag/js/gpt.js';s.onload=()=>d('loaded');s.onerror=()=>d('blocked');document.head.append(s);setTimeout(()=>d('no answer'),9000)})`);
    check('Ad servers are blocked', reply === 'blocked', reply);
  });
  await step('Every Kite page from the inside', () => lookInside({
    urls: [...OWN_PAGES, ...CATEGORIES, 'chrome://history/', 'chrome://bookmarks/', 'chrome://downloads/', 'chrome://extensions/', 'chrome://password-manager/passwords'],
    go: (url) => tab.go(url, 2200), run: tab.run, resize: tab.resize, widths: [0, 900, 620], problems: tab.problems, check, picture: (title) => tab.picture(`inside-${title}`),
  }));
  await step('Kite is still running at the end', async () => check('Kite is still running at the end', !stopped, stopped));
}
child.kill();
server.close();
writeFileSync(join(shots, `${name}.json`), JSON.stringify({ results, log: log.slice(-6000) }, null, 1));
const report = results.map(({ title, ok, detail }) => `${ok ? 'OK' : 'NOT OK'} ${title}${ok ? '' : ` (${detail})`}`).join('\n');
console.log(`::notice title=Trying Kite on ${name}::${report.replace(/%/g, '%25').replace(/\n/g, '%0A')}`);
process.exit(results.every(({ ok }) => ok) ? 0 : 1);
