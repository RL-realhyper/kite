import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pinnedChromium = readFileSync(join(root, 'CHROMIUM_VERSION'), 'utf8').trim();

const PLATFORMS = {
  linux: {
    title: 'Linux',
    repo: 'ungoogled-software/ungoogled-chromium-portablelinux',
    ref: 'ce17c04d895ea10bec896f9bad096842bae99fce',
    chromium: pinnedChromium,
    arches: ['x86_64', 'aarch64'],
    parts: 10,
  },
  windows: {
    title: 'Windows',
    repo: 'ungoogled-software/ungoogled-chromium-windows',
    ref: '605b889833622c8886334b148c7719ddaef1b856',
    chromium: pinnedChromium,
    arches: ['x64', 'arm64'],
    parts: 16,
  },
  macos: {
    title: 'macOS',
    repo: 'ungoogled-software/ungoogled-chromium-macos',
    ref: '536d0335662e802bbca3efe6a2809f938a6925fb',
    chromium: pinnedChromium,
    arches: ['arm64', 'x86_64'],
    parts: 24,
    runner: 'macos-26',
  },
  android: {
    title: 'Android',
    repo: 'ungoogled-software/ungoogled-chromium',
    ref: `${pinnedChromium}-1`,
    chromium: pinnedChromium,
    arches: ['arm64', 'x64'],
    parts: 8,
  },
};

const CHANNELS = {
  stable: { title: 'Kite', product: 'Kite' },
  nightly: { title: 'Nightly', product: 'Kite Nightly' },
};

const two = (n) => String(n).padStart(2, '0');
const ARCH_NAMES = { x86_64: 'x64', aarch64: 'arm64' };
export const archName = (arch) => ARCH_NAMES[arch] ?? arch;

function triggers(channel, os, arch) {
  if (channel === 'nightly') return '  workflow_dispatch:\n  schedule:\n    - cron: "0 3 * * *"';
  return `  workflow_dispatch:\n    inputs:\n      from:\n        description: Build to carry on from\n        required: false\n  push:\n    branches: [main]\n    paths:\n      - engine/rebuild/${os}-${archName(arch)}.txt`;
}

const checkoutKite = `      - name: Checkout
        uses: actions/checkout@v4
        with:
          path: kite
          persist-credentials: false`;

function checkoutEngine(submodules) {
  return `      - name: Checkout build scripts
        uses: actions/checkout@v4
        with:
          repository: \${{ env.UPSTREAM_REPO }}
          ref: \${{ env.UPSTREAM_REF }}
          submodules: ${submodules}
          persist-credentials: false
${checkoutKite}`;
}

const failureReport = (title) => `      - name: Show errors
        if: \${{ failure() }}
        run: |
          if [ -f "\${RUNNER_TEMP}/engine.log" ]; then
            causes="$(tr '\\r' '\\n' < "\${RUNNER_TEMP}/engine.log" | grep -vE '^\\[[0-9,]+/' | grep -E -A5 'FAILED: |error: |Error: |rror:$|Killed|No space left|out of memory' | awk '!seen[$0]++' | cut -c1-300 | head -n 45 | sed -e 's/%/%25/g' | awk '{printf "%s%%0A", $0}' | cut -c1-3600 || true)"
            [ -z "\${causes}" ] || echo "::error title=${title}, first errors::\${causes}"
            body="$( { tr '\\r' '\\n' < "\${RUNNER_TEMP}/engine.log" | grep -v -e '^[[:space:]]*$' -e 'Skipping non-existent path' | tail -n 25; echo "Last stage: $(grep '^== Kite: ' "\${RUNNER_TEMP}/engine.log" | tail -1)"; echo "Free disk: $(df -h . | tail -1)"; } | cut -c1-300 | sed -e 's/%/%25/g' | awk '{printf "%s%%0A", $0}')"
            echo "::error title=${title} failed (last lines)::\${body}"
          fi`;

function changesJob(os) {
  return `  changes:
    name: Anything new?
    runs-on: ubuntu-latest
    timeout-minutes: 5
    permissions:
      actions: read
      contents: write
    outputs:
      build: \${{ steps.check.outputs.build }}
    steps:
      - name: Compare with last nightly
        id: check
        env:
          GH_TOKEN: \${{ github.token }}
        run: |
          last="$(gh release view "nightly-${os}" --json targetCommitish --jq .targetCommitish -R "\${GITHUB_REPOSITORY}" 2>/dev/null || true)"
          if [ "\${GITHUB_EVENT_NAME}" != workflow_dispatch ] && [ "\${last}" = "\${GITHUB_SHA}" ]; then
            echo "::notice title=No new code::Kite Nightly for ${PLATFORMS[os].title} is already built from \${GITHUB_SHA::7}."
            echo "build=false" >> "$GITHUB_OUTPUT"
          elif [ "\${GITHUB_EVENT_NAME}" = schedule ] && [ "$(gh api "repos/\${GITHUB_REPOSITORY}/actions/runs?status=in_progress&per_page=100" --jq '[.workflow_runs[] | select(.name | startswith("Kite"))] | length')" -gt 0 ]; then
            echo "::notice title=The release comes first::Kite is being built, so this Nightly waits for another night."
            echo "build=false" >> "$GITHUB_OUTPUT"
          else
            echo "build=true" >> "$GITHUB_OUTPUT"
          fi

`;
}

const setupMacGo = `      - name: Install Go
        run: brew install go
`;

const checkMacGo = `      - name: Use local Go
        run: |
          shopt -s nullglob
          links=(build/src/third_party/dawn/tools/golang/*/bin)
          [ "\${#links[@]}" -gt 0 ] || { echo "::error title=No place for Go::The engine source has no folder for its Go tool."; exit 1; }
          for folder in "\${links[@]}"; do
            ln -sfn "$(command -v go)" "\${folder}/go"
            "\${folder}/go" version
          done`;

