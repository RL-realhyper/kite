import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const secret = join(homedir(), 'Kite keys', 'KITE_UPDATE_KEY.txt');

if (existsSync(secret)) {
  console.error(`${secret} already exists. Kite only accepts updates signed with that key, so it is never replaced.`);
  process.exit(1);
}
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
mkdirSync(dirname(secret), { recursive: true });
writeFileSync(secret, privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'), { mode: 0o600, flag: 'wx' });
writeFileSync(join(root, 'update-helper/release/key.txt'), `${publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64')}\n`);
console.log(`The private key is in ${secret}. Keep a backup and save it as the GitHub secret KITE_UPDATE_KEY.`);
