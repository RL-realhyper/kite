import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanAccount, fullRoute, pagesArePaused, placeOf, problemText, statusText, timeLeft } from '../../chromium-ui/src/lib/vpn.ts';

const placeholder = '0'.repeat(16);
const countries = [{ code: 'se', name: 'Sweden', cities: [{ code: 'se-got', name: 'Gothenburg' }, { code: 'se-sto', name: 'Stockholm' }] }];

test('account numbers may be typed with spaces, and nothing else', () => {
  assert.equal(cleanAccount('0000 '.repeat(4)), placeholder);
  for (const wrong of ['', '0'.repeat(15), '0'.repeat(17), `${'0'.repeat(15)}x`]) assert.equal(cleanAccount(wrong), '');
});

test('only a checked connection is called protected', () => {
  assert.equal(statusText({ state: 'connected', verified: true }), 'Protected by Mullvad');
  assert.equal(statusText({ state: 'connected', verified: false }), 'Connected');
  assert.equal(statusText({ state: 'failed', verified: false }), 'Not connected');
});

test('pages are paused whenever the VPN is on but not connected', () => {
  for (const state of ['connecting', 'reconnecting', 'failed']) assert.equal(pagesArePaused({ on: true, state }), true);
  assert.equal(pagesArePaused({ on: true, state: 'connected' }), false);
  assert.equal(pagesArePaused({ on: false, state: 'off' }), false);
});

test('time left is shown in whole days', () => {
  const now = 1_000_000_000_000;
  const inDays = (days) => now / 1000 + days * 86_400;
  assert.equal(timeLeft(0, now), '');
  assert.equal(timeLeft(inDays(-1), now), 'No time left');
  assert.equal(timeLeft(inDays(0.5), now), 'Less than a day left');
  assert.equal(timeLeft(inDays(1), now), '1 day left');
  assert.equal(timeLeft(inDays(23), now), '23 days left');
});

test('a saved place is found again, and an unknown one means the nearest server', () => {
  assert.deepEqual(placeOf('se-sto', countries), { country: 'se', city: 'se-sto' });
  assert.deepEqual(placeOf('se', countries), { country: 'se', city: '' });
  assert.deepEqual(placeOf('fastest', countries), { country: 'fastest', city: '' });
  assert.deepEqual(fullRoute({}), { location: 'fastest', transport: 'auto', blocking: 0 });
});

test('every problem has words', () => {
  assert.equal(problemText(''), '');
  assert.match(problemText('too_many_devices'), /five devices/);
  assert.ok(problemText('something_new'));
});
