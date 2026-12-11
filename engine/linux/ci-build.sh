#!/bin/bash
set -euxo pipefail

. /repo/scripts/shared.sh

setup_paths

channel="$(cat /repo/.kite-channel)"
prepare_only="${_prepare_only:-false}"
final_part="${_gha_final:-false}"
slice_seconds="${KITE_SLICE_SECONDS:-18000}"

if [ "${prepare_only}" = true ]; then
  fetch_sources false false ""
  apply_patches
  bash /repo/kite/engine/linux/fixups.sh "${_src_dir}"
  apply_domsub
  bash /repo/kite/engine/linux/brand.sh "${_src_dir}" /repo/kite "${channel}"
  install_rustup
  write_gn_args
  fix_tool_downloading
  setup_toolchain
  gn_gen
  exit 0
fi

export RUSTC_BOOTSTRAP=1
export RUSTFLAGS+=' -Clink-args=-Wl,-z,origin -Clink-args=-Wl,-rpath,$ORIGIN/../lib'

cd "${_src_dir}"

set +e
timeout -k 5m -s INT "${slice_seconds}s" ninja -C out/Default chrome chromedriver
rc=$?
set -e

if [ "${final_part}" != true ] && [ "${rc}" -eq 124 ]; then
  echo "Slice of ${slice_seconds}s used up; the next job continues the build."
  echo "status=running" >> "${GITHUB_OUTPUT}"
  exit 0
fi

if [ "${rc}" -eq 0 ] && [ -x "${_out_dir}/chrome" ] && [ -x "${_out_dir}/chromedriver" ]; then
  echo "status=completed" >> "${GITHUB_OUTPUT}"
fi

exit "${rc}"
