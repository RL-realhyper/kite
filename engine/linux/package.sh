#!/bin/bash
set -euo pipefail

root="${KITE_ROOT:-/repo}"
kite="${root}/kite"
channel="$(cat "${root}/.kite-channel")"
version="${KITE_VERSION:-$(tr -d '[:space:]' < "${kite}/engine/version.txt")}"
out="${root}/build/src/out/Default"
release="${root}/build/release"

case "${channel}" in
  beta) product="Kite Beta"; slug="kite-beta"; icons="${kite}/packaging/icons/beta/linux/hicolor" ;;
  nightly) product="Kite Nightly"; slug="kite-nightly"; icons="${kite}/packaging/icons/nightly/linux/hicolor" ;;
  stable) product="Kite"; slug="kite"; icons="${kite}/packaging/icons/linux/hicolor" ;;
  *) echo "unknown channel: ${channel}" >&2; exit 1 ;;
esac

arch="$(grep '^target_cpu' "${out}/args.gn" | tail -1 | cut -d'"' -f2)"
case "${arch}" in
  x64) arch=x86_64 ;;
  arm64) arch=aarch64 ;;
esac

base="${slug}-${version}-${arch}"
bundle="${release}/${base}"
appdir="${release}/${slug}.AppDir"

required="chrome chrome_100_percent.pak chrome_200_percent.pak chrome_crashpad_handler icudtl.dat kite-sync kite-update kite-vpn resources.pak v8_context_snapshot.bin locales"
optional="chrome-wrapper libEGL.so libGLESv2.so libqt5_shim.so libqt6_shim.so libvk_swiftshader.so libvulkan.so.1 vk_swiftshader_icd.json xdg-mime xdg-settings product_logo_48.png"

rm -rf "${release}"
mkdir -p "${bundle}"

for file in ${required}; do
  [ -e "${out}/${file}" ] || { echo "missing build output: ${file}" >&2; exit 1; }
  cp -r "${out}/${file}" "${bundle}/"
done
for file in ${optional}; do
  if [ -e "${out}/${file}" ]; then cp -r "${out}/${file}" "${bundle}/"; else echo "note: ${file} not built, skipped"; fi
done

before="$(du -sm "${bundle}" | cut -f1)"
for binary in "${bundle}/chrome" "${bundle}/chrome_crashpad_handler" "${bundle}"/*.so "${bundle}"/*.so.*; do
  [ -f "${binary}" ] && strip --strip-unneeded "${binary}"
done
echo "stripped symbols: ${before} MB -> $(du -sm "${bundle}" | cut -f1) MB"

cp "${kite}/engine/initial_preferences.json" "${bundle}/initial_preferences"

cat > "${bundle}/${slug}" <<EOF
#!/bin/sh
here="\$(dirname "\$(readlink -f "\$0")")"
export CHROME_WRAPPER="\$(readlink -f "\$0")"
export CHROME_DESKTOP="\${CHROME_DESKTOP:-${slug}.desktop}"
exec "\${here}/chrome" "\$@"
EOF
chmod 755 "${bundle}/${slug}"

desktop() {
  local exec_cmd="$1"
  cat <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=${product}
GenericName=Web Browser
Comment=Browse the web privately
Exec=${exec_cmd} %U
Icon=${slug}
Terminal=false
StartupNotify=true
StartupWMClass=${slug}
Categories=Network;WebBrowser;
MimeType=text/html;text/xml;application/xhtml+xml;application/pdf;image/gif;image/jpeg;image/png;image/webp;x-scheme-handler/http;x-scheme-handler/https;
Actions=new-window;new-private-window;

[Desktop Action new-window]
Name=New window
Exec=${exec_cmd}

[Desktop Action new-private-window]
Name=New private window
Exec=${exec_cmd} --incognito
EOF
}

desktop "${slug}" > "${bundle}/${slug}.desktop"
mkdir -p "${bundle}/icons"
cp -r "${icons}" "${bundle}/icons/"

(cd "${release}" && tar -cf - "${base}" | xz -T0 -9e > "${base}_linux.tar.xz")

mkdir -p "${appdir}/opt/${slug}" "${appdir}/usr/share/icons" "${appdir}/usr/share/applications"
cp -r "${bundle}"/. "${appdir}/opt/${slug}/"
cp -r "${icons}" "${appdir}/usr/share/icons/"
desktop AppRun > "${appdir}/${slug}.desktop"
cp "${appdir}/${slug}.desktop" "${appdir}/usr/share/applications/${slug}.desktop"
cp "${icons}/256x256/apps/${slug}.png" "${appdir}/${slug}.png"
ln -s "${slug}.png" "${appdir}/.DirIcon"

cat > "${appdir}/AppRun" <<EOF
#!/bin/sh
self="\$(readlink -f "\$0")"
here="\$(dirname "\${self}")"
export CHROME_WRAPPER="\${self}"
export CHROME_DESKTOP="\${CHROME_DESKTOP:-${slug}.desktop}"
exec "\${here}/opt/${slug}/chrome" --class=${slug} "\$@"
EOF
chmod 755 "${appdir}/AppRun"

(cd "${release}" && ARCH="${arch}" appimagetool --comp zstd --mksquashfs-opt -Xcompression-level --mksquashfs-opt 19 "${appdir}" "${base}.AppImage")

rm -rf "${bundle}" "${appdir}"
(cd "${release}" && sha256sum "${base}.AppImage" "${base}_linux.tar.xz" > SHA256SUMS)
ls -la "${release}"
cat "${release}/SHA256SUMS"
