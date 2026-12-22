import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const folder = join(homedir(), 'Kite keys');
const keystore = join(folder, 'kite-android.keystore');
const files = { ANDROID_KEYSTORE_B64: join(folder, 'ANDROID_KEYSTORE_B64.txt'), ANDROID_KEYSTORE_PASS: join(folder, 'ANDROID_KEYSTORE_PASS.txt') };

const existing = [keystore, ...Object.values(files)].find(existsSync);
if (existing) {
  console.error(`${existing} already exists. Android only updates an app that keeps the same key, so it is never replaced.`);
  process.exit(1);
}
mkdirSync(folder, { recursive: true });
const password = randomBytes(24).toString('hex');
const env = { ...process.env, KITE_STORE_PASS: password };
const keytool = (...args) => execFileSync('keytool', [...args, '-keystore', keystore, '-storepass:env', 'KITE_STORE_PASS'], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
keytool('-genkeypair', '-storetype', 'PKCS12', '-alias', 'kite', '-keyalg', 'RSA', '-keysize', '4096', '-sigalg', 'SHA256withRSA', '-validity', '10950', '-dname', 'CN=Kite, O=Vane Labs');
writeFileSync(files.ANDROID_KEYSTORE_PASS, password, { mode: 0o600, flag: 'wx' });
writeFileSync(files.ANDROID_KEYSTORE_B64, readFileSync(keystore).toString('base64'), { mode: 0o600, flag: 'wx' });
console.log(/SHA256: ([0-9A-F:]+)/.exec(keytool('-list', '-v', '-alias', 'kite'))[1]);
console.log(`Keep a backup of ${folder} and save the two text files as the GitHub secrets ${Object.keys(files).join(' and ')}.`);
