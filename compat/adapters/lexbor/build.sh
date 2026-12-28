#!/bin/sh
set -eu
compat="$(cd "$(dirname "$0")/../.." && pwd)"
W="$compat/.work"
S="$W/src/lexbor"
mkdir -p "$W/bin"
cmake -S "$S" -B "$W/lexbor-build" -DCMAKE_BUILD_TYPE=Release -DLEXBOR_BUILD_SHARED=OFF -DLEXBOR_BUILD_STATIC=ON >/dev/null
cmake --build "$W/lexbor-build" -j 4 >/dev/null
clang -O2 -I "$S/source" "$compat/adapters/lexbor/engine.c" "$W/lexbor-build/liblexbor_static.a" -o "$W/bin/lexbor-engine"
