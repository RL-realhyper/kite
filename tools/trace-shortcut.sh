#!/usr/bin/env bash
set -euo pipefail

program="$1"
keys="$2"
out="$3"

steps="$(mktemp)"
cat > "${steps}" <<'GDB'
set pagination off
set confirm off
set breakpoint pending on
set follow-fork-mode parent
handle SIGPIPE nostop noprint
define report
  bt 14
  continue
end
break BrowserView::AcceleratorPressed
commands
  silent
  echo \n== window got a shortcut\n
  report
end
break chrome::BrowserCommandController::HandleCommandWithDisposition
commands
  silent
  printf "\n== command %d\n", $esi
  report
end
break kite::RunPanelCommand
commands
  silent
  printf "\n== panel command %d\n", $esi
  report
end
break kite::TogglePanel
commands
  silent
  echo \n== toggle panel\n
  report
end
break kite::CloseDockedPanel
commands
  silent
  echo \n== close panel\n
  report
end
break SidePanelCoordinator::Close
commands
  silent
  echo \n== side panel closes\n
  report
end
break SidePanelCoordinator::Show
commands
  silent
  echo \n== side panel shows\n
  report
end
run
GDB

mkdir -p "${out}"
: > "${out}/gdb.txt"
timeout 420 gdb -q -batch -x "${steps}" --args "${program}" --no-sandbox --no-first-run --user-data-dir="$(mktemp -d)" --disable-gpu --window-size=1280,860 --window-position=0,0 about:blank >> "${out}/gdb.txt" 2>&1 &
debugger=$!

for _ in $(seq 60); do
  sleep 4
  xdotool search --onlyvisible --class kite > /dev/null 2>&1 && break
done
sleep 25
for name in first second; do
  echo "== pressing ${keys} (${name})" >> "${out}/gdb.txt"
  xdotool key --clearmodifiers "${keys}"
  sleep 12
  import -window root "${out}/trace-${name}.png"
done
pkill -x "$(basename "${program}")" || true
wait "${debugger}" || true
grep -nE '^==|^#' "${out}/gdb.txt" | cut -c1-220 | tail -n 120
