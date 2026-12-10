import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pinnedChromium = readFileSync(join(root, 'CHROMIUM_VERSION'), 'utf8').trim();

const PLATFORMS = {
  linux: {
    title: 'Linux',
    repo: 'ungoogled-software/ungoogled-chromium-portablelinux',
    ref: '1aef139ec96c03983ce2d5f6e25f6484a0b057fa',
    chromium: pinnedChromium,
    arches: ['x86_64', 'aarch64'],
    parts: 10,
  },
  windows: {
    title: 'Windows',
    repo: 'ungoogled-software/ungoogled-chromium-windows',
    ref: 'c1ce31f871301152b3f3bd7b298fbdd1bcc03add',
    chromium: pinnedChromium,
    arches: ['x64', 'arm64'],
    parts: 16,
  },
  macos: {
    title: 'macOS',
    repo: 'ungoogled-software/ungoogled-chromium-macos',
    ref: '9f14cd89073a25065e581ce2105d7e8c02a255b0',
    chromium: '158.0.8127.88',
    arches: ['arm64', 'x86_64'],
    parts: 24,
    runner: 'macos-26',
  },
};

const CHANNELS = {
  beta: { title: 'Beta', product: 'Kite Beta' },
  nightly: { title: 'Nightly', product: 'Kite Nightly' },
};

const two = (n) => String(n).padStart(2, '0');

function triggers(channel, os) {
  if (channel === 'nightly') return '  workflow_dispatch:\n  schedule:\n    - cron: "0 3 * * *"';
  const paths = ['engine/version.txt', `engine/rebuild/${os}.txt`];
  return `  workflow_dispatch:\n  push:\n    branches: [main]\n    paths:\n${paths.map((p) => `      - ${p}`).join('\n')}`;
}

const checkoutKite = `      - name: Check out Kite
        uses: actions/checkout@v4
        with:
          path: kite
          persist-credentials: false`;

function checkoutEngine(submodules) {
  return `      - name: Check out the engine build scripts
        uses: actions/checkout@v4
        with:
          repository: \${{ env.UPSTREAM_REPO }}
          ref: \${{ env.UPSTREAM_REF }}
          submodules: ${submodules}
          persist-credentials: false
${checkoutKite}`;
}

const failureReport = (title) => `      - name: Report failure
        if: \${{ failure() }}
        run: |
          if [ -f "\${RUNNER_TEMP}/engine.log" ]; then
            body="$( { tr '\\r' '\\n' < "\${RUNNER_TEMP}/engine.log" | grep -v '^[[:space:]]*$' | tail -n 80; echo "Free disk: $(df -h . | tail -1)"; } | cut -c1-300 | sed -e 's/%/%25/g' | awk '{printf "%s%%0A", $0}')"
            echo "::error title=${title} failed (last 80 lines)::\${body}"
          fi`;

function changesJob(os) {
  return `  changes:
    name: Check for new code
    runs-on: ubuntu-latest
    timeout-minutes: 5
    outputs:
      build: \${{ steps.check.outputs.build }}
    steps:
      - name: Compare main with the last Nightly
        id: check
        env:
          GH_TOKEN: \${{ github.token }}
        run: |
          last="$(gh api "repos/\${GITHUB_REPOSITORY}/git/ref/tags/nightly-${os}" --jq .object.sha 2>/dev/null || true)"
          if [ "\${GITHUB_EVENT_NAME}" != workflow_dispatch ] && [ "\${last}" = "\${GITHUB_SHA}" ]; then
            echo "::notice title=No new code::Kite Nightly for ${PLATFORMS[os].title} is already built from \${GITHUB_SHA::7}."
            echo "build=false" >> "$GITHUB_OUTPUT"
          else
            echo "build=true" >> "$GITHUB_OUTPUT"
          fi

`;
}

function firstJobGate(gated) {
  return gated ? `    needs: changes\n    if: needs.changes.outputs.build == 'true'\n` : '';
}

const LINUX_RUNNERS = { x86_64: 'ubuntu-latest', aarch64: 'ubuntu-24.04-arm' };

