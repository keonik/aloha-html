#!/bin/sh
# Fetches the pages, builds every engine under $RIVALS (default /tmp/bh-rivals), runs and prints the tables in about an hour.
# Needs macOS with the Xcode command line tools, and blood, cargo, go, node, npm, cmake and python3.
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
"$here/fetch.sh"
"$here/engines/build.sh"
out="${1:-$here/results/$(date +%F).json}"
mkdir -p "$(dirname "$out")"
python3 -I "$here/run.py" "$out" "${RIVALS:-/tmp/bh-rivals}"
python3 -I "$here/report.py" "$out"
