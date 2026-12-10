#!/bin/bash
set -euo pipefail

release="$(cd "$1" && pwd)"
channel="$2"
here="$(cd "$(dirname "$0")" && pwd)"

nfpm_version=2.49.1
declare -A nfpm_sha=(
  [x86_64]=381db5efc5b65219f14b91aae0493577191ac399d1108abd5d1387a6ff900dd6
  [arm64]=c28f963b7fca909f4cd26d2b3b0103bd091dcf528850e82bda9beb6ffd610a6d
)

case "${channel}" in
  beta) product="Kite Beta"; slug="kite-beta"; app_id="io.github.rl_realhyper.KiteBeta" ;;
  nightly) product="Kite Nightly"; slug="kite-nightly"; app_id="io.github.rl_realhyper.KiteNightly" ;;
  stable) product="Kite"; slug="kite"; app_id="io.github.rl_realhyper.Kite" ;;
  *) echo "unknown channel: ${channel}" >&2; exit 1 ;;
esac

tools="$(mktemp -d)"
work="$(mktemp -d)"
trap 'rm -rf "${tools}" "${work}"' EXIT

install_nfpm() {
  local host
  host="$(uname -m)"
  [ "${host}" = aarch64 ] && host=arm64
  local archive="nfpm_${nfpm_version}_Linux_${host}.tar.gz"
  curl -fsSL -o "${tools}/${archive}" "https://github.com/goreleaser/nfpm/releases/download/v${nfpm_version}/${archive}"
  echo "${nfpm_sha[${host}]}  ${tools}/${archive}" | sha256sum -c -
  tar -xzf "${tools}/${archive}" -C "${tools}" nfpm
}

deb_depends() {
  cat <<'EOF'
  - ca-certificates
  - libasound2t64 | libasound2 (>= 1.0.17)
  - libatk-bridge2.0-0t64 | libatk-bridge2.0-0 (>= 2.5.3)
  - libatk1.0-0t64 | libatk1.0-0 (>= 2.2.0)
  - libatspi2.0-0t64 | libatspi2.0-0 (>= 2.9.90)
  - libc6
  - libcairo2
  - libcups2t64 | libcups2 (>= 1.6.0)
  - libdbus-1-3
  - libdrm2
  - libexpat1
  - libgbm1
  - libglib2.0-0t64 | libglib2.0-0 (>= 2.39.4)
  - libgtk-3-0t64 | libgtk-3-0 (>= 3.9.10)
  - libnspr4
  - libnss3
  - libpango-1.0-0
  - libudev1
  - libx11-6
  - libxcb1
  - libxcomposite1
  - libxdamage1
  - libxext6
  - libxfixes3
  - libxkbcommon0
  - libxrandr2
  - xdg-utils
EOF
}

rpm_requires() {
  local tree="$1"
  local bundled
  bundled="$(cd "${tree}" && ls -1 ./*.so ./*.so.* 2>/dev/null | sed 's|^\./||' || true)"
  readelf -d "${tree}/chrome" | sed -n 's/.*Shared library: \[\(.*\)\]/\1/p' | sort -u | while read -r soname; do
    if ! grep -qxF "${soname}" <<<"${bundled}"; then
      echo "  - ${soname}()(64bit)"
    fi
  done
  echo "  - xdg-utils"
}

apparmor_profile() {
  cat <<EOF
abi <abi/4.0>,
include <tunables/global>

profile ${slug} /opt/${slug}/chrome flags=(unconfined) {
  userns,
  include if exists <local/${slug}>
}
EOF
}

write_scripts() {
  cat > "${work}/postinstall.sh" <<EOF
#!/bin/sh
if [ -f /etc/apparmor.d/abi/4.0 ]; then
  cp /opt/${slug}/apparmor-profile /etc/apparmor.d/${slug}
  if command -v apparmor_parser >/dev/null 2>&1 && [ -d /sys/kernel/security/apparmor ]; then
    apparmor_parser -r /etc/apparmor.d/${slug} || true
  fi
fi
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database -q /usr/share/applications || true
command -v gtk-update-icon-cache >/dev/null 2>&1 && gtk-update-icon-cache -q /usr/share/icons/hicolor || true
exit 0
EOF
  cat > "${work}/postremove.sh" <<EOF
#!/bin/sh
if [ ! -e /opt/${slug}/chrome ] && [ -f /etc/apparmor.d/${slug} ]; then
  if command -v apparmor_parser >/dev/null 2>&1 && [ -d /sys/kernel/security/apparmor ]; then
    apparmor_parser -R /etc/apparmor.d/${slug} || true
  fi
  rm -f /etc/apparmor.d/${slug}
fi
exit 0
EOF
}

nfpm_config() {
  local tree="$1" arch="$2" packager="$3"
  cat <<EOF
name: ${slug}
arch: ${arch}
platform: linux
version: ${version}
section: web
priority: optional
maintainer: Kite <RL-realhyper@users.noreply.github.com>
description: |
  ${product}, a private and calm web browser.
  Built on ungoogled-chromium, with no telemetry and no Google services by default.
vendor: Kite
homepage: https://github.com/RL-realhyper/kite
license: MPL-2.0 and BSD-3-Clause
EOF
  if [ "${packager}" = deb ]; then
    echo "depends:"
    deb_depends
    printf 'recommends:\n  - fonts-liberation\n  - libvulkan1\n'
  else
    echo "depends:"
    rpm_requires "${tree}"
  fi
  cat <<EOF
deb:
  compression: xz
rpm:
  compression: xz
contents:
  - src: ${tree}/
    dst: /opt/${slug}/
    type: tree
  - src: /opt/${slug}/${slug}
    dst: /usr/bin/${slug}
    type: symlink
  - src: ${tree}/${slug}.desktop
    dst: /usr/share/applications/${slug}.desktop
  - src: ${tree}/icons/hicolor/
    dst: /usr/share/icons/hicolor/
    type: tree
  - src: ${work}/apparmor-profile
    dst: /opt/${slug}/apparmor-profile
scripts:
  postinstall: ${work}/postinstall.sh
  postremove: ${work}/postremove.sh
EOF
}

build_native() {
  local tarball="$1" arch="$2" base="$3"
  local tree="${work}/${base}"
  local nfpm_arch=amd64
  [ "${arch}" = aarch64 ] && nfpm_arch=arm64
  apparmor_profile > "${work}/apparmor-profile"
  write_scripts
  for packager in deb rpm; do
    nfpm_config "${tree}" "${nfpm_arch}" "${packager}" > "${work}/nfpm-${packager}.yaml"
    local target="${release}/${base}.${packager}"
    "${tools}/nfpm" package --config "${work}/nfpm-${packager}.yaml" --packager "${packager}" --target "${target}"
    echo "made $(basename "${target}")"
  done
}

install_nfpm
shopt -s nullglob
found=0
for tarball in "${release}"/*_linux.tar.xz; do
  name="$(basename "${tarball}" _linux.tar.xz)"
  arch="${name##*-}"
  version="${name#"${slug}-"}"
  version="${version%-"${arch}"}"
  tar -xJf "${tarball}" -C "${work}"
  build_native "${tarball}" "${arch}" "${name}"
  rm -rf "${work:?}/${name}"
  bash "${here}/flatpak.sh" "${tarball}" "${release}" "${channel}" || echo "::warning title=Flatpak skipped::The ${arch} Flatpak could not be built in this run. The other packages are fine."
  found=$((found + 1))
done
[ "${found}" -gt 0 ] || { echo "no Linux tarball in ${release}" >&2; exit 1; }
ls -la "${release}"
