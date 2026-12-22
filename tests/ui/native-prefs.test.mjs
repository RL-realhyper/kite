import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { NATIVE_PREFS, accentToNative, engineName, nativeToAccent, secureDnsAddress, secureDnsChoice, webAddress } from '../../chromium-ui/src/lib/native-prefs.ts';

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

test('secure DNS keeps the chosen server and never locks without one', () => {
  assert.equal(secureDnsAddress('mullvad'), 'https://dns.mullvad.net/dns-query');
  assert.equal(secureDnsAddress('system'), '');
  assert.equal(secureDnsAddress('custom', ' dns.example/dns-query{?dns} '), 'https://dns.example/dns-query{?dns}');
  assert.equal(secureDnsAddress('custom', ''), '');
  assert.equal(secureDnsChoice('automatic', '', undefined), 'system');
  assert.equal(secureDnsChoice('automatic', '', 'custom'), 'custom');
  assert.equal(secureDnsChoice('secure', 'https://dns.quad9.net/dns-query', undefined), 'quad9');
  assert.equal(secureDnsChoice('secure', 'https://dns.example/', 'custom'), 'custom');
});

test('home page addresses become full web addresses', () => {
  assert.equal(webAddress('example.com'), 'https://example.com/');
  assert.equal(webAddress('http://localhost:3000'), 'http://localhost:3000/');
  assert.equal(webAddress(''), '');
  assert.equal(webAddress('not a site'), undefined);
});

test('running in the background uses the browser switch', () => {
  assert.equal(NATIVE_PREFS['system.background'].pref, 'background_mode.enabled');
  assert.equal(NATIVE_PREFS['a11y.copyConfirmations'].toNative(true), 0);
  assert.equal(NATIVE_PREFS['appearance.systemTitleBar'].toNative(true), false);
});

test('every connected option is allowed by the browser', async () => {
  const source = await readFile(new URL('../../engine/kite/webui/kite_prefs_handler.cc', import.meta.url), 'utf8');
  for (const { pref } of Object.values(NATIVE_PREFS)) assert.ok(source.includes(`"${pref}"`), pref);
});
