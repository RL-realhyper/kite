import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { convert, encodeRules, parseRule } from '../../tools/shield-rules.mjs';
import { siteName } from '../../chromium-ui/src/lib/sites.ts';

const folder = new URL('../../engine/shield/', import.meta.url);

test('a domain rule blocks third-party requests', () => {
  const rule = parseRule('||tracker.example^$third-party');
  assert.equal(rule.semantics, 1);
  assert.equal(rule.party, 2);
  assert.equal(rule.left, 3);
  assert.equal(rule.pattern, 'tracker.example^');
  assert.equal(rule.patternType, 2);
  assert.equal(rule.types & 2048, 0);
});

test('exceptions, types and sites are kept', () => {
  const rule = parseRule('@@|https://cdn.example/ad.js|$script,domain=shop.example|~old.shop.example');
  assert.equal(rule.semantics, 2);
  assert.equal(rule.types, 2);
  assert.equal(rule.left, 2);
  assert.equal(rule.right, 2);
  assert.deepEqual(rule.domains, [{ domain: 'shop.example', exclude: false }, { domain: 'old.shop.example', exclude: true }]);
});

test('rules Chromium cannot express are left out instead of widened', () => {
  for (const line of ['/banner[0-9]+/', '||a.example^$redirect=noop', '||a.example^$removeparam=x', '##.ad', 'a.example#@#.ad', '||a.example^$domain=shop.*|~b.*', '||a.example^$csp=script-src none']) assert.equal(parseRule(line), null, line);
});

test('excluding a type keeps every other type', () => {
  const rule = parseRule('/ads/*$~script');
  assert.equal(rule.types & 2, 0);
  assert.equal(rule.types & 4, 4);
  assert.equal(rule.pattern, '/ads/');
});

test('the packed rules match their description', () => {
  const details = JSON.parse(readFileSync(new URL('rules.json', folder), 'utf8'));
  const data = gunzipSync(readFileSync(new URL('rules.bin.gz', folder)));
  assert.equal(createHash('sha256').update(data).digest('hex'), details.sha256);
  assert.ok(details.rules > 40_000);
  assert.ok(data.includes('google-analytics.com'));
});

test('encoding writes length-prefixed chunks', () => {
  const { rules } = convert(['||a.example^\n||b.example^\n! note\n||a.example^']);
  assert.equal(rules.length, 2);
  const data = encodeRules(rules);
  assert.equal(data[0], data.length - 1);
  assert.equal(data[1], 0x0a);
});

test('site names are cleaned before they reach the browser', () => {
  assert.equal(siteName(' https://www.Example.com/path?q=1 '), 'example.com');
  assert.equal(siteName('news.example'), 'news.example');
  assert.equal(siteName('localhost'), '');
  assert.equal(siteName('not a site'), '');
});
