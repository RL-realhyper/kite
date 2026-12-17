import assert from 'node:assert/strict';
import test from 'node:test';
import { codeWords, safeTabs, seenText, syncProblem, syncStatus } from '../../chromium-ui/src/lib/sync.ts';

const options = { folder: '', nearby: true, bookmarks: true, settings: true, tabs: true };
const device = (id) => ({ id, name: id, system: 'Linux', seen: 0 });
const now = 1_800_000_000_000;

test('a code may be pasted with numbers, commas and line breaks', () => {
  assert.deepEqual(codeWords(' 1. Cloud,\n2. KITE  3) sky '), ['cloud', 'kite', 'sky']);
  assert.deepEqual(codeWords(''), []);
});

test('the status says what to do next', () => {
  const sync = { ready: true, on: true, waiting: false, problem: '', synced: 0, devices: [device('a')], options };
  assert.match(syncStatus(sync), /Add another device/);
  assert.match(syncStatus({ ...sync, waiting: true }), /Waiting/);
  assert.match(syncStatus({ ...sync, options: { ...options, nearby: false } }), /at least one way/);
  assert.match(syncStatus({ ...sync, devices: [device('a'), device('b')], synced: now / 1000 - 60 }, now), /just now/);
});

test('times read naturally', () => {
  const ago = (minutes) => seenText(now / 1000 - minutes * 60, now);
  assert.equal(ago(1), 'Seen just now');
  assert.equal(ago(20), 'Seen 20 minutes ago');
  assert.equal(ago(70), 'Seen an hour ago');
  assert.equal(ago(60 * 30), 'Seen yesterday');
  assert.equal(ago(60 * 24 * 5), 'Seen 5 days ago');
});

test('only web pages from other devices become links', () => {
  const tabs = [{ title: 'Page', url: 'https://a.example/' }, { title: 'Trick', url: 'javascript:alert(1)' }, { title: 'File', url: 'file:///etc/passwd' }];
  assert.deepEqual(safeTabs({ ...device('a'), tabs }).map((tab) => tab.title), ['Page']);
  assert.deepEqual(safeTabs(device('a')), []);
});

test('every sync problem has words', () => {
  assert.equal(syncProblem(''), '');
  assert.match(syncProblem('wrong_code'), /12 words/);
  assert.ok(syncProblem('something_new'));
});