const buildPages = `      - uses: actions/setup-node@v4
        with:
          node-version: '22'
      - name: Build pages
        working-directory: kite
        run: |
          npm ci --no-audit --no-fund
          npm run ui:build
          npm run helpers:build
`;

function firstJobGate(gated) {
  return gated ? `    needs: changes\n    if: needs.changes.outputs.build == 'true'\n` : '';
}

const readEarlier = (os, arch) => `      - name: Look for older build
        id: earlier
        env:
          FROM: \${{ inputs.from }}
        run: |
          line="\${FROM:-$(tail -n 1 kite/engine/rebuild/${os}-${archName(arch)}.txt)}"
          echo "run=$(grep -oE 'continue [0-9]+' <<< "\${line}" | cut -d ' ' -f 2)" >> "$GITHUB_OUTPUT"
          echo "small=$(grep -o 'small fix' <<< "\${line}")" >> "$GITHUB_OUTPUT"
`;

const ifEarlier = "        if: ${{ steps.earlier.outputs.run != '' }}\n";
const ifCompared = "        if: ${{ steps.earlier.outputs.run != '' && steps.earlier.outputs.small == '' }}\n";
const ifNew = "        if: ${{ steps.earlier.outputs.small == '' }}\n";
const ifSmall = "        if: ${{ steps.earlier.outputs.small != '' }}\n";

const only = (condition, steps) => steps.replace(/^( {6}- .*\n)/gm, `$1${condition}`);

const fromEarlier = (name, path, run = 'steps.earlier.outputs.run') => `        uses: actions/download-artifact@v4
        with:
          name: ${name}
          path: ${path}
          run-id: \${{ ${run} }}
          github-token: \${{ github.token }}
`;

const LINUX_RUNNERS = { x86_64: 'ubuntu-latest', aarch64: 'ubuntu-24.04-arm' };

function linuxJobs(arch, gated, alone) {
  const { parts } = PLATFORMS.linux;
  const runner = LINUX_RUNNERS[arch];
  const id = (name) => `linux_${arch}_${name}`;
  const label = arch === 'x86_64' ? 'x64' : 'Arm64';
  const env = `    env:
      ARCH: ${arch === 'aarch64' ? 'arm64' : arch}
`;
  const checkout = `${checkoutEngine('true')}
      - name: Apply Kite
        run: bash kite/engine/linux/overlay.sh`;
  const reuse = (name, path) => `      - name: Download ${name}
${ifSmall}${fromEarlier(`${name}-\${{ env.ARCH }}`, `reused/${name}`)}      - name: Reuse ${name}
${ifSmall}        uses: actions/upload-artifact@v4
        with:
          name: ${name}-\${{ env.ARCH }}
          path: reused/${name}/${path}
          if-no-files-found: error
          compression-level: 0
          retention-days: 10
`;
  const reuseTree = reuse('docker-image', '*.tar') + reuse('build-cache', '*.tar.zst');
  let jobs = `  ${id('prepare')}:
    name: Linux ${label}, source
    runs-on: ${runner}
${env}    timeout-minutes: 300
${firstJobGate(gated)}    steps:
${checkout}
${alone ? readEarlier('linux', arch) + reuseTree : ''}${only(alone ? ifNew : '', `${buildPages}      - uses: docker/setup-buildx-action@v3
        with:
          driver-opts: image=mirror.gcr.io/moby/buildkit:buildx-stable-1
          buildkitd-config-inline: |
            [registry."docker.io"]
              mirrors = ["mirror.gcr.io"]
      - name: Docker image
        uses: docker/build-push-action@v5
        with:
          context: ./docker
          file: ./docker/build.Dockerfile
          tags: chromium-builder:trixie-slim
          outputs: type=docker,dest=/tmp/chromium-builder.tar
          cache-from: type=gha
          cache-to: type=gha,mode=max
      - name: Upload Docker image
        uses: actions/upload-artifact@v4
        with:
          name: docker-image-\${{ env.ARCH }}
          path: /tmp/chromium-builder.tar
          retention-days: 3
      - name: Prepare source
        uses: ./kite/.github/actions/engine-linux
        with:
          prepare-only: "true"
${alone ? `          earlier: \${{ steps.earlier.outputs.run }}
` : ''}`)}`;
  for (let part = 1; part <= parts; part++) {
    const previous = part === 1 ? id('prepare') : id(`build_${two(part - 1)}`);
    const last = part === parts;
    jobs += `
  ${id(`build_${two(part)}`)}:
    name: Linux ${label}, part ${part} of ${parts}
    runs-on: ${runner}
${env}    timeout-minutes: 360
    needs: ${previous}
${part === 1 ? '' : `    if: needs.${previous}.outputs.status == 'running'\n`}${last ? '' : `    outputs:\n      status: \${{ steps.build.outputs.status }}\n`}    steps:
${checkout}
      - name: Compile
        id: build
        uses: ./kite/.github/actions/engine-linux
${last ? '        with:\n          final: "true"\n' : ''}`;
  }
  const lastId = id(`build_${two(parts)}`);
  const prepareId = id('prepare');
  jobs += `
  ${id('package')}:
    name: Linux ${label}, package
    runs-on: ${runner}
${env}    timeout-minutes: 120
    needs: [${prepareId}, ${lastId}]
    if: \${{ !cancelled() && !failure() && needs.${prepareId}.result == 'success' && contains(fromJSON('["success", "skipped"]'), needs.${lastId}.result) }}
    steps:
${checkout}
      - uses: docker/setup-buildx-action@v3
        with:
          driver-opts: image=mirror.gcr.io/moby/buildkit:buildx-stable-1
          buildkitd-config-inline: |
            [registry."docker.io"]
              mirrors = ["mirror.gcr.io"]
      - name: Download build
        uses: actions/download-artifact@v4
        with:
          name: build-cache-\${{ env.ARCH }}
          path: .github/cache/
      - name: Unpack build
        run: bash ./.github/scripts/import-cache.sh
      - name: Check build
        run: |
          test -x build/src/out/Default/chrome || { echo "::error title=No browser binary::The compile parts ended without producing chrome. The build needs more than ${parts} parts or a part failed."; exit 1; }
      - name: Package
        run: bash kite/engine/linux/package-ci.sh 2>&1 | tee "\${RUNNER_TEMP}/engine.log"
${failureReport('Packaging')}
      - name: Upload packages
        uses: actions/upload-artifact@v4
        with:
          name: linux-raw-\${{ env.ARCH }}
          path: |
            build/release/*.AppImage
            build/release/*.tar.xz
          if-no-files-found: error
          compression-level: 0
          retention-days: 14
`;
  return { jobs, end: id('package') };
}

