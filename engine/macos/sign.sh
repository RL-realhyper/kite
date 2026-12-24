#!/bin/bash
set -euo pipefail

app="$1"
wanted="$2"
product="$(basename "${app}" .app)"
framework="${app}/Contents/Frameworks/${product} Framework.framework"
helpers="${framework}/Helpers"
allowed="$(mktemp -d)"
trap 'rm -rf "${allowed}"' EXIT

plist() { /usr/libexec/PlistBuddy -c "Print :CFBundleIdentifier" "$1"; }

allow() {
  local target="${allowed}/$1.plist"
  if [[ -n "${2:-}" ]]; then
    cp "$2" "${target}"
  else
    plutil -create xml1 "${target}"
  fi
  /usr/libexec/PlistBuddy -c "Add :com.apple.security.cs.disable-library-validation bool true" "${target}"
}

sign() { codesign --sign - --force "$@"; }

sign_program() {
  local kind="$1" id="$2" program="$3"
  sign --identifier "${id}" --options "${KITE_SIGN_OPTIONS:-restrict,runtime,kill}" --entitlements "${allowed}/${kind}.plist" "${program}"
}

allow plain
allow app "${wanted}/app-entitlements.plist"
allow renderer "${wanted}/helper-renderer-entitlements.plist"
allow gpu "${wanted}/helper-gpu-entitlements.plist"

xattr -crs "${app}"

for binary in chrome_crashpad_handler kite-sync kite-update kite-vpn app_mode_loader web_app_shortcut_copier; do
  if [[ -f "${helpers}/${binary}" ]]; then
    sign_program plain "${binary}" "${helpers}/${binary}"
  fi
done

for helper in "${helpers}"/*.app; do
  id="$(plist "${helper}/Contents/Info.plist")"
  case "$(basename "${helper}")" in
    *"(Renderer).app") sign_program renderer "${id}" "${helper}" ;;
    *"(GPU).app") sign_program gpu "${id}" "${helper}" ;;
    *) sign_program plain "${id}" "${helper}" ;;
  esac
done

for dylib in "${framework}/Libraries"/*.dylib; do
  [[ -e "${dylib}" ]] || continue
  sign --identifier "$(basename "${dylib}" .dylib)" "${dylib}"
done

id="$(plist "${app}/Contents/Info.plist")"
sign --identifier "${id}.framework" "${framework}"
sign_program app "${id}" "${app}"
codesign --verify --deep --strict --verbose=2 "${app}"
