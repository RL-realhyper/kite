import { execFileSync, spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const [program, folder, user] = process.argv.slice(2);
const PORT = 9444;
const ALLOWED = /^(getkite\.pages\.dev|github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)$/;
const OWN_PAGES = ['chrome://newtab/', 'chrome://kite/settings', 'chrome://kite/shield', 'chrome://kite/vpn', 'chrome://kite/sync', 'chrome://kite/workspaces', 'chrome://kite/welcome', 'chrome://extensions/', 'chrome://history/', 'chrome://bookmarks/', 'chrome://downloads/', 'chrome://settings/', 'chrome://password-manager/passwords', 'chrome://version/', 'chrome://newtab/'];
const quiet = Number(process.env.QUIET_SECONDS ?? 240);

const results = [];
const check = (name, passed, detail = '') => {
  results.push({ name, passed: Boolean(passed), detail: String(detail) });
  console.log(`${passed ? 'OK' : 'NOT OK'} ${name}${detail ? ` | ${detail}` : ''}`);
};

process.on('uncaughtException', (error) => {
  console.log(`::error title=The network test stopped::${String(error.stack).replace(/%/g, '%25').replace(/\n/g, '%0A').slice(0, 900)}`);
  console.log(`::notice title=Until then::${results.map(({ name, passed, detail }) => `${passed ? 'OK' : 'NOT OK'} ${name} | ${detail}`).join('%0A')}`);
  process.exit(1);
});

const capture = spawn('sudo', ['tcpdump', '-i', 'nflog:5', '-nn', '-l', '-s', '1500', '-A'], { stdio: ['ignore', 'pipe', 'ignore'] });
let traffic = '';
capture.stdout.on('data', (data) => { traffic += data.toString('latin1'); });
await sleep(2500);

const netLog = `${folder}/net-log.json`;
const home = `/home/${user}`;
const places = [`HOME=${home}`, `XDG_CONFIG_HOME=${home}/.config`, `XDG_CACHE_HOME=${home}/.cache`, `XDG_DATA_HOME=${home}/.local/share`, `DISPLAY=${process.env.DISPLAY}`];
const kite = spawn('sudo', ['-u', user, 'env', ...places, program, '--no-sandbox', '--enable-logging=stderr', '--log-level=0', `--remote-debugging-port=${PORT}`, `--user-data-dir=${home}/profile`, '--window-size=1280,860', `--log-net-log=${netLog}`], { stdio: ['ignore', 'pipe', 'pipe'] });
let said = '';
for (const stream of [kite.stdout, kite.stderr]) stream.on('data', (data) => { said = (said + data).slice(-3000); });
kite.on('exit', (code, signal) => { said += `\nstopped: ${code} ${signal}`; });

const names = () => new Set([...traffic.matchAll(/ (?:A|AAAA|HTTPS|SRV|PTR)\?? ([a-z0-9_.-]+)\. /gi)].map(([, name]) => name.toLowerCase()));
const addresses = () => new Set([...traffic.matchAll(/ IP6? \S+ > ([0-9a-f.:]+)\.(\d+):/gi)].map(([, address, port]) => `${address}:${port}`).filter((place) => !place.startsWith('127.') && !place.startsWith('::1')));
const unknown = (list) => [...list].filter((name) => !ALLOWED.test(name));
const pages = async () => (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).filter(({ type }) => type === 'page');

let started = false;
for (let turn = 0; turn < 30 && !started; turn++) {
  await sleep(2000);
  started = (await pages().catch(() => [])).length > 0;
}
check('Kite starts', started, started ? '' : said.replace(/\s+/g, ' ').slice(-900));
if (!started) {
  console.log(`::error title=Kite did not start::${said.replace(/%/g, '%25').replace(/\n/g, '%0A').slice(-2500)}`);
  process.exit(1);
}
await sleep(quiet * 1000);
const idle = names();
check('A fresh start contacts only Kite’s own addresses', unknown(idle).length === 0, [...idle].join(', ') || 'nobody');

const [tab] = await pages();
const socket = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((done) => { socket.onopen = done; });
let id = 0;
for (const url of OWN_PAGES) {
  socket.send(JSON.stringify({ id: ++id, method: 'Page.navigate', params: { url } }));
  await sleep(6000);
}
const opened = names();
check('Kite’s own pages contact nobody new', unknown(opened).length === 0, [...opened].filter((name) => !idle.has(name)).join(', ') || 'nobody');
socket.close();
await sleep(20000);

spawn('sudo', ['pkill', '-u', user]);
await sleep(4000);
spawn('sudo', ['pkill', 'tcpdump']);
kite.kill();

const log = execFileSync('sudo', ['cat', netLog], { encoding: 'utf8', maxBuffer: 1 << 29 });
const urls = [...new Set([...log.matchAll(/"url":"((?:https?|wss?):\/\/[^"]+)"/g)].map(([, url]) => url.split(/[?#]/)[0]))].filter((url) => !/^(https?|wss?):\/\/(127\.0\.0\.1|localhost|\[::1\])/.test(url));
const looked = [...new Set([...log.matchAll(/"host":"([^"]+)"/g)].map(([, host]) => host.replace(/^https?:\/\//, '').replace(/:\d+$/, '')))].filter((host) => !/^(127\.0\.0\.1|localhost|\[::1\])$/.test(host));
check('The browser itself asked only for Kite’s own addresses', unknown(urls.map((url) => new URL(url).hostname)).length === 0 && unknown(looked).length === 0, [...urls, ...looked].join(', ') || 'nobody');

const all = names();
const report = [`Names asked for: ${[...all].join(', ') || 'none'}`, `Places reached: ${[...addresses()].join(', ') || 'none'}`, `Addresses in the browser's own log: ${urls.join(', ') || 'none'}`, '', ...results.map(({ name, passed, detail }) => `${passed ? 'OK' : 'NOT OK'} ${name} | ${detail}`)].join('\n');
writeFileSync(`${folder}/network.txt`, report);
console.log(report);
console.log(`::notice title=Who Kite talks to::${report.replace(/%/g, '%25').replace(/\n/g, '%0A').slice(0, 5500)}`);
process.exit(results.every(({ passed }) => passed) ? 0 : 1);
