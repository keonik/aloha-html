#!/bin/sh
# Builds parser.wasm. Needs blood, a clang with the wasm32 target (not Apple's) and wasm-ld.
set -eu
here="$(cd "$(dirname "$0")/.." && pwd)"
root="$(cd "$here/../.." && pwd)"

if [ -z "${BLOOD_CC:-}" ] && [ -x /opt/homebrew/opt/llvm@22/bin/clang ]; then
    export BLOOD_CC=/opt/homebrew/opt/llvm@22/bin/clang
fi
if [ -z "${BLOOD_WASM_LD:-}" ] && ! command -v wasm-ld >/dev/null && command -v rustc >/dev/null; then
    ld="$(rustc --print sysroot)/lib/rustlib/$(rustc -vV | sed -n 's/^host: //p')/bin/gcc-ld/wasm-ld"
    [ -x "$ld" ] && export BLOOD_WASM_LD="$ld"
fi

cd "$root"
blood build mjs --target wasm32-unknown-unknown --emit cdylib -o "$here/parser.wasm"
chmod 644 "$here/parser.wasm"
cp "$root/LICENSE" "$root/NOTICE" "$here/"
