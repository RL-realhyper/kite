#!/bin/bash
set -euo pipefail

app="$1"
product="$2"
icon="$3"
target="$4"
kite="$(cd "$(dirname "$0")/../.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "${work}"' EXIT

python3 -m venv "${work}/tools"
"${work}/tools/bin/pip" install --quiet --disable-pip-version-check --no-deps --only-binary :all: --require-hashes -r "${kite}/engine/macos/disk-tools.txt"
"${work}/tools/bin/dmgbuild" \
  -s "${kite}/engine/macos/disk.py" \
  -D "app=${app}" \
  -D "icon=${icon}" \
  -D "background=${kite}/packaging/installers/disk.png" \
  "${product}" "${target}"
