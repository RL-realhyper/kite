import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicKeyOf, signature } from './sign-releases.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const secret = process.env.KITE_UPDATE_KEY;
if (!secret) {
  console.log('::notice title=Checksums are not signed::KITE_UPDATE_KEY is not available here.');
  process.exit(0);
}
if (publicKeyOf(secret) !== readFileSync(join(root, 'update-helper/release/key.txt'), 'utf8').trim()) {
  console.error('::error title=Wrong signing key::KITE_UPDATE_KEY does not match the key inside Kite.');
  process.exit(1);
}
for (const file of process.argv.slice(2)) writeFileSync(`${file}.sig`, Buffer.from(signature(readFileSync(file), secret), 'base64'));
console.log(`Signed ${process.argv.length - 2} checksum list(s) with Kite's key.`);