function linuxJobs(arch, gated) {
  const { parts } = PLATFORMS.linux;
  const runner = LINUX_RUNNERS[arch];
  const id = (name) => `linux_${arch}_${name}`;
  const label = arch === 'x86_64' ? 'x64' : 'Arm64';
  const env = `    env:
      ARCH: ${arch === 'aarch64' ? 'arm64' : arch}
`;
  const checkout = `${checkoutEngine('true')}
      - name: Layer Kite onto the engine
        run: bash kite/engine/linux/overlay.sh`;
  let jobs = `  ${id('prepare')}:
    name: Linux ${label}, prepare source
    runs-on: ${runner}
${env}    timeout-minutes: 300
${firstJobGate(gated)}    steps:
${checkout}
      - uses: docker/setup-buildx-action@v3
      - name: Build the builder image
        uses: docker/build-push-action@v5
        with:
          context: ./docker
          file: ./docker/build.Dockerfile
          tags: chromium-builder:trixie-slim
          outputs: type=docker,dest=/tmp/chromium-builder.tar
          cache-from: type=gha
          cache-to: type=gha,mode=max
      - name: Upload the builder image
        uses: actions/upload-artifact@v4
        with:
          name: docker-image-\${{ env.ARCH }}
          path: /tmp/chromium-builder.tar
          retention-days: 3
      - name: Fetch, patch, brand and configure
        uses: ./kite/.github/actions/engine-linux
        with:
          prepare-only: "true"
`;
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
    name: Linux ${label}, package AppImage and tarball
    runs-on: ${runner}
${env}    timeout-minutes: 120
    needs: [${prepareId}, ${lastId}]
    if: \${{ !cancelled() && !failure() && needs.${prepareId}.result == 'success' && contains(fromJSON('["success", "skipped"]'), needs.${lastId}.result) }}
    steps:
${checkout}
      - uses: docker/setup-buildx-action@v3
      - name: Download build tree
        uses: actions/download-artifact@v4
        with:
          name: build-cache-\${{ env.ARCH }}
          path: .github/cache/
      - name: Unpack build tree
        run: bash ./.github/scripts/import-cache.sh
      - name: Check the build finished
        run: |
          test -x build/src/out/Default/chrome || { echo "::error title=No browser binary::The compile parts ended without producing chrome. The build needs more than ${parts} parts or a part failed."; exit 1; }
      - name: Package
        run: |
          export KITE_VERSION="$(bash kite/engine/version.sh "$KITE_CHANNEL" kite)"
          docker buildx build --load -t kite-packager -f ./docker/package.Dockerfile .
          docker run --rm -i -u "$(id -u):$(id -g)" -e APPIMAGE_EXTRACT_AND_RUN=1 -e KITE_VERSION -v "$PWD:/repo" kite-packager bash /repo/kite/engine/linux/package.sh 2>&1 | tee "\${RUNNER_TEMP}/engine.log"
${failureReport('Packaging')}
      - name: Upload the packages
        uses: actions/upload-artifact@v4
        with:
          name: linux-raw-\${{ env.ARCH }}
          path: |
            build/release/*.AppImage
            build/release/*.tar.xz
          if-no-files-found: error
          compression-level: 0
          retention-days: 3
`;
  return { jobs, end: id('package') };
}

function windowsChain(arch, gated) {
  const { parts } = PLATFORMS.windows;
  const label = `Windows ${arch}`;
  const flag = arch === 'arm64' ? ' --arm' : '';
  let jobs = '';
  for (let part = 1; part <= parts; part++) {
    const id = `windows_${arch}_${two(part)}`;
    const previous = `windows_${arch}_${two(part - 1)}`;
    const last = part === parts;
    const head = part === 1 ? firstJobGate(gated) : `    needs: ${previous}\n    if: needs.${previous}.outputs.status == 'running'\n`;
    const resume = part === 1 ? '' : `      - name: Download build tree
        uses: actions/download-artifact@v4
        with:
          name: windows-build-${arch}
          path: C:/ungoogled-chromium-windows/build
      - name: Unpack build tree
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
${checkoutEngine('recursive')}
      - name: Layer Kite onto the engine
        run: node kite/engine/overlay.mjs windows
      - name: Prepare the build machine
        uses: ./.github/actions/prepare
        with:
          python-version: "3.12"
${resume}      - name: ${part === 1 ? 'Fetch, patch, brand and compile' : 'Compile'}
        id: build
        working-directory: C:/ungoogled-chromium-windows
        run: |
          python -m pip install --quiet httplib2==0.22.0 clang==21.1.7
          set +e
          python -u build.py --ci -j 2${flag} 2>&1 | tee "\${RUNNER_TEMP}/engine.log"
          code=\${PIPESTATUS[0]}
          set -e
          progress="$(grep -o '\\[[0-9]*/[0-9]*\\]' "\${RUNNER_TEMP}/engine.log" | tail -1 || true)"
          if [ "\${code}" -eq 0 ]; then
            echo "status=completed" >> "$GITHUB_OUTPUT"
            echo "::notice title=${label} compiled::The browser and installer are built \${progress}"
          elif [ "\${code}" -eq 124 ]; then
