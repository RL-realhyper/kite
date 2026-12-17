import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_PREFS } from '../../chromium-ui/src/lib/prefs.ts';
import { readSetup, writeSetup } from '../../chromium-ui/src/lib/setup.ts';

test('a saved setup loads again unchanged', () => {
  const prefs = { ...DEFAULT_PREFS, 'ntp.name': 'Sky', 'tabs.layout': 'vertical' };
  assert.deepEqual(Object.fromEntries(readSetup(writeSetup(prefs))), prefs);
});

test('a setup file cannot add unknown or wrongly shaped settings', () => {
  const load = (prefs) => Object.fromEntries(readSetup(JSON.stringify({ format: 'kite-settings', version: 1, prefs })));
  assert.deepEqual(load({ 'ntp.name': 5, 'evil.setting': true, 'tabs.layout': 'vertical', __proto__: { x: 1 }, 'appearance.uiScale': '9' }), { 'tabs.layout': 'vertical' });
  assert.deepEqual(load({ 'ntp.name': 'x'.repeat(501) }), {});
  for (const text of ['{}', 'null', '[]', '{"format":"other","prefs":{}}', 'nonsense', ' '.repeat(300 * 1024)]) assert.throws(() => readSetup(text));
});
