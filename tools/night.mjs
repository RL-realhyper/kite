import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const REPO = 'RL-realhyper/kite';
const [step, ...rest] = process.argv.slice(2);
const [version, ...words] = readFileSync('engine/rebuild/night.txt', 'utf8').trim().split('\n').pop().split(/\s+/);
const builds = Object.fromEntries(words.filter((word) => word.includes('=')).map((pair) => pair.split('=')));
const isHeld = words.includes('hold');
const isOnlyInstallers = words.includes('installers');
const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
const OUTSIDE = /YouTube|Chrome Web Store/;
const TEST_DEVICE = /^KITE FROZE|^Kite always answered$|^Downloads shows what was used$|^Dark settings on the tablet$/;
const PHONES = ['phone-pictures-36', 'tablet-pictures-36', 'quiet-pictures-36', 'turned-pictures-36', 'turnedphone-pictures-36', 'wild-pictures-36', 'wildtablet-pictures-36', 'phone-pictures-29', 'phone-pictures-30', 'phone-pictures-31', 'phone-pictures-34', 'tablet-pictures-29', 'tablet-pictures-31', 'tablet-pictures-34', 'small-pictures-29', 'small-pictures-36'];
const ARM_PHONES = ['phone', 'tablet', 'wild'].flatMap((kind) => [13, 14, 15].map((android) => `${kind}-${android}-pictures-arm`));
const PHONE_LINES = [': everything', 'only phone api 29,30,31,34: older phones', 'only tablet api 29,31,34: older tablets', 'only small api 29,36: small screen'];

const say = (title, text, kind = 'notice') => console.log(`::${kind} title=${title}::${String(text).replace(/%/g, '%25').replace(/\n/g, '%0A').slice(0, 3900)}`);
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' }).trim();
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const headers = { accept: 'application/vnd.github.raw+json', ...(process.env.GH_TOKEN ? { authorization: `Bearer ${process.env.GH_TOKEN}` } : {}) };

async function api(path) {
  for (let attempt = 0; ; attempt++) {
    const answer = await fetch(`https://api.github.com/repos/${REPO}/${path}`, { headers }).catch(() => null);
    if (answer?.ok) return answer.json();
    if (attempt === 5) throw new Error(`${path}: ${answer?.status ?? 'no answer'}`);
    await sleep(20000);
  }
}

async function finished(run, name, retries = 2) {
  for (;;) {
    const { status, conclusion } = await api(`actions/runs/${run}`);
    if (status === 'completed' && conclusion === 'success') return say('Finished', name);
    if (status === 'completed') {
      if (retries-- <= 0) throw new Error(`${name} ended with ${conclusion}: run ${run}`);
      say('Once more', `${name} ended with ${conclusion}`, 'warning');
      gh('run', 'rerun', run, '--failed', '-R', REPO);
      await sleep(60000);
    }
    await sleep(60000);
  }
}

let queue = Promise.resolve();
const inTurn = (work) => { const turn = queue.then(work); queue = turn.catch(() => {}); return turn; };

const start = (workflow, file, lines, title, mode = 'add') => inTurn(async () => {
  git('pull', '-q', '--rebase', 'origin', 'main');
  if (mode === 'replace') writeFileSync(file, `${lines.join('\n')}\n`);
  else appendFileSync(file, `${lines.join('\n')}\n`);
  git('commit', '-q', '-am', title);
  for (let attempt = 0; ; attempt++) {
    try { git('push', '-q', 'origin', 'HEAD:main'); break; } catch (problem) {
      if (attempt === 4) throw problem;
      git('pull', '-q', '--rebase', 'origin', 'main');
    }
  }
  const commit = git('rev-parse', 'HEAD');
  await sleep(4000);
  gh('workflow', 'run', workflow, '--ref', 'main', '-R', REPO);
  for (let attempt = 0; attempt < 30; attempt++) {
    await sleep(6000);
    const { workflow_runs: runs } = await api(`actions/workflows/${workflow}/runs?event=workflow_dispatch&per_page=5`);
    const mine = runs.find(({ head_sha: sha }) => sha === commit);
    if (mine) return String(mine.id);
  }
  throw new Error(`${workflow} did not start`);
});