${last ? `            echo "::error title=${label} needs more parts::Still compiling after ${parts} parts \${progress}."
            exit 1` : `            echo "status=running" >> "$GITHUB_OUTPUT"
            echo "::notice title=${label} progress::Compiled \${progress:-nothing yet} in part ${part}. Free disk: $(df -h . | tail -1 | awk '{print $4}')"`}
          else
            exit "\${code}"
          fi
${failureReport(`${label} part ${part}`)}
${last ? '' : `      - name: Save the build tree
        if: \${{ steps.build.outputs.status == 'running' }}
        run: 7z a -tzip C:/ungoogled-chromium-windows/artifacts.zip C:/ungoogled-chromium-windows/build/src -mx=3 -mtc=on > /dev/null
      - name: Upload the build tree
        if: \${{ steps.build.outputs.status == 'running' }}
        uses: actions/upload-artifact@v4
        with:
          name: windows-build-${arch}
          path: C:/ungoogled-chromium-windows/artifacts.zip
          overwrite: true
          compression-level: 0
          retention-days: 3
`}      - name: Upload the installer and zip
        if: \${{ ${last ? "success()" : "steps.build.outputs.status == 'completed'"} }}
        uses: actions/upload-artifact@v4
        with:
          name: windows-raw-${arch}
          path: |
            C:/ungoogled-chromium-windows/build/ungoogled-chromium_*.exe
            C:/ungoogled-chromium-windows/build/ungoogled-chromium_*.zip
          if-no-files-found: error
          compression-level: 0
          retention-days: 3
`;
  }
  return { jobs, end: `windows_${arch}_${two(parts)}` };
}

function macSetup() {
  return `      - name: Note the start time
        run: date +%s > ./epoch_job_start.txt
      - name: Free disk space
        run: sudo rm -rf "$ANDROID_HOME"
      - name: Copy the build scripts to the root
        run: cp -va ./.github/scripts/ ./
      - name: Prepare Xcode
        run: ./github_prepare_xcode.sh
      - name: Turn off Spotlight
        run: sudo mdutil -a -i off`;
}

function macChain(arch, gated) {
  const { parts, runner } = PLATFORMS.macos;
  const label = `macOS ${arch}`;
  const source = `macos_${arch}_source`;
  const checkout = `${checkoutEngine('true')}
      - name: Layer Kite onto the engine
        run: node kite/engine/overlay.mjs macos`;
  let jobs = `
  ${source}:
    name: ${label}, fetch, patch and brand
    runs-on: ${runner}
    timeout-minutes: 360
${firstJobGate(gated)}    steps:
${checkout}
${macSetup()}
      - uses: actions/setup-python@v5
        with:
          python-version: "3.13"
      - name: Set up the toolchain
        run: ./github_setup_env_toolchain.sh ${arch} 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
      - name: Fetch, patch and brand the source
        run: ./github_fetch_resources.sh ${arch} 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
      - name: Pack the source
        run: ./github_pack_resources.sh 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
