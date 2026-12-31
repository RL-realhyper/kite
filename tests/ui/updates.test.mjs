import assert from 'node:assert/strict';
import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { updateAction, updateText } from '../../chromium-ui/src/lib/update-text.ts';
import { publicKeyOf, signature } from '../../tools/sign-releases.mjs';

const update = (state, problem = '') => ({ state, problem, current: '0.1.0-beta.1', version: '0.1.0-beta.2', percent: 40 });

test('every step of an update has a text and the right button', () => {
  assert.equal(updateAction(update('available')), 'install');
  assert.equal(updateAction(update('available', 'by_hand')), 'download');
  assert.equal(updateAction(update('password', 'not_allowed')), 'install');
  assert.equal(updateAction(update('ready')), 'restart');
  assert.equal(updateAction(update('problem', 'cannot_install_here')), 'download');
  for (const state of ['idle', 'checking', 'current', 'downloading', 'installing', 'problem']) assert.equal(updateAction(update(state)), undefined);
  assert.equal(updateText(update('idle')), '');
  assert.match(updateText(update('downloading')), /0\.1\.0-beta\.2.*40/);
  assert.match(updateText(update('problem', 'bad_signature')), /wasn’t signed by Kite/);
  assert.match(updateText(update('problem', 'helper_problem')), /didn’t work/);
  assert.doesNotMatch(updateText(update('available'), false), /Android/);
  for (const state of ['available', 'installing']) assert.match(updateText(update(state), true), /0\.1\.0-beta\.2.*Android.*open it again/);
});

test('the release list is signed with the key that is inside Kite', () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const secret = privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64');
  const list = Buffer.from('{"version":"0.1.0-beta.2"}');
  assert.equal(verify(null, list, publicKey, Buffer.from(signature(list, secret), 'base64')), true);
  assert.equal(verify(null, Buffer.from('{}'), publicKey, Buffer.from(signature(list, secret), 'base64')), false);
  assert.equal(Buffer.from(publicKeyOf(`${secret}\n`), 'base64').length, 32);
  const shipped = Buffer.from(readFileSync('update-helper/release/key.txt', 'utf8').trim(), 'base64');
  assert.equal(shipped.length, 32);
  createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), shipped]), type: 'spki', format: 'der' });
});
