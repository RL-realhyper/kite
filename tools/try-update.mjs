import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { appendFileSync, copyFileSync, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as wait } from 'node:timers/promises';
import { signature } from './sign-releases.mjs';

const [setup, product, report] = process.argv.slice(2);
const secret = process.env.KITE_UPDATE_KEY;
const application = join(process.env.LOCALAPPDATA, product, 'Application');
const program = join(application, 'chrome.exe');
const marked = join(application, 'chrome.VisualElementsManifest.xml');
const results = [];

const check = (name, passed, detail = '') => {
  results.push({ name, passed: Boolean(passed), detail: String(detail ?? '') });
  console.log(`${passed ? 'passed' : 'FAILED'}: ${name}${detail ? ` (${detail})` : ''}`);
};

process.on('uncaughtException', (error) => {
  console.log(`::error title=The update test stopped::${String(error.message).split(/\r?\n/)[0]} (after ${results.length} checks)`);
  process.exit(1);
});

const powershell = (script) => execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).trim();

const running = () => JSON.parse(powershell(`ConvertTo-Json -Compress @(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.ExecutablePath -eq '${program}' } | Select-Object ProcessId, CommandLine)`) || '[]')
  .filter((process) => process.CommandLine && !process.CommandLine.includes('--type='));

async function until(test, seconds) {
  for (let second = 0; second < seconds; second += 1) {
    if (test()) return true;
    await wait(1000);
  }
  return false;
}

function helper() {
  const version = readdirSync(application).find((name) => /^\d+\.\d+\.\d+\.\d+$/.test(name));
  const program = spawn(join(application, version, 'kite-update.exe'), { stdio: ['pipe', 'pipe', 'inherit'] });
  const waiting = new Map();
  createInterface({ input: program.stdout }).on('line', (line) => {
    const reply = JSON.parse(line);
    waiting.get(reply.id)?.(reply);
  });
  let last = 0;
  const ask = (command, details) => new Promise((resolve) => {
    last += 1;
    waiting.set(last, resolve);
    program.stdin.write(`${JSON.stringify({ id: last, command, ...details })}\n`);
  });
  return { ask, close: () => program.stdin.end() };
}

function offer() {
  const content = readFileSync(setup);
  const manifest = `${JSON.stringify({
    channel: 'beta',
    version: '0.1.0-beta.999',
    date: '2026-12-22',
    files: [{
      platform: 'windows',
      arch: 'x64',
      kind: 'setup',
      name: basename(setup),
      url: `https://github.com/RL-realhyper/kite/releases/download/v0.1.0-beta.999/${basename(setup)}`,
      size: statSync(setup).size,
      sha256: createHash('sha256').update(content).digest('hex'),
    }],
  }, null, 2)}\n`;
  return { manifest, signature: signature(Buffer.from(manifest), secret), current: '0.1.0-beta.1' };
}

if (!secret) {
  console.log('::warning title=Updating was not tested::KITE_UPDATE_KEY is not available here.');
  process.exit(0);
}

execFileSync(setup, ['--do-not-launch-chrome']);
check('Kite is installed', existsSync(program));
const details = offer();
const update = helper();
const found = await update.ask('look', details);
check('A signed newer version is offered', found.result?.newer && found.result?.automatic, JSON.stringify(found.problem ?? found.result?.version));
const forged = await update.ask('look', { ...details, manifest: details.manifest.replace('beta.999', 'beta.998') });
check('A changed list is refused', forged.problem, forged.problem);
const current = await update.ask('look', { ...details, current: '0.1.0-beta.999' });
check('The same version is not offered again', current.result && !current.result.newer);

const damaged = join(process.env.RUNNER_TEMP ?? process.env.TEMP, 'damaged.exe');
writeFileSync(damaged, randomBytes(4096));
const refused = await update.ask('stage', { ...details, file: damaged, browser: process.pid });
check('A damaged download is refused', refused.problem === 'bad_file', refused.problem);

spawn(program, ['--no-first-run', 'about:blank'], { detached: true, stdio: 'ignore' }).unref();
check('Kite opens', await until(() => running().length > 0, 40));
const before = running()[0]?.ProcessId;
appendFileSync(marked, '<!-- before the update -->');
const download = join(process.env.RUNNER_TEMP ?? process.env.TEMP, 'download.tmp');
copyFileSync(setup, download);
const staged = await update.ask('stage', { ...details, file: download, browser: before });
check('The download is accepted', typeof staged.result === 'string', staged.problem);
const planned = await update.ask('relaunch', { plan: staged.result });
check('A restart is planned', !planned.problem, planned.problem);
update.close();
await wait(4000);
check('Nothing changes while Kite is open', readFileSync(marked, 'utf8').includes('before the update'));

powershell(`(Get-Process -Id ${before}).CloseMainWindow() | Out-Null; Start-Sleep 6; Stop-Process -Id ${before} -Force -ErrorAction SilentlyContinue; exit 0`);
check('The new version replaces the old one', await until(() => existsSync(marked) && !readFileSync(marked, 'utf8').includes('before the update'), 180));
check('Kite opens again with the tabs that were open', await until(() => running().some((process) => process.CommandLine.includes('--restore-last-session')), 60));

if (report) writeFileSync(report, `${JSON.stringify(results, null, 2)}\n`);
const failed = results.filter((result) => !result.passed);
if (failed.length) {
  console.log(`::error title=Updating failed::${failed.map((result) => `${result.name} ${result.detail}`).join('; ')}`);
  process.exit(1);
}
console.log(`::notice title=Updating works::${results.length} of ${results.length} steps passed`);
process.exit(0);
