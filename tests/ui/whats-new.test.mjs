import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changelog } from '../../website/src/data/changelog.ts';
import { changeDays, countKinds, isAndroidOnly, pick } from '../../chromium-ui/src/whats-new/changes.ts';

const release = {
  version: '1', status: 'Released', date: '2026-12-01',
  categories: [
    { id: 'tabs', title: 'Tabs', summary: '', icon: 'tab', days: [
      { date: '2026-12-01', changes: { Added: ['Workspaces on Android: keep sets of tabs.', 'Tabs can be grouped.'] } },
      { date: '2026-12-03', changes: { Fixed: ['A tab no longer closes twice.'] } },
    ] },
    { id: 'design', title: 'Design', summary: '', icon: 'sparkle', days: [{ date: '2026-12-03', changes: { Changed: ['Softer corners.'] } }] },
    { id: 'website', title: 'Website', summary: '', icon: 'globe', days: [{ date: '2026-12-04', changes: { Added: ['A new page.'] } }] },
  ],
};

test('changes are gathered by day, newest first, without the website', () => {
  const days = changeDays(release, false);
  assert.deepEqual(days.map((day) => [day.date, day.changes.length]), [['2026-12-03', 2], ['2026-12-01', 1]]);
});

test('changes for phones only show on phones', () => {
  assert.equal(isAndroidOnly('Android: block an element.'), true);
  assert.equal(isAndroidOnly('The VPN on Android: Kite’s own traffic goes through it.'), true);
  assert.equal(isAndroidOnly('Error pages have Kite’s look, in the browser and in the Android app.'), false);
  assert.equal(isAndroidOnly('Tabs can be grouped.'), false);
  assert.equal(countKinds(changeDays(release, true)).Added, 2);
  assert.equal(countKinds(changeDays(release, false)).Added, 1);
});

test('filters work together', () => {
  const days = changeDays(release, false);
  assert.equal(pick(days, { kind: 'Fixed', area: '', words: '' }).length, 1);
  assert.equal(pick(days, { kind: '', area: 'design', words: 'softer' })[0].changes[0].text, 'Softer corners.');
  assert.equal(pick(days, { kind: 'Fixed', area: 'design', words: '' }).length, 0);
  assert.equal(pick(days, { kind: '', area: '', words: 'tabs grouped' }).length, 1);
});

test('no phone-only change is listed on a computer', () => {
  const texts = changelog.flatMap((release) => changeDays(release, false)).flatMap((day) => day.changes.map((change) => change.text));
  assert.ok(texts.length > 50);
  assert.deepEqual(texts.filter((text) => /^Android|^On Android/.test(text)), []);
});