function windowsChain(arch, gated, alone) {
  const { parts } = PLATFORMS.windows;
  const label = `Windows ${arch}`;
  const flag = arch === 'arm64' ? ' --arm' : '';
  const swap = `windows_${arch}_swap`;
  const worthSaving = "steps.build.outputs.status == 'running' || (failure() && steps.build.conclusion == 'failure') || steps.build.outputs.keep == 'yes'";
  let jobs = alone ? `
  ${swap}:
    name: ${label}, source
    runs-on: windows-2022
    timeout-minutes: 240
    outputs:
      run: \${{ steps.earlier.outputs.run }}
    steps:
${checkoutEngine('recursive')}
${readEarlier('windows', arch)}      - name: Small fix
${ifSmall}        run: |
          mkdir -p C:/ungoogled-chromium-windows
          python kite/engine/reuse/small_fix.py C:/ungoogled-chromium-windows/changes.zip
      - name: Apply Kite
${ifCompared}        run: node kite/engine/overlay.mjs windows
${only(ifCompared, buildPages)}      - name: Setup
${ifCompared}        uses: ./.github/actions/prepare
        with:
          python-version: "3.12"
      - name: Prepare new source
${ifCompared}        working-directory: C:/ungoogled-chromium-windows
        run: |
          python -m pip install --quiet httplib2==0.22.0 clang==21.1.7
          KITE_ONLY_SOURCE=1 python -u build.py --ci${flag} 2>&1 | tee "\${RUNNER_TEMP}/engine.log"
          exit "\${PIPESTATUS[0]}"
      - name: Download older build
${ifCompared}${fromEarlier(`windows-build-${arch}`, 'C:/ungoogled-chromium-windows/earlier')}      - name: Diff source
${ifCompared}        run: python C:/ungoogled-chromium-windows/kite/engine/reuse/collect.py C:/ungoogled-chromium-windows/build/src C:/ungoogled-chromium-windows/earlier/artifacts.zip C:/ungoogled-chromium-windows/changes.zip
${failureReport(`${label} changes`)}
      - name: Upload changes
${ifEarlier}        uses: actions/upload-artifact@v4
        with:
          name: windows-changes-${arch}
          path: C:/ungoogled-chromium-windows/changes.zip
          compression-level: 0
          retention-days: 3
` : '';
  for (let part = 1; part <= parts; part++) {
    const id = `windows_${arch}_${two(part)}`;
    const previous = `windows_${arch}_${two(part - 1)}`;
    const last = part === parts;
    const head = part === 1 ? (alone ? `    needs: ${swap}\n` : firstJobGate(gated)) : `    needs: ${previous}\n    if: needs.${previous}.outputs.status == 'running'\n`;
    const ifSwapped = `        if: \${{ needs.${swap}.outputs.run != '' }}\n`;
    const takeOver = alone ? `      - name: Download older build
${ifSwapped}${fromEarlier(`windows-build-${arch}`, 'C:/ungoogled-chromium-windows/build', `needs.${swap}.outputs.run`)}      - name: Download changes
${ifSwapped}        uses: actions/download-artifact@v4
        with:
          name: windows-changes-${arch}
          path: C:/ungoogled-chromium-windows
      - name: Apply changes
${ifSwapped}        working-directory: C:/ungoogled-chromium-windows/build
        run: |
          df -h . | tail -1
          if ! 7z x artifacts.zip -y -bso0 -bsp0 2> problem.txt; then
            echo "::error title=The earlier build tree did not unpack::$(tail -c 600 problem.txt | tr '\\r\\n' '  ') $(df -h . | tail -1)"
            exit 1
          fi
          rm artifacts.zip
          python ../kite/engine/reuse/apply.py src ../changes.zip
` : '';
    const resume = part === 1 ? takeOver : `      - name: Download build
        uses: actions/download-artifact@v4
        with:
          name: windows-build-${arch}
          path: C:/ungoogled-chromium-windows/build
      - name: Unpack build
        working-directory: C:/ungoogled-chromium-windows/build
        run: |
          7z x artifacts.zip -y > /dev/null
          rm artifacts.zip
`;
    jobs += `
  ${id}:
    name: ${label}, part ${part} of ${parts}
    runs-on: windows-2022
    timeout-minutes: 360
${head}${last ? '' : `    outputs:\n      status: \${{ steps.build.outputs.status }}\n`}    steps:
      - name: Start timer
        run: date +%s > "\${RUNNER_TEMP}/job_start"
${checkoutEngine('recursive')}
      - name: Apply Kite
        run: node kite/engine/overlay.mjs windows
${part === 1 ? buildPages : ''}      - name: Setup
        uses: ./.github/actions/prepare
        with:
          python-version: "3.12"
${resume}      - name: Compile
        id: build
        working-directory: C:/ungoogled-chromium-windows
        run: |
          python -m pip install --quiet httplib2==0.22.0 clang==21.1.7
          export KITE_DEADLINE=$(( $(cat "\${RUNNER_TEMP}/job_start") + 360 * 60 - 85 * 60 ))
          echo "Compiling until $(date -u -d "@\${KITE_DEADLINE}" +%H:%M) UTC in this part"
          /usr/bin/find build/src/third_party/win_build_output -type f -empty -delete || true
          set +e
          python -u build.py --ci -j 4${flag} 2>&1 | tee "\${RUNNER_TEMP}/engine.log"
          code=\${PIPESTATUS[0]}
          set -e
          progress="$(grep -o '\\[[0-9]*/[0-9]*\\]' "\${RUNNER_TEMP}/engine.log" | tail -1 || true)"
          if [ "\${code}" -eq 0 ]; then
            echo "status=completed" >> "$GITHUB_OUTPUT"
            if tail -n 1 "\${GITHUB_WORKSPACE}/kite/engine/rebuild/windows-${archName(arch)}.txt" | grep -q 'keep'; then echo "keep=yes" >> "$GITHUB_OUTPUT"; fi
            echo "::notice title=${label} compiled::The browser and installer are built \${progress}"
          elif [ "\${code}" -eq 124 ]; then
${last ? `            echo "::error title=${label} needs more parts::Still compiling after ${parts} parts \${progress}."
            exit 1` : `            echo "status=running" >> "$GITHUB_OUTPUT"
            echo "::notice title=${label} progress::Compiled \${progress:-nothing yet} in part ${part}. Free disk: $(df -h . | tail -1 | awk '{print $4}')"`}
          else
            exit "\${code}"
          fi
${failureReport(`${label} part ${part}`)}
      - name: Upload installer and zip
        if: \${{ ${last ? "success()" : "steps.build.outputs.status == 'completed'"} }}
        uses: actions/upload-artifact@v4
        with:
          name: windows-raw-${arch}
          path: |
            C:/ungoogled-chromium-windows/build/ungoogled-chromium_*.exe
            C:/ungoogled-chromium-windows/build/ungoogled-chromium_*.zip
          if-no-files-found: error
          compression-level: 0
          retention-days: 14
${last ? '' : `      - name: Pack build
        if: \${{ ${worthSaving} }}
        run: |
          set +e
          7z a -tzip C:/ungoogled-chromium-windows/artifacts.zip C:/ungoogled-chromium-windows/build/src -mx=3 -mtc=on > "\${RUNNER_TEMP}/7z.log" 2>&1
          code=$?
          set -e
          grep -iE "warning|cannot|error" "\${RUNNER_TEMP}/7z.log" | head -20 || true
          echo "Archive: $(du -h C:/ungoogled-chromium-windows/artifacts.zip | cut -f1). Free disk: $(df -h . | tail -1 | awk '{print $4}')"
          if [ "\${code}" -gt 1 ]; then
            tail -20 "\${RUNNER_TEMP}/7z.log"
            rm -f C:/ungoogled-chromium-windows/artifacts.zip*
            if [ "\${{ steps.build.outputs.status }}" != running ]; then echo "::warning title=No copy for later::7-Zip stopped with code \${code}."; exit 0; fi
            echo "::error title=Could not save the build tree::7-Zip stopped with code \${code}."
            exit "\${code}"
          fi
      - name: Upload build
        if: \${{ ${worthSaving} }}
        uses: actions/upload-artifact@v4
        with:
          name: windows-build-${arch}
          path: C:/ungoogled-chromium-windows/artifacts.zip
          overwrite: true
          compression-level: 0
          retention-days: 10
`}`;
  }
  return { jobs, end: `windows_${arch}_${two(parts)}` };
}

