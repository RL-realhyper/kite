import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const UPSTREAM_REPO = 'ungoogled-software/ungoogled-chromium-portablelinux';
const UPSTREAM_REF = '1aef139ec96c03983ce2d5f6e25f6484a0b057fa';
const COMPILE_PARTS = 10;

const CHANNELS = {
  beta: {
    file: 'beta-linux.yml',
    title: 'Beta · Linux',
    product: 'Kite Beta',
    triggers: `  workflow_dispatch:
  push:
    branches: [main]
    paths:
      - engine/version.txt`,
  },
  nightly: {
    file: 'nightly-linux.yml',
    title: 'Nightly · Linux',
    product: 'Kite Nightly',
    triggers: `  workflow_dispatch:
  schedule:
    - cron: "0 3 * * *"`,
  },
};

const checkout = `      - name: Check out the engine build scripts
        uses: actions/checkout@v4
        with:
          repository: \${{ env.UPSTREAM_REPO }}
          ref: \${{ env.UPSTREAM_REF }}
          submodules: true
          persist-credentials: false
      - name: Check out Kite
        uses: actions/checkout@v4
        with:
          path: kite
          persist-credentials: false
      - name: Layer Kite onto the engine
        run: bash kite/engine/linux/overlay.sh`;

const jobId = (part) => `build_${String(part).padStart(2, '0')}`;

function changesJob() {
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
          last="$(gh api "repos/\${GITHUB_REPOSITORY}/git/ref/tags/nightly" --jq .object.sha 2>/dev/null || true)"
          if [ "\${GITHUB_EVENT_NAME}" != workflow_dispatch ] && [ "\${last}" = "\${GITHUB_SHA}" ]; then
            echo "::notice title=No new code::Kite Nightly is already built from \${GITHUB_SHA::7}."
            echo "build=false" >> "$GITHUB_OUTPUT"
          else
            echo "build=true" >> "$GITHUB_OUTPUT"
          fi

`;
}

function prepareJob(gated) {
  return `  prepare:
    name: Prepare source
    runs-on: ubuntu-latest
    timeout-minutes: 300
${gated ? `    needs: changes\n    if: needs.changes.outputs.build == 'true'\n` : ''}    steps:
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
}

function compileJob(part) {
  const previous = part === 1 ? 'prepare' : jobId(part - 1);
  const last = part === COMPILE_PARTS;
  const condition = part === 1 ? '' : `    if: needs.${previous}.outputs.status == 'running'\n`;
  const outputs = last ? '' : `    outputs:\n      status: \${{ steps.build.outputs.status }}\n`;
  const final = last ? '        with:\n          final: "true"\n' : '';
  return `
  ${jobId(part)}:
    name: Compile, part ${part} of ${COMPILE_PARTS}
    runs-on: ubuntu-latest
    timeout-minutes: 360
    needs: ${previous}
${condition}${outputs}    steps:
${checkout}
      - name: Compile
        id: build
        uses: ./kite/.github/actions/engine-linux
${final}`;
}

function versionStep(channel) {
  if (channel !== 'nightly') {
    return `      - name: Version
        id: meta
        run: echo "version=$(tr -d '[:space:]' < kite/engine/version.txt)" >> "$GITHUB_OUTPUT"`;
  }
  return `      - name: Version
        id: meta
        run: |
          core="$(tr -d '[:space:]' < kite/engine/version.txt)"
          day="$(git -C kite log -1 --format=%cd --date=format:%Y%m%d)"
          echo "version=\${core%%-*}-nightly.\${day}" >> "$GITHUB_OUTPUT"`;
}

function packageJob(channel) {
  const last = jobId(COMPILE_PARTS);
  return `
  package:
    name: Package AppImage and tarball
    runs-on: ubuntu-latest
    timeout-minutes: 120
    needs: [prepare, ${last}]
    if: \${{ !cancelled() && !failure() && needs.prepare.result == 'success' && contains(fromJSON('["success", "skipped"]'), needs.${last}.result) }}
    permissions:
      contents: read
      id-token: write
      attestations: write
    outputs:
      version: \${{ steps.meta.outputs.version }}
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
          test -x build/src/out/Default/chrome || { echo "::error title=No browser binary::The compile parts ended without producing chrome. The build needs more than ${COMPILE_PARTS} parts or a part failed."; exit 1; }
${versionStep(channel)}
      - name: Package
        env:
          KITE_VERSION: \${{ steps.meta.outputs.version }}
        run: |
          docker buildx build --load -t kite-packager -f ./docker/package.Dockerfile .
          docker run --rm -i -u "$(id -u):$(id -g)" -e APPIMAGE_EXTRACT_AND_RUN=1 -e KITE_VERSION -v "$PWD:/repo" kite-packager bash /repo/kite/engine/linux/package.sh 2>&1 | tee "\${RUNNER_TEMP}/package.log"
      - name: Report packaging failure
        if: \${{ failure() }}
        run: |
          if [ -f "\${RUNNER_TEMP}/package.log" ]; then
            body="$(tail -n 60 "\${RUNNER_TEMP}/package.log" | cut -c1-300 | sed -e 's/%/%25/g' | awk '{printf "%s%%0A", $0}')"
            echo "::error title=Packaging failed (last 60 lines)::\${body}"
          fi
      - name: Attest build provenance
        continue-on-error: true
        uses: actions/attest-build-provenance@v2
        with:
          subject-path: |
            build/release/*.AppImage
            build/release/*.tar.xz
      - name: Upload the packages
        uses: actions/upload-artifact@v4
        with:
          name: kite-\${{ env.KITE_CHANNEL }}-\${{ steps.meta.outputs.version }}-\${{ env.ARCH }}
          path: |
            build/release/*.AppImage
            build/release/*.tar.xz
            build/release/SHA256SUMS
          if-no-files-found: error
          compression-level: 0
          retention-days: 30
      - name: Summary
        run: |
          echo "::notice title=Kite \${{ env.KITE_CHANNEL }} built::$(tr '\\n' ' ' < build/release/SHA256SUMS)"
`;
}

