import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const HIGHEST_PANEL = 760;
const AROUND_LIST = 230;

test('the list in the downloads panel never depends on the height of the panel itself', () => {
  const code = readFileSync('chromium-ui/src/browser/downloads-bubble.ts', 'utf8');
  const limit = code.match(/:host\(\[framed\]\) ul \{ max-height: (\d+)px; \}/);
  assert.ok(limit, 'the panel inside the real browser needs a fixed limit');
  assert.ok(Number(limit[1]) >= 300 && Number(limit[1]) + AROUND_LIST <= HIGHEST_PANEL);
});
