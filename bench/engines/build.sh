#!/bin/sh
# Builds every engine under $RIVALS (default /tmp/bh-rivals). Nothing is installed outside it.
set -eu
repo="$(cd "$(dirname "$0")/../.." && pwd)"
here="$repo/bench/engines"
R="${RIVALS:-/tmp/bh-rivals}"
mkdir -p "$R/rust/src" "$R/go" "$R/node" "$R/c" "$R/bin" "$R/gen"
python3 -I "$here/gen_selectors.py" "$repo/bench/engines/fibrin/main.blood" "$R/gen"

(cd "$repo" && blood build mbench.main -o "$R/bin/fibrin")

cp "$here/rust/Cargo.toml" "$R/rust/"
cp "$here/rust/src/main.rs" "$R/gen/selectors.rs" "$R/rust/src/"
(cd "$R/rust" && CARGO_HOME="$R/cargo" cargo build --release -q && cp target/release/rivals "$R/bin/rust")

cp "$here/go/go.mod" "$here/go/main.go" "$R/gen/selectors.go" "$R/go/"
(cd "$R/go" && export GOPATH="$R/gopath" GOCACHE="$R/gocache" GOFLAGS=-modcacherw &&
    go get golang.org/x/net@v0.65.0 github.com/andybalholm/cascadia@v1.3.5 &&
    go build -o "$R/bin/go" .)

[ -d "$R/lexbor-src" ] || git clone -q --depth 1 --branch v3.0.0 https://github.com/lexbor/lexbor.git "$R/lexbor-src"
cmake -S "$R/lexbor-src" -B "$R/lexbor-build" -DCMAKE_BUILD_TYPE=Release -DLEXBOR_BUILD_SHARED=OFF -DLEXBOR_BUILD_STATIC=ON >/dev/null
cmake --build "$R/lexbor-build" -j 6 >/dev/null
cp "$here/c/lexbor.c" "$R/gen/selectors.h" "$R/c/"
clang -O3 -flto -I "$R/lexbor-src/source" "$R/c/lexbor.c" "$R/lexbor-build/liblexbor_static.a" -o "$R/bin/lexbor"

cp "$here/node/package.json" "$here/node/bench.mjs" "$R/gen/selectors.mjs" "$R/node/"
(cd "$R/node" && npm install --silent --cache "$R/npm" --ignore-scripts)

# A second Fibrin build with PGO, trained on 8 corpus pages (not the largest ones)
# and reported as its own row.
rm -rf "$R/pgo" && mkdir -p "$R/pgo"
(cd "$repo" && blood build mbench.main --pgo generate="$R/pgo" -o "$R/bin/fibrin-train")
for page in wiki-rust pydocs hn lobsters github-repo mdn arxiv bbc; do
    "$R/bin/fibrin-train" parse "$repo/bench/corpus/$page.html" 20 >/dev/null
    "$R/bin/fibrin-train" query "$repo/bench/corpus/$page.html" 5 >/dev/null
done
xcrun llvm-profdata merge -o "$R/pgo/merged.profdata" "$R"/pgo/*.profraw
(cd "$repo" && blood build mbench.main --pgo use="$R/pgo/merged.profdata" -o "$R/bin/fibrin-pgo")
rm "$R/bin/fibrin-train"

# Fibrin with its own SIMD scanner swapped for a byte loop: a rough guide to CPUs where it helps
# less. The standard library and the compiler still vectorize what they like.
rm -rf "$R/scalar" && mkdir -p "$R/scalar/bench/engines/fibrin"
cp "$repo"/*.blood "$R/scalar/"
cp "$repo/bench/engines/fibrin"/*.blood "$R/scalar/bench/engines/fibrin/"
cp "$repo/bench/scalar/scan.blood.in" "$R/scalar/scan.blood"
printf 'Workspace { toolchain: "0.0.23", members: [".", "bench/engines/fibrin"] }\n' >"$R/scalar/workspace.blood"
(cd "$R/scalar" && blood build mbench.main -o "$R/bin/fibrin-scalar")