function macSetup() {
  return `      - name: Start timer
        run: date +%s > ./epoch_job_start.txt
      - name: Free disk space
        run: sudo rm -rf "$ANDROID_HOME"
      - name: Copy build scripts
        run: cp -va ./.github/scripts/ ./
      - name: Xcode
        run: ./github_prepare_xcode.sh
      - name: Disable Spotlight
        run: sudo mdutil -a -i off`;
}

function macChain(arch, gated, alone) {
  const { parts, runner } = PLATFORMS.macos;
  const label = `macOS ${arch}`;
  const source = `macos_${arch}_source`;
  const checkout = `${checkoutEngine('true')}
      - name: Apply Kite
        run: node kite/engine/overlay.mjs macos`;
  const look = `macos_${arch}_look`;
  const ifWhole = alone ? `        if: \${{ needs.${look}.outputs.small == '' }}\n` : '';
  const lookJob = alone ? `
  ${look}:
    name: ${label}, look
    runs-on: ubuntu-latest
    timeout-minutes: 5
    outputs:
      small: \${{ steps.earlier.outputs.small }}
    steps:
${checkoutKite}
${readEarlier('macos', arch)}` : '';
  let jobs = `${lookJob}
  ${source}:
    name: ${label}, source
    runs-on: ${alone ? `\${{ needs.${look}.outputs.small != '' && 'ubuntu-latest' || '${runner}' }}` : runner}
    timeout-minutes: 360
${alone ? `    needs: ${look}\n` : firstJobGate(gated)}    steps:
${only(ifWhole, `${checkout}
${setupMacGo}${buildPages}${macSetup()}
      - uses: actions/setup-python@v5
        with:
          python-version: "3.13"
      - name: Toolchain
        run: ./github_setup_env_toolchain.sh ${arch} 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
      - name: Prepare source
        run: ./github_fetch_resources.sh ${arch} 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
      - name: Pack source
        run: ./github_pack_resources.sh 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
`)}${failureReport(`${label} source`)}
      - name: Upload source
${ifWhole}        uses: actions/upload-artifact@v4
        with:
          name: macos-source-${arch}
          path: upload_build_resources/
          compression-level: 0
          retention-days: 3
`;
  for (let part = 1; part <= parts; part++) {
    const id = `macos_${arch}_${two(part)}`;
    const previous = part === 1 ? source : `macos_${arch}_${two(part - 1)}`;
    const last = part === parts;
    const condition = part === 1 ? '' : `    if: needs.${previous}.outputs.status == 'running'\n`;
    const start = part === 1
      ? `      - name: Toolchain
        run: ./github_setup_env_toolchain.sh ${arch} 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
${alone ? readEarlier('macos', arch) : ''}      - name: Download source
${alone ? ifNew : ''}        uses: actions/download-artifact@v4
        with:
          name: macos-source-${arch}
      - name: Unpack source
${alone ? ifNew : ''}        run: ./github_unpack_resources.sh 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
${alone ? `      - name: Move new source
${ifCompared}        run: |
          mv build/src fresh
          rm -rf build
      - name: Download older build
${ifEarlier}${fromEarlier(`macos-build-${arch}`, '.')}      - name: Apply changes
${ifCompared}        run: |
          {
            ./github_unpack_archive.sh &&
            python3 kite/engine/reuse/swap.py fresh build/src
          } 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
          rm -rf fresh
      - name: Small fix
${ifSmall}        run: |
          {
            ./github_unpack_archive.sh &&
            python3 kite/engine/reuse/small_fix.py build/src
          } 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
` : ''}      - name: Configure
${alone ? "        if: ${{ steps.earlier.outputs.run == '' }}\n" : ''}        run: ./github_before_build.sh ${arch} 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"`
      : `      - name: Download build
        uses: actions/download-artifact@v4
        with:
          name: macos-build-${arch}
      - name: Toolchain
        run: ./github_setup_env_toolchain.sh ${arch} 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
      - name: Unpack build
        run: ./github_unpack_archive.sh 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"`;
    jobs += `
  ${id}:
    name: ${label}, part ${part} of ${parts}
    runs-on: ${runner}
    timeout-minutes: 360
    needs: ${previous}
${condition}${last ? '' : `    outputs:\n      status: \${{ steps.build.outputs.status }}\n`}    steps:
${checkout}
${macSetup()}
${start}
${checkMacGo}
      - name: Compile
        id: build
        run: |
${alone ? `          if tail -n 1 kite/engine/rebuild/macos-${archName(arch)}.txt | grep -q 'continue '; then
            sed -i '' 's/ninja -C/ninja -k 0 -C/' github_build.sh
            grep -q 'ninja -k 0 -C' github_build.sh
          fi
` : ''}          ./github_build.sh ${arch} 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
      - name: Progress
        run: |
          progress="$(grep -o '\\[[0-9]*/[0-9]*\\]' "\${RUNNER_TEMP}/engine.log" | tail -1 || true)"
          echo "::notice title=${label} progress::Compiled \${progress:-nothing yet} in part ${part}. Free disk: $(df -h . | tail -1 | awk '{print $4}')"
${last ? `      - name: Check build
        run: |
          test -f "build_finished_${arch}.log" || { echo "::error title=${label} needs more parts::Still compiling after ${parts} parts."; exit 1; }
` : ''}      - name: Package
        id: package
        run: |
          ./github_prepare_artifacts.sh ${arch} 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
          [ ! -d upload_part_build ] || echo "saved=yes" >> "$GITHUB_OUTPUT"
${failureReport(`${label} part ${part}`)}
${last ? '' : `      - name: Upload build
        if: \${{ steps.package.outputs.saved == 'yes' }}
        uses: actions/upload-artifact@v4
        with:
          name: macos-build-${arch}
          path: upload_part_build/
          overwrite: true
          compression-level: 0
          retention-days: 10
`}      - name: Upload dmg
        if: \${{ steps.build.outputs.status == 'finished' }}
        uses: actions/upload-artifact@v4
        with:
          name: macos-raw-${arch}
          path: release_asset/*.dmg
          if-no-files-found: error
          compression-level: 0
          retention-days: 14
`;
  }
  return { jobs, end: `macos_${arch}_${two(parts)}` };
}

