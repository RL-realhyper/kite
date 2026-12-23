import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const processors = { x64: 'amd64', arm64: 'arm64' };

const desktop = {
  helpers: { 'vpn-helper': 'kite-vpn', 'sync-helper': 'kite-sync', 'update-helper': 'kite-update' },
  systems: { linux: 'linux', win: 'windows', mac: 'darwin' },
  settings: () => ({ CGO_ENABLED: '0' }),
};

const compilers = { x64: 'x86_64-linux-android29-clang', arm64: 'aarch64-linux-android29-clang' };

function androidCompiler(processor) {
  const kit = process.env.ANDROID_NDK_HOME ?? process.env.ANDROID_NDK_LATEST_HOME;
  const compiler = kit && join(kit, 'toolchains/llvm/prebuilt/linux-x86_64/bin', compilers[processor]);
  if (!compiler || !existsSync(compiler)) throw new Error('Set ANDROID_NDK_HOME to an Android NDK for Linux.');
  return compiler;
}

const android = {
  helpers: { 'vpn-helper': 'libkitevpn.so', 'sync-helper': 'libkitesync.so', 'update-helper': 'libkiteupdate.so' },
  systems: { android: 'android' },
  settings: (processor) => ({ CGO_ENABLED: '1', CC: androidCompiler(processor) }),
};

const linkerFlags = {
  win: ['-H=windowsgui'],
  android: ['-extldflags=-Wl,-z,max-page-size=16384'],
};

const { helpers, systems, settings } = process.argv[2] === 'android' ? android : desktop;

for (const [source, name] of Object.entries(helpers)) {
  for (const [system, GOOS] of Object.entries(systems)) {
    for (const [processor, GOARCH] of Object.entries(processors)) {
      const folder = join(root, source, 'dist', `${system}-${processor}`);
      mkdirSync(folder, { recursive: true });
      const target = join(folder, system === 'win' ? `${name}.exe` : name);
      const flags = ['-s', '-w', ...(linkerFlags[system] ?? [])].join(' ');
      execFileSync('go', ['build', '-trimpath', '-buildvcs=false', '-mod=readonly', `-ldflags=${flags}`, '-o', target, '.'], {
        cwd: join(root, source),
        stdio: 'inherit',
        env: { ...process.env, ...settings(processor), GOOS, GOARCH, GOTOOLCHAIN: 'auto' },
      });
      console.log(`${name} built for ${system}-${processor}`);
    }
  }
}