async function judge(branch, allowed, since) {
  const { commit } = await api(`commits/${branch}`);
  const results = await api(`contents/results.json?ref=${branch}`);
  const bad = results.filter(({ ok }) => !ok);
  const serious = bad.filter(({ name }) => !allowed.test(name));
  const isOld = since && Date.parse(commit.committer.date) < since;
  const line = `${branch}: ${results.length - bad.length} of ${results.length}${bad.length ? `, not ok: ${bad.map(({ name }) => name).join(' | ')}` : ''}${isOld ? ', OLD PICTURES' : ''}`;
  return { line, isFine: !serious.length && !isOld && results.length > 5 };
}

async function gate(title, branches, allowed, since) {
  const verdicts = await Promise.all(branches.map((branch) => judge(branch, allowed, since)));
  const isFine = verdicts.every((verdict) => verdict.isFine);
  say(isFine ? `${title} is fine` : `${title} is NOT fine`, verdicts.map(({ line, isFine: good }) => `${good ? 'OK' : 'NOT OK'} ${line}`).join('\n'), isFine ? 'notice' : 'error');
  if (!isFine) throw new Error(`${title} did not pass`);
}

async function linux(chip) {
  await finished(builds[chip], chip);
  const since = Date.now();
  await inLinux(async () => {
    await finished(await start('try-linux.yml', 'engine/rebuild/try.txt', [`${builds[chip]} ${today} Kite ${version} for ${chip}`], 'Test Linux'), `Test of ${chip}`);
    await gate(chip, ['pictures'], OUTSIDE, since);
  });
  if (chip === 'linux-x64') await finished(await start('network-check.yml', 'engine/rebuild/network.txt', [`${builds[chip]} ${today} Kite ${version}`], 'Check who Linux talks to'), 'Network check');
}
let linuxQueue = Promise.resolve();
const inLinux = (work) => { const turn = linuxQueue.then(work); linuxQueue = turn.catch(() => {}); return turn; };

async function androidIntel() {
  await finished(builds['android-x64'], 'android-x64');
  const since = Date.now();
  const runs = [];
  for (const line of PHONE_LINES) runs.push(await start('try-phone.yml', 'engine/rebuild/phone.txt', [`${builds['android-x64']} ${today} ${line}`], 'Test the Android app'));
  await Promise.all(runs.map((run, i) => finished(run, `Android test ${i + 1}`)));
  await gate('Android x64', PHONES, TEST_DEVICE, since);
}

const forgetBar = ({ message }) => inTurn(async () => {
  say('The bar is not fixed', `${message}. Its lines are taken out of the changelog.`, 'warning');
  git('pull', '-q', '--rebase', 'origin', 'main');
  const text = readFileSync('website/src/data/changelog.ts', 'utf8');
  const end = text.indexOf("    version: '", text.indexOf(`    version: '${version}'`) + 20);
  const from = text.indexOf("      {\n        id: 'toolbar',", text.indexOf(`    version: '${version}'`));
  if (from < 0 || from > end) return;
  const to = text.indexOf('\n      },\n', from) + '\n      },\n'.length;
  writeFileSync('website/src/data/changelog.ts', text.slice(0, from) + text.slice(to));
  git('commit', '-q', '-am', 'Take the bar out of the changelog');
  git('push', '-q', 'origin', 'HEAD:main');
});

async function androidArm() {
  const run = builds['android-arm64'];
  await finished(run, 'android-arm64');
  const since = Date.now();
  await finished(await start('look-at-phone.yml', 'engine/rebuild/look.txt', [`${run} ${today} the bar on an ARM phone`], 'Look at the ARM app'), 'Glass and line on an ARM phone', 1).catch(forgetBar);
  await finished(await start('look-at-phone.yml', 'engine/rebuild/look.txt', [`${run} ${today} reminder`], 'Look at the reminder'), 'Update reminder on an ARM phone', 1);
  await finished(await start('try-phone-arm.yml', 'engine/rebuild/phone-arm.txt', [`${run} ${today} phone tablet wild`], 'Test the ARM app'), 'Android ARM test');
  await gate('Android ARM', ARM_PHONES, TEST_DEVICE, since);
}