function publishStep(channel, os) {
  const title = PLATFORMS[os].title;
  if (channel === 'nightly') {
    return `      - name: Update nightly draft
        env:
          GH_TOKEN: \${{ github.token }}
          VERSION: \${{ steps.meta.outputs.version }}
          KITE_UPDATE_KEY: \${{ secrets.KITE_UPDATE_KEY }}
        run: |
          node kite/tools/sign-checksums.mjs release/SHA256SUMS-${os}
          tag="nightly-${os}"
          notes="Kite Nightly \${VERSION} for ${title}, built automatically from \${GITHUB_SHA::7} on Chromium \${CHROMIUM_VERSION}. Nightly builds come straight from the newest code and nobody tests them by hand, so expect bugs. Nightly installs next to Kite with its own icon and profile. Check them with SHA256SUMS-${os}, which is signed with Kite's key, and gh attestation verify."
          if gh release view "\${tag}" -R "\${GITHUB_REPOSITORY}" >/dev/null 2>&1; then
            gh release delete "\${tag}" --cleanup-tag --yes -R "\${GITHUB_REPOSITORY}"
          fi
          save() { gh release create "\${tag}" release/* --draft --prerelease --title "Kite Nightly \${VERSION} for ${title}" --notes "\${notes}" -R "\${GITHUB_REPOSITORY}" "$@" 2> problem.txt; }
          if ! save --target "\${GITHUB_SHA}"; then
            echo "::warning title=Release with the exact commit failed::$(tail -c 600 problem.txt | tr '\\n' ' ')"
            gh release delete "\${tag}" --cleanup-tag --yes -R "\${GITHUB_REPOSITORY}" 2>/dev/null || true
            save || { echo "::error title=Nightly not saved::$(tail -c 900 problem.txt | tr '\\n' ' ')"; exit 1; }
          fi
          echo "::notice title=Kite Nightly for ${title} is ready::\${VERSION} is in the \${tag} draft. Only people with access to the repository can see it."`;
  }
  return `      - name: Upload to draft release
        env:
          GH_TOKEN: \${{ github.token }}
          VERSION: \${{ steps.meta.outputs.version }}
          KITE_UPDATE_KEY: \${{ secrets.KITE_UPDATE_KEY }}
        run: |
          tag="v\${VERSION}"
          if [ "$(gh release view "\${tag}" --json isDraft --jq .isDraft -R "\${GITHUB_REPOSITORY}" 2>/dev/null)" = false ]; then
            echo "::error title=Already public::\${tag} is public, so nothing in it was changed."
            exit 1
          fi
          sums="SHA256SUMS-${os}"
          if gh release download "\${tag}" --pattern "\${sums}" --dir earlier -R "\${GITHUB_REPOSITORY}" 2>/dev/null; then
            awk 'FNR == NR { seen[$2] = 1; print; next } !($2 in seen)' "release/\${sums}" "earlier/\${sums}" > all-sums.txt
            mv all-sums.txt "release/\${sums}"
          fi
          node kite/tools/sign-checksums.mjs "release/\${sums}"
          notes="Kite \${VERSION}. Files are added here as each platform's build finishes. Check them with the SHA256SUMS files, which are signed with Kite's key, and gh attestation verify."
          for attempt in 1 2 3 4 5; do
            if gh release view "\${tag}" -R "\${GITHUB_REPOSITORY}" >/dev/null 2>&1; then
              gh release upload "\${tag}" release/* --clobber -R "\${GITHUB_REPOSITORY}" && break
            elif gh release create "\${tag}" release/* --draft --title "Kite \${VERSION}" --notes "\${notes} Built from \${GITHUB_SHA::7}." -R "\${GITHUB_REPOSITORY}" 2> problem.txt; then
              break
            else
              echo "::warning title=Draft release, attempt \${attempt}::$(tail -c 600 problem.txt | tr '\\n' ' ')"
            fi
            [ "\${attempt}" -lt 5 ] || { echo "::error title=Release upload failed::Could not add the ${title} files to \${tag}."; exit 1; }
            sleep 20
          done
          echo "::notice title=${title} files added to the draft::\${tag} has the ${title} files. Publish it from the Releases page after testing."`;
}

