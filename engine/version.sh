#!/bin/bash
set -euo pipefail

channel="$1"
kite="$2"
core="$(tr -d '[:space:]' < "${kite}/engine/version.txt")"

case "${channel}" in
  beta) echo "${core}" ;;
  stable) echo "${core%%-*}" ;;
  nightly) echo "${core%%-*}-nightly.$(git -C "${kite}" log -1 --format=%cd --date=format:%Y%m%d)" ;;
  *) echo "unknown channel: ${channel}" >&2; exit 1 ;;
esac
