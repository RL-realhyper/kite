import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const helpers = { 'vpn-helper': 'kite-vpn', 'sync-helper': 'kite-sync', 'update-helper': 'kite-update' };
const systems = { linux: 'linux', win: 'windows', mac: 'darwin' };
const processors = { x64: 'amd64', arm64: 'arm64' };

for (const [source, name] of Object.entries(helpers)) {
  for (const [system, GOOS] of Object.entries(systems)) {
    for (const [processor, GOARCH] of Object.entries(processors)) {
      const folder = join(root, source, 'dist', `${system}-${processor}`);
      mkdirSync(folder, { recursive: true });
      const target = join(folder, system === 'win' ? `${name}.exe` : name);
      const flags = ['-s', '-w', ...(system === 'win' ? ['-H=windowsgui'] : [])].join(' ');
      execFileSync('go', ['build', '-trimpath', '-buildvcs=false', '-mod=readonly', `-ldflags=${flags}`, '-o', target, '.'], {
        cwd: join(root, source),
        stdio: 'inherit',
        env: { ...process.env, GOOS, GOARCH, CGO_ENABLED: '0', GOTOOLCHAIN: 'auto' },
      });
      console.log(`${name} built for ${system}-${processor}`);
    }
  }
}
