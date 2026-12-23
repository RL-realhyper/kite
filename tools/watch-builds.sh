#!/bin/bash
set -uo pipefail

list="${1:-engine/rebuild/switch.txt}"
minutes="${WATCH_MINUTES:-340}"
pause="${WATCH_PAUSE:-100}"
api="repos/${GH_REPO:?}/actions"
stop=$((SECONDS + minutes * 60))
done_already=" "

newest_runs() {
  local build
  : > newest.tsv
  for build in linux-x64 linux-arm64 windows-x64 windows-arm64 macos-arm64 macos-x64 android-arm64 android-x64; do
    gh api "${api}/workflows/kite-${build}.yml/runs?per_page=1" --jq ".workflow_runs[] | [\"${build}\", .id, .event, .status, (.conclusion // \"none\"), .run_attempt] | @tsv" >> newest.tsv || return 1
  done
}

part_saved() {
  local run="$1" part="$2" status="$3" state
  [ "${part}" != now ] && [ "${status}" != completed ] || return 0
  state="$(gh api "${api}/runs/${run}/jobs?per_page=100" --jq ".jobs[] | select(.name | contains(\", part ${part} of \")) | .status")" || return 1
  [ "${state}" = completed ]
}

lost_machine() {
  local run="$1" conclusion="$2" attempt="$3" job notes="" lost='not acquired by Runner'
  [ "${attempt}" -lt 40 ] || return 1
  if [ "${attempt}" -lt 6 ]; then lost="${lost}|lost communication with the server|RPC failed|remote end hung up|Unable to download artifact|Failed to CreateArtifact|Failed to FinalizeArtifact"; fi
  for job in $(gh api "${api}/runs/${run}/jobs?per_page=100" --jq '.jobs[] | select((.conclusion == "failure" or .conclusion == "cancelled") and .started_at != null and (.name | test("draft release") | not)) | .id' | head -n 6); do
    notes="${notes}$(gh api "repos/${GH_REPO}/check-runs/${job}/annotations" --jq '.[] | select(.annotation_level == "failure") | .message')"$'\n' || return 1
  done
  if grep -qE "${lost}" <<< "${notes}"; then return 0; fi
  [ "${conclusion}" = cancelled ] && [ "${attempt}" -lt 4 ] && grep -q 'The operation was canceled' <<< "${notes}" && ! grep -qiE 'canceled by|higher priority' <<< "${notes}"
}

while true; do
  busy=false
  if newest_runs; then
    while IFS=$'\t' read -r build run event status conclusion attempt <&3; do
      part="$(awk -v build="${build}" -v run="${run}" '$1 == build && $2 == run { print $3 }' "${list}")"
      key="${run}/${attempt}"
      if [[ "${done_already}" == *" ${key} "* ]]; then
        [ "${status}" = completed ] || busy=true
      elif [ -n "${part}" ]; then
        busy=true
        if part_saved "${run}" "${part}" "${status}" && gh workflow run "kite-${build}.yml" --ref main -f from="small fix, continue ${run}"; then
          done_already="${done_already}${key} "
          echo "::notice title=${build} switched::It carries on from run ${run} with the fix."
        fi
      elif [ "${status}" != completed ]; then
        busy=true
      elif [ "${event}" = workflow_dispatch ] && [ "${conclusion}" != success ]; then
        if lost_machine "${run}" "${conclusion}" "${attempt}"; then
          busy=true
          if gh api --method POST "${api}/runs/${run}/rerun-failed-jobs"; then
            done_already="${done_already}${key} "
            echo "::notice title=${build} restarted::GitHub lost its machine in try ${attempt}."
          fi
        else
          done_already="${done_already}${key} "
        fi
      fi
    done 3< newest.tsv
  else
    busy=true
  fi
  [ "${busy}" = true ] || { echo "No build needs watching."; exit 0; }
  if [ "${SECONDS}" -ge "${stop}" ]; then
    gh workflow run switch-builds.yml --ref main
    exit
  fi
  sleep "${pause}"
done
