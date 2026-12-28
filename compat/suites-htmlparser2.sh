#!/bin/sh
set -eu
compat="$(cd "$(dirname "$0")" && pwd)"
W="$compat/.work"
R="$W/reports"
mkdir -p "$R"
for name in htmlparser2 domhandler; do
    "$compat/waitload.sh"
    d="$W/src/$name"
    [ -d "$d/node_modules" ] || (cd "$d" && { npm ci --silent --ignore-scripts 2>/dev/null || npm install --silent --ignore-scripts --no-package-lock; })
    (cd "$d" && npx vitest run --maxWorkers=4 --reporter=json --outputFile="$R/$name.original.json" >/dev/null 2>&1) || true
    [ -s "$R/$name.original.json" ] || { echo "no report for $name" >&2; exit 1; }
done
