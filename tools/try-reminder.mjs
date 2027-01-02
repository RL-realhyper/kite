import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { buildEagerHelper } from './eager-update-helper.mjs';

const [program, shots = 'shots'] = process.argv.slice(2);
const helper = resolve(dirname(program), 'kite-update');
const profile = mkdtempSync(join(tmpdir(), 'kite-reminder-'));
const remindedAt = () => {
  try { return Number(JSON.parse(readFileSync(join(profile, 'Local State'), 'utf8')).kite?.updates?.reminded ?? 0); } catch { return 0; }
};

mkdirSync(shots, { recursive: true });
renameSync(helper, `${helper}-real`);
buildEagerHelper(helper);
const kite = spawn(program, ['--no-sandbox', `--user-data-dir=${profile}`, '--window-size=1280,860', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await sleep(118000);
for (let turn = 0; turn < 12; turn++) {
  spawnSync('import', ['-window', 'root', join(shots, `reminder-${String(turn).padStart(2, '0')}.png`)]);
  await sleep(2000);
}
for (let turn = 0; turn < 10 && !remindedAt(); turn++) await sleep(2000);
const shown = remindedAt() > 0;
kite.kill();
renameSync(`${helper}-real`, helper);
console.log(`::${shown ? 'notice' : 'error'} title=Update reminder::${shown ? 'Kite reminded of the waiting update' : 'No reminder within 160 seconds'}`);
process.exit(shown ? 0 : 1);
