#!/bin/bash
set -uo pipefail

release="$(cd "$1" && pwd)"
host="$(uname -m)"
failed=0

report() {
  local label="$1" output="$2" status="$3"
  if [ "${status}" -eq 0 ]; then
    echo "::notice title=${label} works::$(tail -1 <<<"${output}")"
  else
    echo "::error title=${label} failed::$(tail -5 <<<"${output}" | tr '\n' ' ' | cut -c1-600)"
    failed=1
  fi
}

shopt -s nullglob
for deb in "${release}"/*"${host}".deb; do
  slug="$(dpkg-deb -f "${deb}" Package)"
  for image in debian:trixie ubuntu:24.04; do
    output="$(docker run --rm -v "${release}:/pkg:ro" "${image}" sh -c "apt-get update -qq >/dev/null && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq /pkg/$(basename "${deb}") >/dev/null && /usr/bin/${slug} --no-sandbox --version" 2>&1)"
    report ".deb on ${image}" "${output}" $?
  done
done

for rpm in "${release}"/*"${host}".rpm; do
  slug="$(basename "${rpm}" | sed -E 's/-[0-9].*//')"
  for image in fedora:latest opensuse/tumbleweed; do
    if [ "${image}" = fedora:latest ]; then
      install="dnf install -y -q /pkg/$(basename "${rpm}")"
    else
      install="zypper --non-interactive --no-gpg-checks install --allow-unsigned-rpm /pkg/$(basename "${rpm}")"
    fi
    output="$(docker run --rm -v "${release}:/pkg:ro" "${image}" sh -c "${install} >/dev/null && /usr/bin/${slug} --no-sandbox --version" 2>&1)"
    report ".rpm on ${image}" "${output}" $?
  done
done

for bundle in "${release}"/*"${host}".flatpak; do
  if command -v flatpak >/dev/null 2>&1; then
    output="$(flatpak install --user -y --noninteractive --bundle "${bundle}" 2>&1)"
    status=$?
    if [ "${status}" -eq 0 ]; then
      app_id="$(flatpak list --user --app --columns=application | grep -i kite | head -1)"
      output="$(flatpak run --user --command=sh "${app_id}" -c 'for f in /app/*/chrome; do "$f" --version; done' 2>&1)"
      status=$?
    fi
    report "Flatpak" "${output}" "${status}"
  fi
done

exit "${failed}"
