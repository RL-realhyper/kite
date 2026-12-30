#!/bin/bash
set -euo pipefail

target_cpu="${1:-x86_64}"
root="$(greadlink -f "${GITHUB_WORKSPACE:-$(pwd)}")"
src="${root}/build/src"

if [[ -f "${root}/build_finished_${target_cpu}.log" ]]; then
  bash "${root}/kite/engine/macos/package.sh" "${root}" "${target_cpu}"
  [[ "${KITE_CHANNEL:-stable}" == stable ]] || exit 0
  tail -n 1 "${root}/kite/engine/rebuild/macos-${target_cpu/x86_/x}.txt" | grep -q ', keep,' || exit 0
fi

command -v gtar >/dev/null || brew install gnu-tar
gsync --file-system "${src}"
out="${root}/upload_part_build"
mkdir -p "${out}"
df -h "${root}" | tail -1
gtar -C "${root}/build" --remove-files -cf - src | zstd -5 -T0 -o "${out}/build_src.tar.zst"
(cd "${out}" && sha256sum build_src.tar.zst > sums.txt)
ls -la "${out}"
