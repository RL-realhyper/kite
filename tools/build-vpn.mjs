import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const helper = join(dirname(fileURLToPath(import.meta.url)), '..', 'vpn-helper');
const systems = { linux: 'linux', win: 'windows', mac: 'darwin' };
const processors = { x64: 'amd64', arm64: 'arm64' };

for (const [system, GOOS] of Object.entries(systems)) {
  for (const [processor, GOARCH] of Object.entries(processors)) {
    const folder = join(helper, 'dist', `${system}-${processor}`);
    mkdirSync(folder, { recursive: true });
    const target = join(folder, system === 'win' ? 'kite-vpn.exe' : 'kite-vpn');
    const flags = ['-s', '-w', ...(system === 'win' ? ['-H=windowsgui'] : [])].join(' ');
    execFileSync('go', ['build', '-trimpath', '-buildvcs=false', '-mod=readonly', `-ldflags=${flags}`, '-o', target, '.'], {
      cwd: helper,
      stdio: 'inherit',
      env: { ...process.env, GOOS, GOARCH, CGO_ENABLED: '0', GOTOOLCHAIN: 'auto' },
    });
    console.log(`VPN helper built for ${system}-${processor}`);
  }
}
