#!/bin/bash
set -euo pipefail

python3 "$(dirname "$0")/arm64_tools.py" "$1"