${failureReport(`${label} source`)}
      - name: Upload the source
        uses: actions/upload-artifact@v4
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
      ? `      - name: Set up the toolchain
        run: ./github_setup_env_toolchain.sh ${arch} 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
      - name: Download the source
        uses: actions/download-artifact@v4
        with:
          name: macos-source-${arch}
      - name: Unpack the source
        run: ./github_unpack_resources.sh 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
      - name: Configure
        run: ./github_before_build.sh ${arch} 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"`
      : `      - name: Download build tree
        uses: actions/download-artifact@v4
        with:
          name: macos-build-${arch}
      - name: Set up the toolchain
        run: ./github_setup_env_toolchain.sh ${arch} 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
      - name: Unpack build tree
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
      - name: Compile
        id: build
        run: ./github_build.sh ${arch} 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
      - name: Report progress
        run: |
          progress="$(grep -o '\\[[0-9]*/[0-9]*\\]' "\${RUNNER_TEMP}/engine.log" | tail -1 || true)"
          echo "::notice title=${label} progress::Compiled \${progress:-nothing yet} in part ${part}. Free disk: $(df -h . | tail -1 | awk '{print $4}')"
${last ? `      - name: Check the build finished
        run: |
          test -f "build_finished_${arch}.log" || { echo "::error title=${label} needs more parts::Still compiling after ${parts} parts."; exit 1; }
` : ''}      - name: Sign, package or save the build
        run: ./github_prepare_artifacts.sh ${arch} 2>&1 | tee -a "\${RUNNER_TEMP}/engine.log"
${failureReport(`${label} part ${part}`)}
${last ? '' : `      - name: Upload the build tree
        if: \${{ steps.build.outputs.status == 'running' }}
        uses: actions/upload-artifact@v4
        with:
          name: macos-build-${arch}
          path: upload_part_build/
          overwrite: true
          compression-level: 0
          retention-days: 3
`}      - name: Upload the disk image
        if: \${{ steps.build.outputs.status == 'finished' }}
        uses: actions/upload-artifact@v4
        with:
          name: macos-raw-${arch}
          path: release_asset/*.dmg
          if-no-files-found: error
          compression-level: 0
          retention-days: 3
`;
  }
  return { jobs, end: `macos_${arch}_${two(parts)}` };
}

function publishStep(channel, os) {
  const title = PLATFORMS[os].title;
  if (channel === 'nightly') {
    return `      - name: Replace the rolling Nightly release
        env:
          GH_TOKEN: \${{ github.token }}
          VERSION: \${{ steps.meta.outputs.version }}
        run: |
          tag="nightly-${os}"
          notes="Kite Nightly \${VERSION} for ${title}, built automatically from \${GITHUB_SHA::7} on Chromium \${CHROMIUM_VERSION}. Nightly builds come straight from the newest code and nobody tests them by hand, so expect bugs. Nightly installs next to Kite and Kite Beta with its own icon and profile. The files are not signed with paid certificates; verify them with SHA256SUMS-${os} and gh attestation verify."
          if gh release view "\${tag}" -R "\${GITHUB_REPOSITORY}" >/dev/null 2>&1; then
            gh release delete "\${tag}" --cleanup-tag --yes -R "\${GITHUB_REPOSITORY}"
          fi
          gh release create "\${tag}" release/* --prerelease --latest=false --target "\${GITHUB_SHA}" --title "Kite Nightly \${VERSION} for ${title}" --notes "\${notes}" -R "\${GITHUB_REPOSITORY}"
          echo "::notice title=Kite Nightly for ${title} published::\${VERSION} is live on the \${tag} release."`;
  }
  return `      - name: Add the files to the draft pre-release
        env:
          GH_TOKEN: \${{ github.token }}
          VERSION: \${{ steps.meta.outputs.version }}
        run: |
          tag="v\${VERSION}"
          notes="Kite Beta \${VERSION}. Files are added here as each platform's build finishes. Beta builds may have bugs. The files are not signed with paid certificates; verify them with the SHA256SUMS files and gh attestation verify."
          for attempt in 1 2 3 4 5; do
            if gh release view "\${tag}" -R "\${GITHUB_REPOSITORY}" >/dev/null 2>&1; then
              gh release upload "\${tag}" release/* --clobber -R "\${GITHUB_REPOSITORY}" && break
            elif gh release create "\${tag}" release/* --draft --prerelease --target "\${GITHUB_SHA}" --title "Kite Beta \${VERSION}" --notes "\${notes}" -R "\${GITHUB_REPOSITORY}"; then
              break
            fi
            [ "\${attempt}" -lt 5 ] || { echo "::error title=Release upload failed::Could not add the ${title} files to \${tag}."; exit 1; }
            sleep 20
          done
          echo "::notice title=${title} files added to the draft::\${tag} has the ${title} files. Publish it from the Releases page after testing."`;
}

