#!/bin/bash
set -euo pipefail

app="$1"
wanted="$2"
product="$(basename "${app}" .app)"
framework="${app}/Contents/Frameworks/${product} Framework.framework"
helpers="${framework}/Helpers"

plist() { /usr/libexec/PlistBuddy -c "Print :CFBundleIdentifier" "$1"; }

sign() { codesign --sign - --force "$@"; }

sign_program() {
  local id="$1" program="$2"
  shift 2
  sign --identifier "${id}" --options restrict,kill "$@" "${program}"
}

xattr -crs "${app}"

for binary in chrome_crashpad_handler kite-sync kite-update kite-vpn app_mode_loader web_app_shortcut_copier; do
  if [[ -f "${helpers}/${binary}" ]]; then
    sign_program "${binary}" "${helpers}/${binary}"
  fi
done

for helper in "${helpers}"/*.app; do
  id="$(plist "${helper}/Contents/Info.plist")"
  case "$(basename "${helper}")" in
    *"(Renderer).app") sign_program "${id}" "${helper}" --entitlements "${wanted}/helper-renderer-entitlements.plist" ;;
    *"(GPU).app") sign_program "${id}" "${helper}" --entitlements "${wanted}/helper-gpu-entitlements.plist" ;;
    *) sign_program "${id}" "${helper}" ;;
  esac
done

for dylib in "${framework}/Libraries"/*.dylib; do
  [[ -e "${dylib}" ]] || continue
  sign --identifier "$(basename "${dylib}" .dylib)" "${dylib}"
done

id="$(plist "${app}/Contents/Info.plist")"
sign --identifier "${id}.framework" "${framework}"
sign_program "${id}" "${app}"
codesign --verify --deep --strict --verbose=2 "${app}"
