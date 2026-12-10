#!/bin/bash
set -euo pipefail

root="$(pwd)"
host="$(uname -m)"
appimagetool_version=1.9.0
declare -A appimagetool_sha=(
  [x86_64]=46fdd785094c7f6e545b61afcfb0f3d98d8eab243f644b4b17698c01d06083d1
  [aarch64]=04f45ea45b5aa07bb2b071aed9dbf7a5185d3953b11b47358c1311f11ea94a96
)

sudo apt-get update -qq
sudo apt-get install -y -qq desktop-file-utils file xz-utils >/dev/null

bin="${RUNNER_TEMP:-/tmp}/kite-bin"
mkdir -p "${bin}"
curl -fsSL -o "${bin}/appimagetool" "https://github.com/AppImage/appimagetool/releases/download/${appimagetool_version}/appimagetool-${host}.AppImage"
echo "${appimagetool_sha[${host}]}  ${bin}/appimagetool" | sha256sum -c -
chmod +x "${bin}/appimagetool"

export PATH="${bin}:${PATH}"
export APPIMAGE_EXTRACT_AND_RUN=1
export KITE_ROOT="${root}"
export KITE_VERSION="${KITE_VERSION:-$(bash "${root}/kite/engine/version.sh" "${KITE_CHANNEL:?}" "${root}/kite")}"
bash "${root}/kite/engine/linux/package.sh"
