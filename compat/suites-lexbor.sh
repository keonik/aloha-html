#!/bin/sh
set -eu
compat="$(cd "$(dirname "$0")" && pwd)"
W="$compat/.work"
R="$W/reports"
mkdir -p "$R" "$W/bin"
"$compat/waitload.sh"
"$compat/adapters/lexbor/build.sh"

for side in original fibrin; do
    d="$W/lexbor-$side"
    rm -rf "$d" "$d-build" && cp -R "$W/src/lexbor" "$d"
    python3 -I "$compat/adapters/lexbor/count.py" "$d"
    flags=""
    link=""
    if [ "$side" = fibrin ]; then
        python3 -I "$compat/adapters/lexbor/swap.py" "$d" "$compat/adapters/lexbor"
        flags="-I$W/lib"
        link="-L$W/lib -lfibrin -Wl,-rpath,$W/lib"
    fi
    "$compat/waitload.sh"
    cmake -S "$d" -B "$d-build" -DCMAKE_BUILD_TYPE=Release -DLEXBOR_BUILD_TESTS=ON \
        -DCMAKE_C_FLAGS="$flags" -DCMAKE_EXE_LINKER_FLAGS="$link" -DCMAKE_SHARED_LINKER_FLAGS="$link" >/dev/null
    cmake --build "$d-build" -j 4 >"$R/lexbor.$side.build.log" 2>&1 || { tail -30 "$R/lexbor.$side.build.log" >&2; exit 1; }
done

run() {
    name="$1"; side="$2"; shift 2
    b="$W/lexbor-$side-build"
    "$compat/waitload.sh"
    env "$@" ctest --test-dir "$b" -j 4 --timeout 120 >"$R/lexbor.$name.log" 2>&1 || true
    env "$@" "$b/test/lexbor/html/tree_builder" "$W/lexbor-$side/test/files/lexbor/html/html5_test" \
        >"$R/lexbor.$name.tree.log" 2>&1 || true
}
run original original FIBRIN_X=0
run fibrin fibrin FIBRIN_X=0
run fibrin-poison fibrin FIBRIN_POISON=1
run fibrin-match fibrin FIBRIN_MATCH=1
