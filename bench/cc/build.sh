#!/bin/sh
# Builds every driver under $CC/bin (CC defaults to ~/.cache/fibrin-cc). Reuses, read-only, the lexbor
# 3.0.1 library that bench/wide/build.sh builds, and its Cargo registry, when they are there.
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
CC_DIR="${CC:-$HOME/.cache/fibrin-cc}"
WIDE="${WIDE:-$HOME/.cache/marrow-bench}"
RUST=1.100.1
NODE_DIR=/opt/homebrew/opt/node/bin
B="$CC_DIR/build"
mkdir -p "$CC_DIR/bin" "$B/rust" "$B/go" "$B/node" "$B/c"

(cd "$repo" && blood build ccbench.main -o "$CC_DIR/bin/fibrin" && blood build fibrin.cli.main -o "$CC_DIR/bin/fibrin-cli")

cp -R "$here/engines/rust/Cargo.toml" "$here/engines/rust/Cargo.lock" "$here/engines/rust/src" "$B/rust/"
cargo_home="$B/cargo"
[ -d "$WIDE/cargo" ] && cargo_home="$WIDE/cargo"
(cd "$B/rust" && CARGO_HOME="$cargo_home" cargo +$RUST build --release --locked -q && cp target/release/ccrivals "$CC_DIR/bin/rust")

cp "$here/engines/go/go.mod" "$here/engines/go/main.go" "$B/go/"
[ -f "$here/engines/go/go.sum" ] && cp "$here/engines/go/go.sum" "$B/go/"
(cd "$B/go" && export GOPATH="$B/gopath" GOFLAGS=-modcacherw && go mod tidy && go build -o "$CC_DIR/bin/go" .)
cp "$B/go/go.sum" "$here/engines/go/"

src="$WIDE/lexbor-src" lib="$WIDE/lexbor-build/liblexbor_static.a"
if [ ! -f "$lib" ]; then
    src="$B/lexbor-src" lib="$B/lexbor-build/liblexbor_static.a"
    [ -d "$src" ] || git clone -q --depth 1 --branch v3.0.1 https://github.com/lexbor/lexbor.git "$src"
    cmake -S "$src" -B "$B/lexbor-build" -DCMAKE_BUILD_TYPE=Release -DLEXBOR_BUILD_SHARED=OFF -DLEXBOR_BUILD_STATIC=ON >/dev/null
    cmake --build "$B/lexbor-build" -j 6 >/dev/null
fi
git -C "$src" describe --tags --exact-match
clang -O3 -flto -I "$src/source" "$here/engines/c/lexbor.c" "$lib" -o "$CC_DIR/bin/lexbor"

cp "$here/engines/node/package.json" "$here/engines/node/driver.mjs" "$B/node/"
[ -f "$here/engines/node/package-lock.json" ] && cp "$here/engines/node/package-lock.json" "$B/node/"
(cd "$B/node" && PATH="$NODE_DIR:$PATH" npm install --silent --ignore-scripts --cache "$B/npm")
cp "$B/node/package-lock.json" "$here/engines/node/"
