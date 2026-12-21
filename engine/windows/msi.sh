#!/bin/bash
set -euo pipefail

raw="$(cd "$1" && pwd)"
release="$2"
channel="$3"
version="$4"
here="$(cd "$(dirname "$0")" && pwd)"
kite="$(cd "${here}/../.." && pwd)"
wix_version=7.0.1

case "${channel}" in
  beta) product="Kite Beta"; slug="kite-beta"; icons="${kite}/packaging/icons/beta"; upgrade="0F415CEC-EA93-4DFA-93C8-2BC1E7FB64E7" ;;
  nightly) product="Kite Nightly"; slug="kite-nightly"; icons="${kite}/packaging/icons/nightly"; upgrade="9D32570F-772A-45A4-88B2-22B1E33ADE0C" ;;
  stable) product="Kite"; slug="kite"; icons="${kite}/packaging/icons"; upgrade="E7B77BA2-4100-47DF-AC07-BDD1F6D16A06" ;;
  *) echo "unknown channel: ${channel}" >&2; exit 1 ;;
esac

core="${version%%-*}"

if ! command -v wix >/dev/null 2>&1; then
  dotnet tool install --global wix --version "${wix_version}"
  export PATH="${PATH}:${USERPROFILE}/.dotnet/tools"
fi

wix extension add --global "WixToolset.UI.wixext/${wix_version}" -acceptEula wix7 || wix extension add --global "WixToolset.UI.wixext/${wix_version}"

mkdir -p "${release}"
release="$(cd "${release}" && pwd)"
shopt -s nullglob
found=0
art="$(mktemp -d)"

for picture in dialog banner; do
  powershell -NoProfile -Command "Add-Type -AssemblyName System.Drawing; \$from = [Drawing.Image]::FromFile('$(cygpath -w "${kite}/packaging/installers/msi-${picture}.png")'); \$to = New-Object Drawing.Bitmap \$from.Width, \$from.Height, ([Drawing.Imaging.PixelFormat]::Format24bppRgb); \$draw = [Drawing.Graphics]::FromImage(\$to); \$draw.DrawImage(\$from, 0, 0, \$from.Width, \$from.Height); \$draw.Dispose(); \$to.Save('$(cygpath -w "${art}/${picture}.bmp")', [Drawing.Imaging.ImageFormat]::Bmp)"
done

for archive in "${raw}"/*_windows_*.zip; do
  arch="$(basename "${archive}" .zip)"
  arch="${arch##*_}"
  work="$(mktemp -d)"
  mkdir -p "${work}/unpacked"
  7z x -y -bso0 -bsp0 "$(cygpath -w "${archive}")" "-o$(cygpath -w "${work}/unpacked")"
  entries=("${work}/unpacked"/*)
  source_dir="${work}/unpacked"
  if [ "${#entries[@]}" -eq 1 ] && [ -d "${entries[0]}" ]; then
    source_dir="${entries[0]}"
  fi
  [ -f "${source_dir}/chrome.exe" ] || { echo "no chrome.exe in ${archive}" >&2; exit 1; }
  cp "${kite}/engine/initial_preferences.json" "${source_dir}/initial_preferences"
  target="${release}/${slug}-${version}-windows-${arch}.msi"
  wix build "$(cygpath -w "${here}/msi/kite.wxs")" \
    -acceptEula wix7 \
    -ext WixToolset.UI.wixext \
    -arch "${arch}" \
    -d "DialogArt=$(cygpath -w "${art}/dialog.bmp")" \
    -d "BannerArt=$(cygpath -w "${art}/banner.bmp")" \
    -d "ProductName=${product}" \
    -d "MsiVersion=${core}" \
    -d "UpgradeCode=${upgrade}" \
    -d "IconFile=$(cygpath -w "${icons}/${slug}.ico")" \
    -d "SourceDir=$(cygpath -w "${source_dir}")" \
    -o "$(cygpath -w "${target}")"
  rm -rf "${work}"
  echo "made $(basename "${target}")"
  found=$((found + 1))
done

[ "${found}" -gt 0 ] || { echo "no Windows zip in ${raw}" >&2; exit 1; }
rm -f "${release}"/*.wixpdb
ls -la "${release}"
