#!/bin/bash
set -euo pipefail

root="$(greadlink -f "${GITHUB_WORKSPACE:-$(pwd)}")"
out="${root}/upload_build_resources"
command -v gtar >/dev/null || brew install gnu-tar
mkdir -p "${out}"
df -h "${root}" | tail -1
gtar -C "${root}" --remove-files -cf - build | zstd -5 -T0 -o "${out}/build_resources.tar.zst"
(cd "${out}" && sha256sum build_resources.tar.zst > build_resources_sums.txt)
ls -la "${out}"
df -h "${root}" | tail -1
