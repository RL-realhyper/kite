#!/bin/bash
set -euo pipefail

raw="$1"
release="$2"
channel="$3"
version="$4"

case "${channel}" in
  beta) slug="kite-beta" ;;
  nightly) slug="kite-nightly" ;;
  stable) slug="kite" ;;
  *) echo "unknown channel: ${channel}" >&2; exit 1 ;;
esac

mkdir -p "${release}"
release="$(cd "${release}" && pwd)"
shopt -s nullglob
found=0

for installer in "${raw}"/*_installer_*.exe; do
  arch="$(basename "${installer}" .exe)"
  arch="${arch##*_}"
  name="${slug}-${version}-windows-${arch}-setup.exe"
  if [ -f "${raw}/${name}" ]; then
    cp "${raw}/${name}" "${release}/${name}"
  else
    echo "::warning title=Plain installer::The setup window for ${arch} was not made, so the plain installer is used."
    cp "${installer}" "${release}/${name}"
  fi
  found=$((found + 1))
done

for archive in "${raw}"/*_windows_*.zip; do
  arch="$(basename "${archive}" .zip)"
  arch="${arch##*_}"
  name="${slug}-${version}-windows-${arch}"
  work="$(mktemp -d)"
  unzip -q "${archive}" -d "${work}/unpacked"
  entries=("${work}/unpacked"/*)
  if [ "${#entries[@]}" -eq 1 ] && [ -d "${entries[0]}" ]; then
    mv "${entries[0]}" "${work}/${name}"
  else
    mkdir "${work}/${name}"
    mv "${work}/unpacked"/* "${work}/${name}/"
  fi
  cp "$(dirname "$0")/../initial_preferences.json" "${work}/${name}/initial_preferences"
  (cd "${work}" && zip -q -r -9 -X "${release}/${name}.zip" "${name}")
  rm -rf "${work}"
  found=$((found + 1))
done

for msi in "${raw}"/*.msi; do
  cp "${msi}" "${release}/"
done

if [ "${found}" -eq 0 ]; then
  echo "::error title=No Windows packages::The build produced no installer or zip in ${raw}."
  exit 1
fi
ls -la "${release}"