function msiJob(ends) {
  return `
  windows_msi:
    name: Windows MSI packages
    runs-on: windows-2022
    timeout-minutes: 60
    needs: [${ends.join(', ')}]
    if: \${{ !cancelled() }}
    steps:
${checkoutKite}
      - name: Download what finished
        uses: actions/download-artifact@v4
        with:
          pattern: windows-raw-*
          path: raw
          merge-multiple: true
      - name: Build the MSI packages
        run: |
          if ! ls raw/*_windows_*.zip >/dev/null 2>&1; then
            echo "::warning title=No MSI::No Windows build finished, so there is nothing to put in an MSI."
            exit 0
          fi
          version="$(bash kite/engine/version.sh "$KITE_CHANNEL" kite)"
          bash kite/engine/windows/msi.sh raw msi "$KITE_CHANNEL" "\${version}" 2>&1 | tee "\${RUNNER_TEMP}/engine.log"
${failureReport('MSI packaging')}
      - name: Upload the MSI packages
        uses: actions/upload-artifact@v4
        with:
          name: windows-raw-msi
          path: msi/*.msi
          if-no-files-found: ignore
          compression-level: 0
          retention-days: 3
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
    ? `      - name: Install the packages on Debian, Ubuntu, Fedora and openSUSE
        continue-on-error: true
        run: bash kite/engine/linux/try-packages.sh release
`
    : '';
  return `
  release:
    name: ${channel === 'nightly' ? 'Publish Nightly' : 'Add to the draft pre-release'}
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
      - name: Download what finished
        uses: actions/download-artifact@v4
        with:
          pattern: ${os}-raw-*
          path: raw
          merge-multiple: true
      - name: Name the files
        run: |
          if [ -z "$(ls -A raw 2>/dev/null)" ]; then
            echo "::error title=Nothing to publish::No ${PLATFORMS[os].title} build finished in this run."
            exit 1
          fi
${name}
${tryPackages}      - name: Checksums
        run: |
          cd release
          sha256sum * > SHA256SUMS-${os}
          cat SHA256SUMS-${os}
      - name: Attest build provenance
        continue-on-error: true
        uses: actions/attest-build-provenance@v2
        with:
          subject-path: release/*
      - name: Keep a copy with the run
        uses: actions/upload-artifact@v4
        with:
          name: kite-${channel}-\${{ steps.meta.outputs.version }}-${os}
          path: release/
          compression-level: 0
          retention-days: 30
${publishStep(channel, os)}
`;
}

export function workflow(channel, os) {
  const platform = PLATFORMS[os];
  const gated = channel === 'nightly';
  let jobs = gated ? changesJob(os) : '';
  const ends = [];
  const chain = { linux: linuxJobs, windows: windowsChain, macos: macChain }[os];
  for (const arch of platform.arches) {
    const built = chain(arch, gated);
    jobs += built.jobs;
    ends.push(built.end);
  }
  if (os === 'windows') {
    jobs += msiJob(ends);
    ends.push('windows_msi');
  }
  jobs += releaseJob(channel, os, ends, gated);
  return `name: ${CHANNELS[channel].title} · ${platform.title}

on:
${triggers(channel, os)}

permissions:
  contents: read

concurrency:
  group: ${channel}-${os}
  cancel-in-progress: ${channel === 'beta'}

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

export const files = Object.keys(CHANNELS).flatMap((channel) => Object.keys(PLATFORMS).map((os) => ({ channel, os, file: `${channel}-${os}.yml` })));

function main() {
  const check = process.argv.includes('--check');
  const stale = [];
  for (const { channel, os, file } of files) {
    const path = join(root, '.github', 'workflows', file);
    const text = workflow(channel, os);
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
