#!/bin/bash
set -euo pipefail

src="$1"
rust="${src}/tools/rust/build_rust.py"
broken='OPENSSL_CIPD_LINUX_AMD_PATH.replace("amd64", GetHostSysrootPlatform()}'"'"
fixed='OPENSSL_CIPD_LINUX_AMD_PATH.replace("amd64", GetHostSysrootPlatform())}'"'"

if grep -qF "${broken}" "${rust}"; then
  python3 - "${rust}" "${broken}" "${fixed}" <<'PY'
import sys
path, broken, fixed = sys.argv[1:4]
with open(path, encoding="utf-8", newline="") as handle:
    text = handle.read()
with open(path, "w", encoding="utf-8", newline="") as handle:
    handle.write(text.replace(broken, fixed, 1))
PY
  echo "fixed the missing bracket in tools/rust/build_rust.py from the Arm64 patch"
fi
python3 -m py_compile "${rust}"