function androidChain(arch, gated, alone) {
  const { parts } = PLATFORMS.android;
  const label = `Android ${arch}`;
  const env = `    env:\n      ARCH: ${arch}\n`;
  const saveTree = (name) => `      - name: Pack build
        if: \${{ ${name} }}
        run: bash kite/engine/android/ci.sh pack
      - name: Upload build
        if: \${{ ${name} }}
        uses: actions/upload-artifact@v4
        with:
          name: android-build-${arch}
          path: tree/
          overwrite: true
          compression-level: 0
          retention-days: 10
`;
  const resume = `      - name: Free disk space
        run: bash kite/engine/android/ci.sh free
      - name: Download build
        uses: actions/download-artifact@v4
        with:
          name: android-build-${arch}
          path: tree
      - name: Unpack build
        run: bash kite/engine/android/ci.sh unpack
`;
  const continuing = alone ? `${readEarlier('android', arch)}      - name: Free disk space
        if: \${{ steps.earlier.outputs.run != '' }}
        run: bash kite/engine/android/ci.sh free
      - name: Download older build
        if: \${{ steps.earlier.outputs.run != '' }}
        uses: actions/download-artifact@v4
        with:
          name: android-build-${arch}
          path: tree
          run-id: \${{ steps.earlier.outputs.run }}
          github-token: \${{ github.token }}
      - name: Reuse older build
        if: \${{ steps.earlier.outputs.run != '' }}
        uses: actions/upload-artifact@v4
        with:
          name: android-build-${arch}
          path: tree/
          overwrite: true
          compression-level: 0
          retention-days: 10
` : '';
  const fresh = alone ? "steps.earlier.outputs.run == ''" : '';
  let jobs = `
  android_${arch}_source:
    name: ${label}, source
    runs-on: ubuntu-latest
    timeout-minutes: 360
${alone ? '    permissions:\n      contents: read\n      actions: read\n' : ''}${env}${firstJobGate(gated)}    steps:
${checkoutKite}
${continuing}      - name: Prepare source
${alone ? `        if: \${{ ${fresh} }}\n` : ''}        run: bash kite/engine/android/ci.sh prepare 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
${failureReport(`${label} source`)}
${saveTree(alone ? `success() && ${fresh}` : 'success()')}`;
  for (let part = 1; part <= parts; part++) {
    const id = `android_${arch}_${two(part)}`;
    const previous = part === 1 ? `android_${arch}_source` : `android_${arch}_${two(part - 1)}`;
    const last = part === parts;
    const condition = part === 1 ? '' : `    if: needs.${previous}.outputs.status == 'running'\n`;
    jobs += `
  ${id}:
    name: ${label}, part ${part} of ${parts}
    runs-on: ubuntu-latest
    timeout-minutes: 360
${env}    needs: ${previous}
${condition}${last ? '' : `    outputs:\n      status: \${{ steps.build.outputs.status }}\n`}    steps:
${checkoutKite}
${resume}      - name: Compile
        id: build
        run: bash kite/engine/android/ci.sh compile ${last}
${failureReport(`${label} part ${part}`)}
      - name: Find APK
        if: \${{ steps.build.outputs.status == 'completed' }}
        run: |
          export KITE_VERSION="$(bash kite/engine/version.sh "$KITE_CHANNEL" kite)"
          bash kite/engine/android/ci.sh collect
      - name: Upload APK
        if: \${{ steps.build.outputs.status == 'completed' }}
        uses: actions/upload-artifact@v4
        with:
          name: android-raw-${arch}
          path: apk/*.apk
          if-no-files-found: error
          compression-level: 0
          retention-days: 14
      - name: Upload names
        if: \${{ steps.build.outputs.status == 'completed' }}
        uses: actions/upload-artifact@v4
        with:
          name: android-names-${arch}
          path: names/names.gz
          if-no-files-found: ignore
          compression-level: 0
          retention-days: 14
${last ? '' : saveTree("!cancelled() && contains(fromJSON('[\"running\", \"broken\", \"completed\"]'), steps.build.outputs.status)")}`;
  }
  return { jobs, end: `android_${arch}_${two(parts)}` };
}

