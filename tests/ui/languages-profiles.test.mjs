import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findLanguages, moved } from '../../chromium-ui/src/lib/language-list.ts';
import { PROFILE_COLORS, freshColor, initial, nameTaken } from '../../chromium-ui/src/lib/profile-list.ts';

const LANGUAGES = [
  { code: 'fr-CA', name: 'Canadian French', own: 'français canadien' },
  { code: 'de', name: 'German', own: 'Deutsch' },
  { code: 'fr', name: 'French', own: 'français' },
  { code: 'es', name: 'Spanish', own: 'español' },
];
const codes = (list) => list.map((language) => language.code);

test('a language is found by its name, its own name or its code', () => {
  assert.deepEqual(codes(findLanguages(LANGUAGES, 'deut', [])), ['de']);
  assert.deepEqual(codes(findLanguages(LANGUAGES, 'espanol', [])), ['es']);
  assert.deepEqual(codes(findLanguages(LANGUAGES, 'fr-ca', [])), ['fr-CA']);
});

test('names that start with the search come first', () => {
  assert.deepEqual(codes(findLanguages(LANGUAGES, 'fre', [])), ['fr', 'fr-CA']);
});

test('languages already on the list are not offered again', () => {
  assert.deepEqual(codes(findLanguages(LANGUAGES, '', ['fr', 'de'])), ['fr-CA', 'es']);
});

test('moving a language swaps it with its neighbour and keeps the original list', () => {
  const list = ['en', 'de', 'fr'];
  assert.deepEqual(moved(list, 2, -1), ['en', 'fr', 'de']);
  assert.deepEqual(moved(list, 0, 1), ['de', 'en', 'fr']);
  assert.deepEqual(list, ['en', 'de', 'fr']);
});

const profiles = { canAdd: true, items: [{ id: 'Default', name: 'Me', color: '#2f6bff', here: true }, { id: 'Profile 1', name: 'Work', color: '#6FB1FF', here: false }] };

test('two profiles cannot share a name', () => {
  assert.equal(nameTaken(profiles, ' work '), true);
  assert.equal(nameTaken(profiles, 'Home'), false);
});

test('a new profile starts with a colour nobody uses yet', () => {
  assert.equal(freshColor(profiles), '#7C5CFF');
  const full = { canAdd: true, items: PROFILE_COLORS.map((color, i) => ({ id: String(i), name: String(i), color, here: false })) };
  assert.ok(PROFILE_COLORS.includes(freshColor(full)));
});

test('the letter on a profile works for any script', () => {
  assert.equal(initial(' anna'), 'A');
  assert.equal(initial('🪁 Kite'), '🪁');
  assert.equal(initial('  '), '?');
});
