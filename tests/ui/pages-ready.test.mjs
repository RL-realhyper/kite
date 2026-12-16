import assert from 'node:assert/strict';
import test from 'node:test';
import { answerProblem, shapeProblem } from '../../tools/pages-ready.mjs';

const account = 'a'.repeat(32);
const key = 'k'.repeat(40);

test('pasting mistakes are named', () => {
  assert.equal(shapeProblem(key, account), '');
  assert.match(shapeProblem(`${key}\n`, account), /line break/);
  assert.match(shapeProblem(key, ` ${account}`), /line break/);
  assert.match(shapeProblem(key, 'me@example.com'), /32 letters/);
  assert.match(shapeProblem('short', account), /too short/);
});

test('answers from Cloudflare are explained, and never repeat the token', () => {
  assert.match(answerProblem(403, [{ code: 10000, message: 'Authentication error' }]), /Cloudflare Pages · Edit/);
  assert.match(answerProblem(400, [{ code: 6003, message: 'Invalid request headers' }]), /Global API Key/);
  assert.match(answerProblem(404, [{ code: 7003, message: 'Could not route' }]), /account ID/);
  assert.match(answerProblem(500, []), /500/);
});