async function installers() {
  const names = ['windows-x64', 'windows-arm64', 'macos-x64', 'macos-arm64'];
  await Promise.all(names.map((name) => finished(builds[name], name)));
  const lines = [`macos ${builds['macos-x64']} ${builds['macos-arm64']} stable ${today}`, `windows ${builds['windows-x64']} ${builds['windows-arm64']} stable ${today} draft`];
  await finished(await start('installers.yml', 'engine/rebuild/installers.txt', lines, 'Test Windows and Mac', 'replace'), 'Windows and Mac test', 4);
}

async function tests() {
  const parts = isOnlyInstallers ? { 'Windows and Mac': installers() } : { 'Linux x64': linux('linux-x64'), 'Linux ARM': linux('linux-arm64'), 'Android x64': androidIntel(), 'Android ARM': androidArm(), 'Windows and Mac': installers() };
  const ends = await Promise.allSettled(Object.values(parts));
  const names = Object.keys(parts);
  const isFine = ends.every(({ status }) => status === 'fulfilled');
  say(isFine ? 'Everything passed' : 'Not released', names.map((name, i) => `${ends[i].status === 'fulfilled' ? 'OK' : 'NOT OK'} ${name}${ends[i].reason ? `: ${ends[i].reason.message}` : ''}`).join('\n'), isFine ? 'notice' : 'error');
  if (!isFine) process.exit(1);
}

async function release() {
  if (isHeld) throw new Error(`${version} waits for a yes`);
  const oldest = (await api(`actions/runs/${builds['android-arm64']}`)).run_started_at;
  const time = new Date(Date.now() + 12 * 60000);
  time.setSeconds(0, 0);
  const local = new Date(time.getTime() + 3600000).toISOString().slice(0, 19);
  await finished(await start('release-day.yml', 'engine/rebuild/release.txt', [`release ${version} at ${local}+01:00 with apps since ${oldest}`], `Release Kite ${version}`), `Release ${version}`, 0);
  const latest = await api('releases/latest');
  if (latest.tag_name !== `v${version}`) throw new Error(`the newest release is ${latest.tag_name}`);
  say('Released', `${latest.tag_name} at ${latest.published_at} with ${latest.assets.length} files`);
}

async function after() {
  const [before, next] = rest;
  const desktop = await start('try-update.yml', 'engine/rebuild/update.txt', [`${before} ${version} ${today} after the release`], `Update the public ${before}`);
  const phone = await start('try-android-update.yml', 'engine/rebuild/update-android.txt', [`${before} ${version} ${today}`], `Update the public ${before} on Android`);
  await start('kite-android-arm64.yml', 'engine/rebuild/android-arm64.txt', [`continue 52753807143 ${today} Kite ${next}`], `Build Kite ${next} for Android on ARM`);
  await start('kite-android-x64.yml', 'engine/rebuild/android-x64.txt', [`continue 52753807210 ${today} Kite ${next}`], `Build Kite ${next} for Android on x64`);
  const ends = await Promise.allSettled([finished(desktop, 'Desktop updates', 0), finished(phone, 'Android updates', 0)]);
  say('Real updates', ends.map(({ status, reason }, i) => `${status === 'fulfilled' ? 'OK' : 'NOT OK'} ${['desktop', 'Android'][i]}${reason ? `: ${reason.message}` : ''}`).join('\n'));
}

if (step === 'gates') {
  await gate('Linux', ['pictures'], OUTSIDE).catch(({ message }) => console.log(message));
  await gate('Android x64', PHONES, TEST_DEVICE).catch(({ message }) => console.log(message));
  await gate('Android ARM', ARM_PHONES, TEST_DEVICE).catch(({ message }) => console.log(message));
} else await { tests, release, after }[step]();
process.exit(0);
