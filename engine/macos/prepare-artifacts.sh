#!/bin/bash
set -euo pipefail

target_cpu="${1:-x86_64}"
root="$(greadlink -f "${GITHUB_WORKSPACE:-$(pwd)}")"
src="${root}/build/src"

if [[ -f "${root}/build_finished_${target_cpu}.log" ]]; then
  bash "${root}/kite/engine/macos/package.sh" "${root}" "${target_cpu}"
  exit 0
fi

gsync --file-system "${src}"
tar -C "${root}/build" -c -f - src | zstd -11 -T0 -o "${root}/build_src.tar.zst"
(cd "${root}" && sha256sum build_src.tar.zst > sums.txt)
mkdir -p "${root}/upload_part_build"
mv "${root}/build_src.tar.zst" "${root}/sums.txt" "${root}/upload_part_build/"
df -h "${root}" | tail -1
