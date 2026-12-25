#!/bin/sh
# The whole benchmark: fetch the pages, build every engine under /tmp, run, print the tables.
# Needs blood, cargo, go, node, cmake and clang. Takes about an hour.
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
"$here/fetch.sh"
"$here/engines/build.sh"
out="${1:-$here/results/$(date +%F).json}"
mkdir -p "$(dirname "$out")"
python3 -I "$here/run.py" "$out"
python3 -I "$here/report.py" "$out"
