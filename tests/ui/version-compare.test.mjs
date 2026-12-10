import { test } from 'node:test';
import assert from 'node:assert/strict';
import { channelOf, compareVersions, isNewerFor } from '../../chromium-ui/src/lib/version-compare.ts';

test('core versions compare numerically', () => {
  assert.equal(compareVersions('0.1.10', '0.1.9'), 1);
  assert.equal(compareVersions('1.0.0', '1.0'), 0);
  assert.equal(compareVersions('0.2.0', '1.0.0'), -1);
});

test('a release is newer than its own pre-releases', () => {
  assert.equal(compareVersions('0.1.0', '0.1.0-beta.3'), 1);
  assert.equal(compareVersions('0.1.0-beta.2', '0.1.0-beta.10'), -1);
  assert.equal(compareVersions('0.1.0-beta.1', '0.1.0-beta.1'), 0);
});

test('nightly dates order correctly', () => {
  assert.equal(compareVersions('0.1.0-nightly.20261211', '0.1.0-nightly.20261210'), 1);
});

test('channels come from the pre-release tag', () => {
  assert.equal(channelOf('0.1.0'), 'stable');
  assert.equal(channelOf('0.1.0-beta.1'), 'beta');
  assert.equal(channelOf('0.1.0-nightly.20261210'), 'nightly');
});

test('each channel only offers updates it accepts', () => {
  assert.equal(isNewerFor('stable', '0.1.0', '0.2.0-beta.1'), false);
  assert.equal(isNewerFor('stable', '0.1.0', '0.1.1'), true);
  assert.equal(isNewerFor('beta', '0.1.0-beta.1', '0.1.0-beta.2'), true);
  assert.equal(isNewerFor('beta', '0.1.0-beta.2', '0.1.0'), true);
  assert.equal(isNewerFor('beta', '0.1.0-beta.2', null), false);
  assert.equal(isNewerFor('nightly', '0.1.0-nightly.20261210', '0.1.0-nightly.20261211'), true);
  assert.equal(isNewerFor('nightly', '0.1.0-nightly.20261210', '0.2.0-beta.1'), false);
});
