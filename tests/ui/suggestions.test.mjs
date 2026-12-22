import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENGINE_NAMES, suggestionsFor } from '../../chromium-ui/src/lib/suggestions.ts';

const pages = [{ title: 'Coming home', url: 'https://example.com/coming' }];

test('typing offers searches and pages you know', () => {
  const found = suggestionsFor('coming', { engine: 'duckduckgo', asksEngine: true, pages });
  assert.ok(found.length > 2);
  assert.ok(JSON.stringify(found).includes('Coming home'));
});

test('without suggestions only your own pages are offered', () => {
  const asked = suggestionsFor('coming', { engine: 'duckduckgo', asksEngine: true, pages });
  const quiet = suggestionsFor('coming', { engine: 'duckduckgo', asksEngine: false, pages });
  assert.ok(quiet.length < asked.length);
  assert.ok(JSON.stringify(quiet).includes('Coming home'));
});

test('nothing is offered before you type', () => {
  assert.deepEqual(suggestionsFor('', { engine: 'duckduckgo', asksEngine: true, pages }), []);
  assert.ok(ENGINE_NAMES.duckduckgo);
});
