#!/bin/sh
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
"$here/fetch.sh"
"$here/engines/build.sh"
out="${1:-$here/results/$(date +%F).json}"
mkdir -p "$(dirname "$out")"
python3 -I "$here/run.py" "$out" "${RIVALS:-/tmp/bh-rivals}"
python3 -I "$here/report.py" "$out"
