import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, mkdirSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scanText, checkFileName, cleanFolder } from '../../tools/secret-scan.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const scanner = join(here, '..', '..', 'tools', 'secret-scan.mjs');
const hook = join(here, '..', '..', 'tools', 'hooks', 'pre-commit');

const FAKE_ACCOUNT = ['1234', '5678', '9012', '3456'].join('');
const FAKE_ACCOUNT_SPACED = ['1234', '5678', '9012', '3456'].join(' ');
const FAKE_PEM = ['-----BEGIN', 'PRIVATE KEY-----'].join(' ') + '\nAAAA\n' + ['-----END', 'PRIVATE KEY-----'].join(' ');
const FAKE_GH = 'gh' + 'p_' + 'a'.repeat(36);

function rulesFor(text) {
  return scanText(text, 'x').map((f) => f.rule);
}

test('detects a 16-digit account number, plain and grouped', () => {
  assert.ok(rulesFor(`account = ${FAKE_ACCOUNT}`).includes('mullvad-account-number'));
  assert.ok(rulesFor(`account: ${FAKE_ACCOUNT_SPACED}`).includes('mullvad-account-number'));
});

test('takes keys out of test results before they go online', () => {
  const folder = mkdtempSync(join(tmpdir(), 'kite-clean-'));
  const key = 'AI' + 'za' + 'b'.repeat(35);
  mkdirSync(join(folder, 'inside'));
  writeFileSync(join(folder, 'notes.txt'), `https://example.com/create?key=${key}&signedRequest=abc.def&x=1\nnothing here`);
  writeFileSync(join(folder, 'inside', 'log.json'), `{"text":"${FAKE_GH}"}`);
  writeFileSync(join(folder, 'plain.txt'), 'nothing to hide');
  try {
    assert.equal(cleanFolder(folder).length, 2);
    assert.equal(readFileSync(join(folder, 'notes.txt'), 'utf8'), 'https://example.com/create?key=[removed]&signedRequest=[removed]&x=1\nnothing here');
    assert.equal(readFileSync(join(folder, 'inside', 'log.json'), 'utf8'), '{"text":"[removed]"}');
    assert.equal(readFileSync(join(folder, 'plain.txt'), 'utf8'), 'nothing to hide');
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test('does not flag longer digit runs or short numbers', () => {
  assert.equal(rulesFor('timestamp 12345678901234567890').length, 0);
  assert.equal(rulesFor('port 51820, version 159.0.8154.58').length, 0);
});

test('detects PEM private keys, GitHub tokens, env assignment', () => {
  assert.ok(rulesFor(FAKE_PEM).includes('pem-private-key'));
  assert.ok(rulesFor(`token ${FAKE_GH}`).includes('github-token'));
  assert.ok(rulesFor('KITE_DEV_MULLVAD_' + 'ACCOUNT=' + FAKE_ACCOUNT).includes('kite-dev-account-assignment'));
});

test('placeholder docs examples are clean', () => {
  assert.equal(rulesFor('$env:KITE_DEV_MULLVAD_ACCOUNT = "<your-account-number>"').length, 0);
  assert.equal(rulesFor('export KITE_DEV_MULLVAD_ACCOUNT="<your-account-number>"').length, 0);
});

test('allow marker suppresses a line', () => {
  assert.equal(rulesFor(`${FAKE_ACCOUNT} // secret-scan` + ':allow test fixture').length, 0);
});

test('forbidden file names', () => {
  assert.equal(checkFileName('.env').length, 1);
  assert.equal(checkFileName('config/.env.local').length, 1);
  assert.equal(checkFileName('.env.example').length, 0);
  assert.equal(checkFileName('keys/release.key').length, 1);
  assert.equal(checkFileName('keys/minisign.pub').length, 0);
});

function tempRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'kite-secret-scan-'));
  const g = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' });
  g('init', '-q', '-b', 'main');
  g('config', 'user.email', 'test@example.invalid');
  g('config', 'user.name', 'secret-scan test');
  g('config', 'commit.gpgsign', 'false');
  g('config', 'core.autocrlf', 'false');
  mkdirSync(join(dir, 'tools', 'hooks'), { recursive: true });
  copyFileSync(scanner, join(dir, 'tools', 'secret-scan.mjs'));
  copyFileSync(hook, join(dir, 'tools', 'hooks', 'pre-commit'));
  g('config', 'core.hooksPath', 'tools/hooks');
  g('add', 'tools');
  g('commit', '-q', '--no-verify', '-m', 'scanner');
  return { dir, g };
}

test('pre-commit hook blocks a planted account number and PEM key, allows clean commits', () => {
  const { dir, g } = tempRepo();
  try {
    writeFileSync(join(dir, 'clean.txt'), 'hello sky\n');
    g('add', 'clean.txt');
    const ok = spawnSync('git', ['commit', '-q', '-m', 'clean'], { cwd: dir, encoding: 'utf8' });
    assert.equal(ok.status, 0, `clean commit should pass: ${ok.stderr}`);

    writeFileSync(join(dir, 'leak.txt'), `my account ${FAKE_ACCOUNT}\n${FAKE_PEM}\n`);
    g('add', 'leak.txt');
    const bad = spawnSync('git', ['commit', '-q', '-m', 'leak'], { cwd: dir, encoding: 'utf8' });
    assert.notEqual(bad.status, 0, 'commit with secrets must be blocked');
    assert.match(bad.stderr, /mullvad-account-number/);
    assert.match(bad.stderr, /pem-private-key/);
    assert.ok(!bad.stderr.includes(FAKE_ACCOUNT), 'scanner must never print the secret itself');

    g('reset', '-q', 'leak.txt');
    writeFileSync(join(dir, '.env'), 'NOTHING=here\n');
    g('add', '.env');
    const env = spawnSync('git', ['commit', '-q', '-m', 'env'], { cwd: dir, encoding: 'utf8' });
    assert.notEqual(env.status, 0, '.env must be blocked');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('--all mode reports findings in tracked files', () => {
  const { dir, g } = tempRepo();
  try {
    writeFileSync(join(dir, 'old.txt'), `${FAKE_GH}\n`);
    g('add', 'old.txt');
    g('commit', '-q', '--no-verify', '-m', 'old');
    const r = spawnSync(process.execPath, [join(dir, 'tools', 'secret-scan.mjs'), '--all'], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /github-token/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('detects service keys, sign-in tokens and personal email addresses', () => {
  assert.ok(rulesFor('AI' + 'za' + 'B'.repeat(35)).includes('service-api-key'));
  assert.ok(rulesFor('sk' + '_live_' + 'a1'.repeat(12)).includes('service-api-key'));
  assert.ok(rulesFor(['ey' + 'J' + 'a'.repeat(12), 'ey' + 'J' + 'b'.repeat(12), 'c'.repeat(24)].join('.')).includes('json-web-token'));
  assert.ok(rulesFor('someone' + '@' + 'gmail.com').includes('personal-email'));
  assert.equal(rulesFor('RL-realhyper@users.noreply.github.com').length, 0);
});
