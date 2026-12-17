import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const CHANNELS = ['beta', 'nightly', 'stable'];
const root = process.cwd();
const kite = join(root, 'kite');
const target = process.argv[2];
const channel = process.env.KITE_CHANNEL ?? 'beta';

function fail(title, message) {
  console.log(`::error title=${title}::${message}`);
  process.exit(1);
}

function insertAfter(path, anchor, addition) {
  const text = readFileSync(path, 'utf8');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const wanted = anchor.replace(/\n/g, eol);
  if (text.includes(addition.replace(/\n/g, eol))) return;
  const count = text.split(wanted).length - 1;
  if (count !== 1) fail('Kite overlay', `expected the anchor exactly once in ${path}, found ${count}`);
  writeFileSync(path, text.replace(wanted, wanted + eol + addition.replace(/\n/g, eol)));
}

function checkVersion() {
  const upstream = readFileSync(join(root, 'ungoogled-chromium', 'chromium_version.txt'), 'utf8').trim();
  const pinned = process.env.CHROMIUM_VERSION;
  if (!pinned) fail('Kite overlay', 'CHROMIUM_VERSION is not set');
  if (upstream !== pinned) {
    fail('Chromium version mismatch', `Kite pins ${pinned} for ${target} but the engine checkout is ${upstream}. Update the pin and the upstream commit together.`);
  }
  return upstream;
}

function addKitePatches() {
  const source = join(kite, 'patches');
  const patches = existsSync(source) ? readdirSync(source).filter((name) => name.endsWith('.patch')).sort() : [];
  if (patches.length === 0) return 0;
  const destination = join(root, 'patches', 'kite');
  mkdirSync(destination, { recursive: true });
  const series = join(root, 'patches', 'series');
  let lines = readFileSync(series, 'utf8').replace(/\s*$/, '\n');
  for (const name of patches) {
    copyFileSync(join(source, name), join(destination, name));
    lines += `kite/${name}\n`;
  }
  writeFileSync(series, lines);
  return patches.length;
}

function replaceOnce(path, from, to) {
  const text = readFileSync(path, 'utf8');
  if (text.includes(to)) return;
  const count = text.split(from).length - 1;
  if (count !== 1) fail('Kite overlay', `expected the text exactly once in ${path}, found ${count}`);
  writeFileSync(path, text.replace(from, to));
}

function overlayWindows() {
  replaceOnce(
    join(root, 'build.py'),
    'timeout=4.5*60*60)',
    "timeout=max(1800, float(os.environ['KITE_DEADLINE']) - time.time()) if os.environ.get('KITE_DEADLINE') else 4.5*60*60)",
  );
  replaceOnce(
    join(root, 'build.py'),
    '    # Check if rust-toolchain folder has been populated',
    "    if os.environ.get('KITE_ONLY_SOURCE'): return\n    # Check if rust-toolchain folder has been populated",
  );
  insertAfter(
    join(root, 'build.py'),
    `        domain_substitution.apply_substitution(
            _ROOT_DIR / 'ungoogled-chromium' / 'domain_regex.list',
            domain_substitution_list,
            source_tree,
            None
        )`,
    `        subprocess.run([sys.executable, str(_ROOT_DIR / 'kite' / 'engine' / 'brand.py'), str(source_tree), str(_ROOT_DIR / 'kite'), (_ROOT_DIR / '.kite-channel').read_text(encoding=ENCODING).strip(), 'windows'], check=True)`,
  );
}

function overlayMacos() {
  const scripts = join(root, '.github', 'scripts');
  insertAfter(
    join(scripts, 'github_fetch_resources.sh'),
    'python3 "$_main_repo/utils/domain_substitution.py" apply -r "$_main_repo/domain_regex.list" -f "$_main_repo/domain_substitution.list" "$_src_dir"',
    'python3 "$_root_dir/kite/engine/brand.py" "$_src_dir" "$_root_dir/kite" "$(cat "$_root_dir/.kite-channel")" macos',
  );
  for (const [ours, theirs] of [['prepare-artifacts.sh', 'github_prepare_artifacts.sh'], ['pack-source.sh', 'github_pack_resources.sh']]) {
    const path = join(scripts, theirs);
    copyFileSync(join(kite, 'engine', 'macos', ours), path);
    chmodSync(path, 0o755);
  }
}

if (!CHANNELS.includes(channel)) fail('Unknown channel', `KITE_CHANNEL must be beta, nightly or stable, got '${channel}'`);
if (target !== 'windows' && target !== 'macos') fail('Kite overlay', `unknown target '${target}'`);
const version = checkVersion();
writeFileSync(join(root, '.kite-channel'), `${channel}\n`);
const patchCount = addKitePatches();
if (target === 'windows') overlayWindows();
else overlayMacos();
console.log(`Kite ${channel} for ${target} on Chromium ${version} with ${patchCount} Kite patch(es)`);
