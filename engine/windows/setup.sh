#!/bin/bash
set -euo pipefail

raw="$(cd "$1" && pwd)"
release="$2"
channel="$3"
version="$4"
here="$(cd "$(dirname "$0")" && pwd)"
kite="$(cd "${here}/../.." && pwd)"

case "${channel}" in
  beta) product="Kite Beta"; slug="kite-beta"; icons="${kite}/packaging/icons/beta" ;;
  nightly) product="Kite Nightly"; slug="kite-nightly"; icons="${kite}/packaging/icons/nightly" ;;
  stable) product="Kite"; slug="kite"; icons="${kite}/packaging/icons" ;;
  *) echo "unknown channel: ${channel}" >&2; exit 1 ;;
esac

mkdir -p "${release}"
release="$(cd "${release}" && pwd)"
shopt -s nullglob

for installer in "${raw}"/*_installer_*.exe; do
  arch="$(basename "${installer}" .exe)"
  arch="${arch##*_}"
  powershell -NoProfile -ExecutionPolicy Bypass -File "$(cygpath -w "${here}/setup/build.ps1")" \
    -Product "${product}" \
    -Version "${version}" \
    -Icon "$(cygpath -w "${icons}/${slug}-setup.ico")" \
    -Installer "$(cygpath -w "${installer}")" \
    -Output "$(cygpath -w "${release}/${slug}-${version}-windows-${arch}-setup.exe")"
done
