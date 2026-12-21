#!/bin/bash
set -euo pipefail

src="$1"
kite="$2"
channel="$3"

case "${channel}" in
  beta)
    product="Kite Beta"
    profile_dir="kite-beta"
    icon_prefix="${kite}/packaging/icons/beta/png/kite-beta"
    bundle_id="io.github.rl-realhyper.kite.beta"
    ;;
  nightly)
    product="Kite Nightly"
    profile_dir="kite-nightly"
    icon_prefix="${kite}/packaging/icons/nightly/png/kite-nightly"
    bundle_id="io.github.rl-realhyper.kite.nightly"
    ;;
  stable)
    product="Kite"
    profile_dir="kite"
    icon_prefix="${kite}/packaging/icons/png/kite"
    bundle_id="io.github.rl-realhyper.kite"
    ;;
  *)
    echo "unknown channel: ${channel}" >&2
    exit 1
    ;;
esac

fail() {
  echo "::error title=Kite branding::$1"
  echo "brand.sh: $1" >&2
  exit 1
}

replace_exact() {
  local file="$1" old="$2" new="$3"
  [ -f "${file}" ] || fail "missing ${file#"${src}"/}"
  python3 - "${file}" "${old}" "${new}" <<'PY' || fail "expected text not found once in ${1#"${src}"/}: ${2}"
import sys
path, old, new = sys.argv[1], sys.argv[2], sys.argv[3]
with open(path, encoding="utf-8") as f:
    text = f.read()
if text.count(old) != 1:
    sys.exit(1)
with open(path, "w", encoding="utf-8") as f:
    f.write(text.replace(old, new))
PY
}

set_branding_key() {
  local file="$1" key="$2" value="$3"
  grep -q "^${key}=" "${file}" || fail "BRANDING has no ${key}"
  python3 - "${file}" "${key}" "${value}" <<'PY'
import sys
path, key, value = sys.argv[1], sys.argv[2], sys.argv[3]
with open(path, encoding="utf-8") as f:
    lines = f.read().splitlines()
lines = [f"{key}={value}" if line.startswith(key + "=") else line for line in lines]
with open(path, "w", encoding="utf-8") as f:
    f.write("\n".join(lines) + "\n")
PY
}

branding="${src}/chrome/app/theme/chromium/BRANDING"
[ -f "${branding}" ] || fail "missing chrome/app/theme/chromium/BRANDING"
set_branding_key "${branding}" COMPANY_FULLNAME "The Kite Authors"
set_branding_key "${branding}" COMPANY_SHORTNAME "Kite"
set_branding_key "${branding}" PRODUCT_FULLNAME "${product}"
set_branding_key "${branding}" PRODUCT_SHORTNAME "${product}"
set_branding_key "${branding}" PRODUCT_INSTALLER_FULLNAME "${product} Installer"
set_branding_key "${branding}" PRODUCT_INSTALLER_SHORTNAME "${product} Installer"
set_branding_key "${branding}" COPYRIGHT "Copyright @LASTCHANGE_YEAR@ The Kite Authors and The Chromium Authors. All rights reserved."
set_branding_key "${branding}" MAC_BUNDLE_ID "${bundle_id}"

replace_exact "${src}/chrome/common/chrome_paths_linux.cc" \
  'std::string data_dir_basename = "chromium";' \
  "std::string data_dir_basename = \"${profile_dir}\";"

theme="${src}/chrome/app/theme/chromium"
for size in 16 24 48 64 128 256; do
  [ -f "${icon_prefix}-${size}.png" ] || fail "missing Kite icon ${icon_prefix#"${kite}"/}-${size}.png"
  [ -f "${theme}/product_logo_${size}.png" ] || fail "missing chrome/app/theme/chromium/product_logo_${size}.png"
  cp "${icon_prefix}-${size}.png" "${theme}/product_logo_${size}.png"
done
for size in 24 48 64 128 256; do
  [ -f "${theme}/linux/product_logo_${size}.png" ] || fail "missing chrome/app/theme/chromium/linux/product_logo_${size}.png"
  cp "${icon_prefix}-${size}.png" "${theme}/linux/product_logo_${size}.png"
done
for scale in 1 2; do
  small="${src}/chrome/app/theme/default_${scale}00_percent/chromium"
  for folder in "${small}" "${small}/linux"; do
    for size in 16 32; do
      [ -f "${folder}/product_logo_${size}.png" ] || continue
      cp "${icon_prefix}-$((size * scale)).png" "${folder}/product_logo_${size}.png"
    done
  done
done

python3 "${kite}/engine/strings.py" "${src}" "${product}" || fail "could not rename Chromium in the string tables"
python3 "${kite}/engine/kite_native.py" "${src}" "${kite}" || fail "could not add Kite's flags"
KITE_CHANNEL="${channel}" python3 "${kite}/engine/webui.py" "${src}" "${kite}" || fail "could not build Kite's pages into the browser"

echo "Branded as ${product}: profile ~/.config/${profile_dir}, icons from ${icon_prefix#"${kite}"/}-*.png"
