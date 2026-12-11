import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NATIVE_PREFS, accentToNative, engineName, nativeToAccent } from '../../chromium-ui/src/lib/native-prefs.ts';

test('the Kite accent matches the colour the browser stores', () => {
  assert.equal(accentToNative('#2F6BFF'), -13669377);
  assert.equal(nativeToAccent(-13669377), '#2F6BFF');
  assert.equal(nativeToAccent(0), undefined);
  assert.equal(accentToNative('blue'), undefined);
});

test('choices round-trip through the browser values', () => {
  for (const [key, mapping] of Object.entries(NATIVE_PREFS)) {
    for (const choice of mapping.choices ?? []) {
      const native = mapping.toNative(choice);
      assert.notEqual(native, undefined, `${key} ${choice}`);
      assert.equal(mapping.fromNative(native), choice, `${key} ${choice}`);
    }
  }
});

test('switches write the browser values Chromium expects', () => {
  assert.equal(NATIVE_PREFS['privacy.preload'].toNative(false), 2);
  assert.equal(NATIVE_PREFS['privacy.preload'].fromNative(0), true);
  assert.equal(NATIVE_PREFS['performance.memorySaver'].toNative(true), 2);
  assert.equal(NATIVE_PREFS['performance.memorySaver'].fromNative(0), false);
  assert.equal(NATIVE_PREFS['startup.mode'].toNative('restore'), 1);
  assert.equal(NATIVE_PREFS['appearance.fontSize'].toNative(200), 72);
});

test('search engines map to Kite names by keyword', () => {
  const engine = { id: 'x', name: 'DuckDuckGo', keyword: 'duckduckgo.com', isDefault: true, canMakeDefault: true };
  assert.equal(engineName(engine), 'duckduckgo');
  assert.equal(engineName({ ...engine, keyword: 'example.org' }), 'example.org');
});