function androidSignStep() {
  return `      - name: Sign APKs
        id: sign
        env:
          KEYSTORE_B64: \${{ secrets.ANDROID_KEYSTORE_B64 }}
          KEYSTORE_PASS: \${{ secrets.ANDROID_KEYSTORE_PASS }}
        run: |
          if [ -z "\${KEYSTORE_B64}" ] || [ -z "\${KEYSTORE_PASS}" ]; then
            echo "::warning title=APKs not published::The Android signing key is not set up yet, so the APKs stay attached to this run only. They are signed with Chromium's public test key and must not be shared as a release."
            echo "signed=false" >> "$GITHUB_OUTPUT"
            exit 0
          fi
          tools="$(ls -d "\${ANDROID_HOME}"/build-tools/* | sort -V | tail -1)"
          keystore="\${RUNNER_TEMP}/kite.keystore"
          printf '%s' "\${KEYSTORE_B64}" | base64 -d > "\${keystore}"
          for apk in release/*.apk; do
            "\${tools}/zipalign" -f -p 4 "\${apk}" "\${apk}.aligned"
            "\${tools}/apksigner" sign --ks "\${keystore}" --ks-pass env:KEYSTORE_PASS --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true --out "\${apk}" "\${apk}.aligned"
            rm -f "\${apk}.aligned" "\${apk}.idsig"
            "\${tools}/apksigner" verify --print-certs "\${apk}" | grep -i 'sha-256' | head -1
          done
          rm -f "\${keystore}"
          echo "signed=true" >> "$GITHUB_OUTPUT"
`;
}

const signingReady = "vars.SIGNPATH_ORGANIZATION != ''";

function signInstallersStep(channel) {
  if (channel === 'nightly') return '';
  return `      - name: Upload for signing
        id: unsigned
        if: \${{ !cancelled() && ${signingReady} }}
        continue-on-error: true
        uses: actions/upload-artifact@v4
        with:
          name: windows-unsigned
          path: |
            msi/*.msi
            msi/*-setup.exe
          if-no-files-found: error
          compression-level: 0
          retention-days: 3
      - name: Sign installers
        id: signed
        if: \${{ !cancelled() && steps.unsigned.outputs.artifact-id != '' }}
        continue-on-error: true
        uses: SignPath/github-action-submit-signing-request@f6fab66967157cd0cb21458b70a4dcf0d0c273eb
        with:
          api-token: \${{ secrets.SIGNPATH_API_TOKEN }}
          organization-id: \${{ vars.SIGNPATH_ORGANIZATION }}
          project-slug: kite
          signing-policy-slug: release-signing
          github-artifact-id: \${{ steps.unsigned.outputs.artifact-id }}
          wait-for-completion-timeout-in-seconds: 18000
          output-artifact-directory: msi
      - name: Check signatures
        if: \${{ !cancelled() && ${signingReady} }}
        shell: pwsh
        run: |
          $unsigned = Get-ChildItem msi -Include *.msi, *-setup.exe -Recurse | Get-AuthenticodeSignature | Where-Object Status -ne 'Valid'
          foreach ($file in $unsigned) { Write-Output "::warning title=Not signed::$(Split-Path $file.Path -Leaf) is $($file.Status)" }
`;
}

function msiJob(channel, ends) {
  return `
  windows_msi:
    name: Windows installers
    runs-on: windows-2022
    timeout-minutes: 360
    needs: [${(channel === 'nightly' ? ['changes', ...ends] : ends).join(', ')}]
    if: \${{ !cancelled()${channel === 'nightly' ? " && needs.changes.outputs.build == 'true'" : ''} }}
    steps:
${checkoutKite}
      - name: Download builds
        uses: actions/download-artifact@v4
        with:
          pattern: windows-raw-*
          path: raw
          merge-multiple: true
      - name: Build setup
        run: |
          version="$(bash kite/engine/version.sh "$KITE_CHANNEL" kite)"
          bash kite/engine/windows/setup.sh raw msi "$KITE_CHANNEL" "\${version}" 2>&1 | tee "\${RUNNER_TEMP}/engine.log"
      - name: Build MSI
        if: \${{ !cancelled() }}
        run: |
          if ! ls raw/*_windows_*.zip >/dev/null 2>&1; then
            echo "::warning title=No MSI::No Windows build finished, so there is nothing to put in an MSI."
            exit 0
          fi
          version="$(bash kite/engine/version.sh "$KITE_CHANNEL" kite)"
          bash kite/engine/windows/msi.sh raw msi "$KITE_CHANNEL" "\${version}" 2>&1 | tee "\${RUNNER_TEMP}/engine.log"
${failureReport('MSI packaging')}
${signInstallersStep(channel)}      - name: Upload installers
        if: \${{ !cancelled() }}
        uses: actions/upload-artifact@v4
        with:
          name: windows-raw-msi
          path: |
            msi/*.msi
            msi/*-setup.exe
          if-no-files-found: ignore
          compression-level: 0
          retention-days: 14
`;
}

