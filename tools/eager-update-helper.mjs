import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function buildEagerHelper(target, settings = {}) {
  const folder = join(mkdtempSync(join(tmpdir(), 'kite-helper-')), 'helper');
  cpSync('update-helper', folder, { recursive: true });
  const main = join(folder, 'main.go');
  const code = readFileSync(main, 'utf8');
  const eager = code.replace('list.NewerThan(r.Current)', 'list.NewerThan("0.0.1")').replace('found := offer{Place: place}', 'place.Automatic, place.Password = false, false\n\tfound := offer{Place: place}');
  if (!eager.includes('"0.0.1"') || !eager.includes('place.Automatic, place.Password = false')) throw new Error('The update helper looks different now');
  writeFileSync(main, eager);
  execFileSync('go', ['build', '-trimpath', '-buildvcs=false', '-ldflags=-s -w', '-o', target, '.'], { cwd: folder, stdio: 'inherit', env: { ...process.env, CGO_ENABLED: '0', GOTOOLCHAIN: 'auto', ...settings } });
}
