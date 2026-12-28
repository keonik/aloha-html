#!/bin/sh
set -eu
compat="$(cd "$(dirname "$0")" && pwd)"
W="$compat/.work"
R="$W/reports"
mkdir -p "$R"
[ -d "$W/src/cheerio/node_modules" ] || (cd "$W/src/cheerio" && npm ci --silent --ignore-scripts)
rm -rf "$W/cheerio-aloha" && cp -R "$W/src/cheerio" "$W/cheerio-aloha"
cp "$compat/adapters/cheerio/vitest.aloha.config.mjs" "$W/cheerio-aloha/"
export ALOHA_ADAPTERS="$compat/adapters" ALOHA_COMPAT_WORK="$W"
run() {
    name="$1"; dir="$2"; config="$3"; shift 3
    (cd "$dir" && env "$@" npx vitest run $config --maxWorkers=4 --reporter=json --outputFile="$R/$name.json" >/dev/null 2>&1) || true
    [ -s "$R/$name.json" ] || { echo "no report for $name" >&2; exit 1; }
}
rm -f "$R"/cheerio.*.json
run cheerio.original "$W/src/cheerio" ""
S="$W/cheerio-aloha"
C="--config vitest.aloha.config.mjs"
run cheerio.aloha "$S" "$C" ALOHA_SWAP=parser
run cheerio.aloha-poison "$S" "$C" ALOHA_SWAP=parser ALOHA_POISON=1
run cheerio.aloha-match "$S" "$C" ALOHA_SWAP=parser ALOHA_MATCH=1
[ -z "${ALOHA_SKIP_NPM:-}" ] || exit 0
run cheerio.npm "$S" "$C" ALOHA_SWAP=parser ALOHA_BACKEND=npm
run cheerio.npm-poison "$S" "$C" ALOHA_SWAP=parser ALOHA_BACKEND=npm ALOHA_POISON=1
run cheerio.npmapi "$S" "$C" ALOHA_SWAP=api
run cheerio.npmapi-poison "$S" "$C" ALOHA_SWAP=api ALOHA_POISON=1
