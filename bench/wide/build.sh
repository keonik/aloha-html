#!/bin/sh
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
W="${WIDE:-$HOME/.cache/fibrin-bench}"
RUST=1.100.1
mkdir -p "$W/bin" "$W/node" "$W/java" "$W/c" "$W/gen"

[ -d "$W/py/venv" ] || uv venv -q -p /opt/homebrew/bin/python3.15 "$W/py/venv"
VIRTUAL_ENV="$W/py/venv" uv pip install -q selectolax==1.0.2 lxml==6.2.1 beautifulsoup4==4.15.0
cp "$here/package.json" "$here/driver.mjs" "$W/node/"
(cd "$W/node" && PATH=/opt/homebrew/opt/node/bin:$PATH npm install --silent --ignore-scripts --cache "$W/npm")
[ -s "$W/java/jsoup-1.24.1.jar" ] || curl -fsSL -o "$W/java/jsoup-1.24.1.jar" https://repo1.maven.org/maven2/org/jsoup/jsoup/1.24.1/jsoup-1.24.1.jar
/opt/homebrew/opt/openjdk/bin/javac -cp "$W/java/jsoup-1.24.1.jar" -d "$W/java/classes" "$here/java/Bench.java"
[ -d "$W/ruby/gems/nokogiri-1.20.0-arm64-darwin" ] || GEM_HOME="$W/ruby" /opt/homebrew/bin/gem install -q --no-document nokogiri -v 1.20.0
mkdir -p "$W/rust/src" && cp "$here/rust/Cargo.toml" "$W/rust/" && cp "$here/rust/src/main.rs" "$W/rust/src/"
[ -f "$here/rust/Cargo.lock" ] && cp "$here/rust/Cargo.lock" "$W/rust/"
(cd "$W/rust" && CARGO_HOME="$W/cargo" cargo +$RUST build --release -q && cp target/release/wide "$W/bin/rust")
cp "$W/rust/Cargo.lock" "$here/rust/"
mkdir -p "$W/go" && cp "$here/go/go.mod" "$here/go/main.go" "$W/go/"
(cd "$W/go" && export GOPATH="$W/gopath" GOFLAGS=-modcacherw && go mod tidy && go build -o "$W/bin/go" .)
[ -d "$W/lexbor-src" ] || git clone -q --depth 1 --branch v3.0.1 https://github.com/lexbor/lexbor.git "$W/lexbor-src"
cmake -S "$W/lexbor-src" -B "$W/lexbor-build" -DCMAKE_BUILD_TYPE=Release -DLEXBOR_BUILD_SHARED=OFF -DLEXBOR_BUILD_STATIC=ON >/dev/null
cmake --build "$W/lexbor-build" -j 8 >/dev/null
clang -O3 -flto -I "$here" -I "$W/lexbor-src/source" "$here/lexbor.c" "$W/lexbor-build/liblexbor_static.a" -o "$W/bin/lexbor"
[ -d "$W/gumbo-src" ] || git clone -q --depth 1 --branch 0.14.1 https://codeberg.org/gumbo-parser/gumbo-parser.git "$W/gumbo-src"
clang -O3 -flto -DNDEBUG -I "$here" -I "$W/gumbo-src/src" "$here/gumbo.c" "$W"/gumbo-src/src/*.c -o "$W/bin/gumbo"
GOBIN="$W/bin" GOPATH="$W/gopath" GOFLAGS=-modcacherw go install github.com/ericchiang/pup@v0.4.0
CARGO_HOME="$W/cargo" cargo +$RUST install -q htmlq --version 0.4.0 --root "$W/htmlq"
(cd "$repo" && blood build mbench.main -o "$W/bin/fibrin-bench" && blood build aloha.cli.main -o "$W/bin/fibrin")
