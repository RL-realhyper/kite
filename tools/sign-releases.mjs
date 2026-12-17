import { createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function signature(content, secret) {
  return sign(null, content, createPrivateKey({ key: Buffer.from(secret.trim(), 'base64'), type: 'pkcs8', format: 'der' })).toString('base64');
}

export function publicKeyOf(secret) {
  const key = createPublicKey(createPrivateKey({ key: Buffer.from(secret.trim(), 'base64'), type: 'pkcs8', format: 'der' }));
  return key.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64');
}

function main() {
  const secret = process.env.KITE_UPDATE_KEY;
  if (!secret) {
    console.log('::notice title=Updates are not signed::Save KITE_UPDATE_KEY as a secret so Kite can update itself.');
    return;
  }
  if (publicKeyOf(secret) !== readFileSync(join(root, 'update-helper/release/key.txt'), 'utf8').trim()) {
    console.error('::error title=Wrong update key::KITE_UPDATE_KEY does not match the key inside Kite.');
    process.exit(1);
  }
  for (const name of ['releases.json', 'nightly.json']) {
    const file = join(root, 'website/public', name);
    if (existsSync(file)) writeFileSync(`${file}.sig`, `${signature(readFileSync(file), secret)}\n`);
  }
  console.log('Signed the release lists.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
