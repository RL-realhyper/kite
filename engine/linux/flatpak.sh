#!/bin/bash
set -euo pipefail

tarball="$(readlink -f "$1")"
release="$(cd "$2" && pwd)"
channel="$3"
flatpak_branch=25.08

case "${channel}" in
  beta) product="Kite Beta"; slug="kite-beta"; app_id="io.github.rl_realhyper.KiteBeta" ;;
  nightly) product="Kite Nightly"; slug="kite-nightly"; app_id="io.github.rl_realhyper.KiteNightly" ;;
  stable) product="Kite"; slug="kite"; app_id="io.github.rl_realhyper.Kite" ;;
  *) echo "unknown channel: ${channel}" >&2; exit 1 ;;
esac

work="$(mktemp -d)"
trap 'rm -rf "${work}"' EXIT

flatpak_manifest() {
  local base="$1"
  cat <<EOF
app-id: ${app_id}
runtime: org.freedesktop.Platform
runtime-version: '${flatpak_branch}'
sdk: org.freedesktop.Sdk
base: org.chromium.Chromium.BaseApp
base-version: '${flatpak_branch}'
command: ${slug}
separate-locales: false
rename-desktop-file: ${slug}.desktop
rename-icon: ${slug}
finish-args:
  - --share=ipc
  - --share=network
  - --socket=x11
  - --socket=wayland
  - --socket=pulseaudio
  - --socket=cups
  - --device=all
  - --filesystem=xdg-download
  - --talk-name=org.freedesktop.Notifications
  - --talk-name=org.freedesktop.FileManager1
  - --talk-name=org.freedesktop.ScreenSaver
  - --talk-name=org.freedesktop.secrets
  - --system-talk-name=org.freedesktop.UPower
modules:
  - name: ${slug}
    buildsystem: simple
    build-commands:
      - cp -a ${base} /app/${slug}
      - install -Dm755 launcher.sh /app/bin/${slug}
      - install -Dm644 ${base}/${slug}.desktop /app/share/applications/${slug}.desktop
      - mkdir -p /app/share/icons && cp -a ${base}/icons/hicolor /app/share/icons/
      - install -Dm644 metainfo.xml /app/share/metainfo/${app_id}.metainfo.xml
    sources:
      - type: dir
        path: source
EOF
}

flatpak_metainfo() {
  cat <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<component type="desktop-application">
  <id>${app_id}</id>
  <name>${product}</name>
  <summary>A private and calm web browser</summary>
  <metadata_license>CC0-1.0</metadata_license>
  <project_license>MPL-2.0</project_license>
  <launchable type="desktop-id">${app_id}.desktop</launchable>
  <url type="homepage">https://github.com/RL-realhyper/kite</url>
  <description>
    <p>${product} is built on ungoogled-chromium. It has no telemetry, no Google services by default, and a built-in ad and tracker blocker.</p>
  </description>
  <content_rating type="oars-1.1"/>
</component>
EOF
}

build_flatpak() {
  local base arch
  base="$(basename "${tarball}" _linux.tar.xz)"
  arch="${base##*-}"
  if [ "$(uname -m)" != "${arch}" ]; then
    echo "note: the ${arch} Flatpak needs a ${arch} machine, skipped on $(uname -m)"
    return
  fi
  if ! command -v flatpak-builder >/dev/null 2>&1; then
    sudo apt-get update -qq
    sudo apt-get install -y -qq flatpak flatpak-builder >/dev/null
  fi
  flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo
  local fp="${work}/flatpak"
  mkdir -p "${fp}/source"
  tar -xJf "${tarball}" -C "${fp}/source"
  cat > "${fp}/source/launcher.sh" <<EOF
#!/bin/sh
export CHROME_WRAPPER="/app/bin/${slug}"
exec zypak-wrapper /app/${slug}/chrome --class=${app_id} "\$@"
EOF
  flatpak_metainfo > "${fp}/source/metainfo.xml"
  flatpak_manifest "${base}" > "${fp}/${app_id}.yml"
  flatpak-builder --user --install-deps-from=flathub --disable-rofiles-fuse --force-clean --repo="${fp}/repo" "${fp}/build" "${fp}/${app_id}.yml"
  flatpak build-bundle --runtime-repo=https://dl.flathub.org/repo/flathub.flatpakrepo "${fp}/repo" "${release}/${base}.flatpak" "${app_id}"
  echo "made ${base}.flatpak"
}

build_flatpak
