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
framework="${app}/Contents/Frameworks/${product} Framework.framework"
helpers="${framework}/Helpers"
libraries="${framework}/Libraries"
entitlements="${root}/entitlements"
plist() { /usr/libexec/PlistBuddy -c "Print :CFBundleIdentifier" "$1"; }

if [[ ! -d "${app}" ]]; then
  echo "::error title=No app bundle::${product}.app was not built in out/Default."
  ls "${src}/out/Default" | head -50
  exit 1
fi

sign() { codesign --sign - --force "$@"; }

xattr -crs "${app}"

for binary in chrome_crashpad_handler kite-sync kite-update kite-vpn app_mode_loader web_app_shortcut_copier; do
  if [[ -f "${helpers}/${binary}" ]]; then
    sign --identifier "${binary}" --options restrict,library,runtime,kill "${helpers}/${binary}"
  fi
done

for helper in "${helpers}"/*.app; do
  id="$(plist "${helper}/Contents/Info.plist")"
  case "$(basename "${helper}")" in
    *"(Renderer).app"|*"Renderer).app") sign --identifier "${id}" --options restrict,kill,runtime --entitlements "${entitlements}/helper-renderer-entitlements.plist" "${helper}" ;;
    *"(GPU).app"|*"GPU).app") sign --identifier "${id}" --options restrict,kill,runtime --entitlements "${entitlements}/helper-gpu-entitlements.plist" "${helper}" ;;
    *) sign --identifier "${id}" --options restrict,library,runtime,kill "${helper}" ;;
  esac
done

for dylib in "${libraries}"/*.dylib; do
  [[ -e "${dylib}" ]] || continue
  sign --identifier "$(basename "${dylib}" .dylib)" "${dylib}"
done

bundle_id="$(plist "${app}/Contents/Info.plist")"
sign --identifier "${bundle_id}.framework" "${framework}"
sign --identifier "${bundle_id}" --options restrict,library,runtime,kill --entitlements "${entitlements}/app-entitlements.plist" "${app}"
codesign --verify --deep --strict --verbose=2 "${app}"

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
