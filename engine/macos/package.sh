#!/bin/bash
set -euo pipefail

root="$1"
target_cpu="$2"
kite="${root}/kite"
channel="$(tr -d '[:space:]' < "${root}/.kite-channel")"
version="$(bash "${kite}/engine/version.sh" "${channel}" "${kite}")"

case "${channel}" in
  beta) product="Kite Beta"; slug="kite-beta" ;;
  nightly) product="Kite Nightly"; slug="kite-nightly" ;;
  stable) product="Kite"; slug="kite" ;;
  *) echo "unknown channel: ${channel}" >&2; exit 1 ;;
esac

src="${root}/build/src"
app="${src}/out/Default/${product}.app"

if [[ ! -d "${app}" ]]; then
  echo "::error title=No app bundle::${product}.app was not built in out/Default."
  ls "${src}/out/Default" | head -50
  exit 1
fi

bash "${kite}/engine/macos/sign.sh" "${app}" "${root}/entitlements"

arch="${target_cpu}"
[[ "${arch}" == "x86-64" ]] && arch="x86_64"
name="${slug}-${version}-macos-${arch}.dmg"
mkdir -p "${root}/release_asset"
target="${root}/release_asset/${name}"
if ! bash "${kite}/engine/macos/disk.sh" "${app}" "${product}" "${kite}/packaging/icons/$([[ "${channel}" == stable ]] || echo "${channel}/")${slug}.icns" "${target}"; then
  echo "::warning title=Plain disk image::The drawn disk image could not be made, so a plain one is used."
  rm -f "${target}"
  "${src}/chrome/installer/mac/pkg-dmg" \
    --sourcefile --source "${app}" \
    --target "${target}" \
    --volname "${product}" --symlink /Applications:/Applications \
    --format UDBZ --verbosity 2
fi

printf 'file_name=%s\n' "${name}" >> "${GITHUB_OUTPUT:-/dev/null}"
ls -la "${root}/release_asset"
