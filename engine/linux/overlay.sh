#!/bin/bash
set -euo pipefail

root="$(pwd)"
kite="${root}/kite"
channel="${KITE_CHANNEL:-beta}"

case "${channel}" in
  beta|nightly|stable) ;;
  *) echo "::error title=Unknown channel::KITE_CHANNEL must be beta, nightly or stable, got '${channel}'"; exit 1 ;;
esac

upstream_version="$(tr -d '[:space:]' < "${root}/ungoogled-chromium/chromium_version.txt")"
pinned_version="$(tr -d '[:space:]' < "${kite}/CHROMIUM_VERSION")"
if [ "${upstream_version}" != "${pinned_version}" ]; then
  echo "::error title=Chromium version mismatch::Kite pins ${pinned_version} but the engine checkout is ${upstream_version}. Update CHROMIUM_VERSION and UPSTREAM_REF together."
  exit 1
fi

cp "${kite}/engine/linux/ci-build.sh" "${root}/.github/scripts/build.sh"

dockerfile="${root}/docker/build.Dockerfile"
if ! grep -q "^RUN apt-get -y install lld" "${dockerfile}"; then
  grep -q "^# create builder user" "${dockerfile}" || { echo "::error title=Kite overlay::docker/build.Dockerfile changed; review the lld install"; exit 1; }
  sed -i "s|^# create builder user|RUN apt-get -y install lld\n\n# create builder user|" "${dockerfile}"
fi
printf '%s\n' "${channel}" > "${root}/.kite-channel"

shopt -s nullglob
kite_patches=("${kite}"/patches/*.patch)
if [ "${#kite_patches[@]}" -gt 0 ]; then
  mkdir -p "${root}/patches/kite"
  for patch in "${kite_patches[@]}"; do
    cp "${patch}" "${root}/patches/kite/"
    printf 'kite/%s\n' "$(basename "${patch}")" >> "${root}/patches/series"
  done
fi

echo "Kite ${channel} on Chromium ${upstream_version} with ${#kite_patches[@]} Kite patch(es)"
