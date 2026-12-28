#!/bin/sh
set -eu
compat="$(cd "$(dirname "$0")" && pwd)"
W="$compat/.work"
R="$W/reports"
mkdir -p "$R"
[ -d "$W/src/parse5/node_modules" ] || (cd "$W/src/parse5" && npm ci --silent --ignore-scripts && npm run build --silent)
rm -rf "$W/parse5-fibrin" && cp -R "$W/src/parse5" "$W/parse5-fibrin"
python3 -I "$compat/adapters/parse5/swap.py" "$W/parse5-fibrin"
export FIBRIN_ADAPTER="$compat/adapters/parse5/backend.mjs"
run() {
    name="$1"; dir="$2"; shift 2
    (cd "$dir" && env "$@" npx vitest run --maxWorkers=4 --reporter=json --outputFile="$R/$name.json" >/dev/null 2>&1) || true
    [ -s "$R/$name.json" ] || { echo "no report for $name" >&2; exit 1; }
}
rm -f "$R"/parse5.*.json
run parse5.original "$W/src/parse5"
S="$W/parse5-fibrin"
run parse5.fibrin "$S"
run parse5.fibrin-poison "$S" FIBRIN_POISON=1
run parse5.fibrin-noerrors "$S" FIBRIN_IGNORE_ERRORS=1
run parse5.fibrin-match "$S" FIBRIN_MATCH=1
run parse5.fibrin-match-noerrors "$S" FIBRIN_IGNORE_ERRORS=1 FIBRIN_MATCH=1
[ -z "${FIBRIN_SKIP_NPM:-}" ] || exit 0
run parse5.npm "$S" FIBRIN_BACKEND=npm
run parse5.npm-poison "$S" FIBRIN_BACKEND=npm FIBRIN_POISON=1
run parse5.npm-noerrors "$S" FIBRIN_BACKEND=npm FIBRIN_IGNORE_ERRORS=1