function releaseJob(channel, os, ends, gated) {
  const needs = [...(gated ? ['changes'] : []), ...ends];
  const condition = gated ? `!cancelled() && needs.changes.outputs.build == 'true'` : '!cancelled()';
  const name = os === 'windows'
    ? '          bash kite/engine/windows/package.sh raw release "$KITE_CHANNEL" "${{ steps.meta.outputs.version }}"'
    : os === 'linux'
      ? '          mkdir -p release\n          cp raw/* release/\n          bash kite/engine/linux/distro-packages.sh release "$KITE_CHANNEL" || echo "::warning title=Distro packages skipped::The .deb, .rpm and Flatpak packages could not be made in this run."'
      : '          mkdir -p release\n          cp raw/* release/';
  const tryPackages = os === 'linux'
    ? `      - name: Test packages
        continue-on-error: true
        run: bash kite/engine/linux/try-packages.sh release
`
    : '';
  const signed = os === 'android' ? "        if: ${{ steps.sign.outputs.signed == 'true' }}\n" : '';
  const gate = (step) => (signed ? step.replace(/^( {6}- name: .*\n)/, `$1${signed}`) : step);
  const sign = os === 'android' ? androidSignStep() : '';
  return `
  release:
    name: ${channel === 'nightly' ? 'Nightly draft' : 'Upload to draft release'}
    runs-on: ubuntu-latest
    timeout-minutes: 60
    needs: [${needs.join(', ')}]
    if: \${{ ${condition} }}
    permissions:
      contents: write
      id-token: write
      attestations: write
    steps:
${checkoutKite}
      - name: Version
        id: meta
        run: echo "version=$(bash kite/engine/version.sh "$KITE_CHANNEL" kite)" >> "$GITHUB_OUTPUT"
      - name: Download builds
        uses: actions/download-artifact@v4
        with:
          pattern: ${os}-raw-*
          path: raw
          merge-multiple: true
      - name: Rename files
        run: |
          if [ -z "$(ls -A raw 2>/dev/null)" ]; then
            echo "::error title=Nothing to publish::No ${PLATFORMS[os].title} build finished in this run."
            exit 1
          fi
${name}
${tryPackages}${sign}      - name: Checksums
${signed}        run: |
          cd release
          sha256sum * > SHA256SUMS-${os}
          cat SHA256SUMS-${os}
      - name: Attestation
${signed}        continue-on-error: true
        uses: actions/attest-build-provenance@v2
        with:
          subject-path: release/*
      - name: Upload artifact
${signed}        uses: actions/upload-artifact@v4
        with:
          name: kite-${channel}-\${{ steps.meta.outputs.version }}-${os}
          path: release/
          compression-level: 0
          retention-days: 30
${gate(publishStep(channel, os))}
`;
}

export function workflow(channel, os, only = '') {
  const platform = PLATFORMS[os];
  const gated = channel === 'nightly';
  let jobs = gated ? changesJob(os) : '';
  const ends = [];
  const chain = { linux: linuxJobs, windows: windowsChain, macos: macChain, android: androidChain }[os];
  for (const arch of only ? [only] : platform.arches) {
    const built = chain(arch, gated, Boolean(only));
    jobs += built.jobs;
    ends.push(built.end);
  }
  if (os === 'windows') {
    jobs += msiJob(channel, ends);
    ends.push('windows_msi');
  }
  jobs += releaseJob(channel, os, ends, gated);
  return `name: ${CHANNELS[channel].title} · ${platform.title}${only ? ` ${archName(only)}` : ''}

on:
${triggers(channel, os, only)}

permissions:
  contents: read

concurrency:
  group: ${only ? `beta-${os}-${archName(only)}` : `${channel}-${os}`}
  cancel-in-progress: ${Boolean(only)}

env:
  KITE_CHANNEL: ${channel}
  CHROMIUM_VERSION: ${platform.chromium}
  UPSTREAM_REPO: ${platform.repo}
  UPSTREAM_REF: ${platform.ref}

defaults:
  run:
    shell: bash

jobs:
${jobs.replace(/^\n+/, '').replace(/\n{3,}/g, '\n\n')}`;
}

export const files = [
  ...Object.keys(PLATFORMS).map((os) => ({ channel: 'nightly', os, only: '', file: `nightly-${os}.yml` })),
  ...Object.entries(PLATFORMS).flatMap(([os, { arches }]) => arches.map((only) => ({ channel: 'stable', os, only, file: `kite-${os}-${archName(only)}.yml` }))),
];

function main() {
  const check = process.argv.includes('--check');
  const stale = [];
  for (const { channel, os, only, file } of files) {
    const path = join(root, '.github', 'workflows', file);
    const text = workflow(channel, os, only);
    if (check) {
      let current = '';
      try { current = readFileSync(path, 'utf8'); } catch { current = ''; }
      if (current.replace(/\r\n/g, '\n') !== text) stale.push(file);
    } else {
      writeFileSync(path, text);
      console.log(`wrote .github/workflows/${file}`);
    }
  }
  if (stale.length) {
    console.error(`Out of date: ${stale.join(', ')}. Run npm run workflows.`);
    process.exit(1);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main();
