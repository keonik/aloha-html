#!/bin/sh
set -eu
compat="$(cd "$(dirname "$0")" && pwd)"
W="$compat/.work"
R="$W/reports"
mkdir -p "$R"
[ -d "$W/src/cheerio/node_modules" ] || (cd "$W/src/cheerio" && npm ci --silent --ignore-scripts)
rm -rf "$W/cheerio-fibrin" && cp -R "$W/src/cheerio" "$W/cheerio-fibrin"
cp "$compat/adapters/cheerio/vitest.fibrin.config.mjs" "$W/cheerio-fibrin/"
export FIBRIN_ADAPTERS="$compat/adapters" FIBRIN_COMPAT_WORK="$W"
run() {
    name="$1"; dir="$2"; config="$3"; shift 3
    (cd "$dir" && env "$@" npx vitest run $config --maxWorkers=4 --reporter=json --outputFile="$R/$name.json" >/dev/null 2>&1) || true
    [ -s "$R/$name.json" ] || { echo "no report for $name" >&2; exit 1; }
}
rm -f "$R"/cheerio.*.json
run cheerio.original "$W/src/cheerio" ""
S="$W/cheerio-fibrin"
C="--config vitest.fibrin.config.mjs"
run cheerio.fibrin "$S" "$C" FIBRIN_SWAP=parser
run cheerio.fibrin-poison "$S" "$C" FIBRIN_SWAP=parser FIBRIN_POISON=1
run cheerio.fibrin-match "$S" "$C" FIBRIN_SWAP=parser FIBRIN_MATCH=1
[ -z "${FIBRIN_SKIP_NPM:-}" ] || exit 0
run cheerio.npm "$S" "$C" FIBRIN_SWAP=parser FIBRIN_BACKEND=npm
run cheerio.npm-poison "$S" "$C" FIBRIN_SWAP=parser FIBRIN_BACKEND=npm FIBRIN_POISON=1
run cheerio.npmapi "$S" "$C" FIBRIN_SWAP=api
run cheerio.npmapi-poison "$S" "$C" FIBRIN_SWAP=api FIBRIN_POISON=1