const downloadPackages = `      - name: Download packages
        uses: actions/download-artifact@v4
        with:
          name: kite-\${{ env.KITE_CHANNEL }}-\${{ needs.package.outputs.version }}-\${{ env.ARCH }}
          path: release`;

function releaseJob(channel) {
  if (channel === 'nightly') {
    return `
  publish:
    name: Publish Nightly
    runs-on: ubuntu-latest
    timeout-minutes: 30
    needs: package
    permissions:
      contents: write
    steps:
${downloadPackages}
      - name: Replace the rolling Nightly release
        env:
          GH_TOKEN: \${{ github.token }}
          VERSION: \${{ needs.package.outputs.version }}
        run: |
          notes="Kite Nightly \${VERSION} for Linux (x86_64), built automatically from \${GITHUB_SHA::7} on Chromium \${CHROMIUM_VERSION}. Nightly builds come straight from the newest code and are not tested by hand, so expect bugs. It installs next to Kite and Kite Beta with its own icon and profile. Verify downloads with SHA256SUMS and gh attestation verify."
          if gh release view nightly -R "\${GITHUB_REPOSITORY}" >/dev/null 2>&1; then
            gh release delete nightly --cleanup-tag --yes -R "\${GITHUB_REPOSITORY}"
          fi
          gh release create nightly release/* --prerelease --latest=false --target "\${GITHUB_SHA}" --title "Kite Nightly \${VERSION}" --notes "\${notes}" -R "\${GITHUB_REPOSITORY}"
          echo "::notice title=Kite Nightly published::\${VERSION} is live on the nightly release."
`;
  }
  return `
  draft-release:
    name: Draft pre-release
    runs-on: ubuntu-latest
    timeout-minutes: 30
    needs: package
    permissions:
      contents: write
    steps:
${downloadPackages}
      - name: Create or update the draft
        env:
          GH_TOKEN: \${{ github.token }}
          TAG: v\${{ needs.package.outputs.version }}
        run: |
          notes="Kite Beta \${TAG#v} for Linux (x86_64), built from \${GITHUB_SHA::7} on Chromium \${CHROMIUM_VERSION}. Beta builds may have bugs. Verify downloads with SHA256SUMS and gh attestation verify."
          if gh release view "\${TAG}" -R "\${GITHUB_REPOSITORY}" >/dev/null 2>&1; then
            gh release upload "\${TAG}" release/* --clobber -R "\${GITHUB_REPOSITORY}"
          else
            gh release create "\${TAG}" release/* --draft --prerelease --target "\${GITHUB_SHA}" --title "Kite Beta \${TAG#v}" --notes "\${notes}" -R "\${GITHUB_REPOSITORY}"
          fi
          echo "::notice title=Draft pre-release ready::\${TAG} is saved as a draft. Publish it from the Releases page after testing."
`;
}

export function workflow(channel) {
  const config = CHANNELS[channel];
  const chromium = readFileSync(join(root, 'CHROMIUM_VERSION'), 'utf8').trim();
  const gated = channel === 'nightly';
  let jobs = gated ? changesJob() : '';
  jobs += prepareJob(gated);
  for (let part = 1; part <= COMPILE_PARTS; part++) jobs += compileJob(part);
  jobs += packageJob(channel);
  jobs += releaseJob(channel);
  return `name: ${config.title}

on:
${config.triggers}

permissions:
  contents: read

concurrency:
  group: ${channel}-linux
  cancel-in-progress: false

env:
  ARCH: x86_64
  KITE_CHANNEL: ${channel}
  CHROMIUM_VERSION: ${chromium}
  UPSTREAM_REPO: ${UPSTREAM_REPO}
  UPSTREAM_REF: ${UPSTREAM_REF}

defaults:
  run:
    shell: bash

jobs:
${jobs}`;
}

function main() {
  const check = process.argv.includes('--check');
  const stale = [];
  for (const channel of Object.keys(CHANNELS)) {
    const path = join(root, '.github', 'workflows', CHANNELS[channel].file);
    const text = workflow(channel);
    if (check) {
      let current = '';
      try { current = readFileSync(path, 'utf8'); } catch { current = ''; }
      if (current.replace(/\r\n/g, '\n') !== text) stale.push(CHANNELS[channel].file);
    } else {
      writeFileSync(path, text);
      console.log(`wrote .github/workflows/${CHANNELS[channel].file}`);
    }
  }
  if (stale.length) {
    console.error(`Out of date: ${stale.join(', ')}. Run npm run workflows.`);
    process.exit(1);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main();
