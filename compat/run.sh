#!/bin/sh
set -eu
compat="$(cd "$(dirname "$0")" && pwd)"
repo="$(dirname "$compat")"
. "$compat/versions.env"
W="$compat/.work"
for tool in git blood node npm go cargo cmake clang python3; do
    command -v "$tool" >/dev/null || { echo "missing: $tool" >&2; exit 1; }
done
blood --version | grep -q "^blood $BLOOD_VERSION " || { echo "blood $BLOOD_VERSION is needed" >&2; exit 1; }
step() { echo "== $*" >&2; "$compat/waitload.sh"; }

step fetch
"$compat/fetch.sh"
step "C bridge from aloha-html $ALOHA_REF"
"$compat/build-bridge.sh"

if [ -z "${ALOHA_TGZ:-}" ] && ! git -C "$repo" cat-file -e "$ALOHA_NPM_COMMIT^{commit}" 2>/dev/null; then
    echo "note: the npm package's commit $ALOHA_NPM_COMMIT is not in this clone and ALOHA_TGZ is unset; skipping the npm package rows" >&2
    export ALOHA_SKIP_NPM=1
fi
step "npm package"
rm -rf "$W/npm" "$W/npm-src" "$W/node" && mkdir -p "$W/npm" "$W/node"
if [ -n "${ALOHA_SKIP_NPM:-}" ]; then
    tarball=""
elif [ -n "${ALOHA_TGZ:-}" ]; then
    cp "$ALOHA_TGZ" "$W/npm/aloha-html-0.1.1.tgz"
else
    mkdir -p "$W/npm-src"
    git -C "$repo" archive "$ALOHA_NPM_COMMIT" | tar -x -C "$W/npm-src"
    sh "$W/npm-src/packages/npm/scripts/build.sh"
    (cd "$W/npm-src/packages/npm" && npm pack --silent --pack-destination "$W/npm" >/dev/null)
fi
if [ -z "${ALOHA_SKIP_NPM:-}" ]; then
    tarball=../npm/aloha-html-0.1.1.tgz
    sha="$(shasum -a 256 "$W/npm/aloha-html-0.1.1.tgz" | cut -d' ' -f1)"
    [ "$sha" = "$ALOHA_NPM_SHA256" ] || echo "note: tarball sha256 $sha differs from the pinned $ALOHA_NPM_SHA256" >&2
fi
cp "$compat/package.json" "$W/node/"
(cd "$W/node" && npm install --silent --ignore-scripts $tarball koffi@3.5.1 parse5@8.1.1 encoding-sniffer@0.2.1 whatwg-encoding@3.1.1)

rm -rf "$W/reports"
for suite in parse5 cheerio htmlparser2 go rust lexbor; do
    step "suite: $suite"
    "$compat/suites-$suite.sh"
done
step "shared conformance"
node "$compat/conformance/runner.mjs" --out "$W/reports/conformance.json"
step report
node "$compat/report.mjs"
