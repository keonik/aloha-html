#!/bin/sh
# Builds the newer HTML parsers, each at the commit measured, under $OTHERS (default /tmp/bh-others).
# Needs blood (the toolchain below), cargo and git. Nothing is installed outside $OTHERS.
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
O="${OTHERS:-/tmp/bh-others}"
toolchain=0.0.23
mkdir -p "$O/bin" "$O/src"

fetch() { # name repo commit
    [ -d "$O/src/$1" ] && return
    git init -q "$O/src/$1"
    git -C "$O/src/$1" fetch -q --depth 1 "https://github.com/$2" "$3"
    git -C "$O/src/$1" checkout -q FETCH_HEAD
}
fetch blood-html5 djgrant/blood-html5 3902212f83c9494e582001c214d1217f786298c8
fetch blood-browser context-dot-dev/blood-browser 7930f96fe879378198cea02b83ea434246986418
fetch blood-web adonm/blood-web aed57f63ae312d994bda555b63ff7c05406bccbe
fetch whatwg jamesward/blood-html f4854fdc2ccea465f59b192da355bd1fca52f0cf

build() { # name dependencies member...
    name="$1" deps="$2"
    shift 2
    w="$O/build/$name"
    mkdir -p "$w/mbench"
    cp "$here/$name.blood.in" "$w/mbench/main.blood"
    printf 'Package { name: "mbench", version: "0.1.0", entry: "mbench.main", deps: [%s] }\n' "$deps" >"$w/mbench/package.blood"
    members='"mbench"'
    for m in "$@"; do members="$members, \"$m\""; done
    printf 'Workspace { toolchain: "%s", members: [%s] }\n' "$toolchain" "$members" >"$w/workspace.blood"
    (cd "$w" && blood pkg lock >/dev/null && blood build mbench.main -o "$O/bin/$name")
}

copy() { # from to
    mkdir -p "$2"
    cp "$1"/*.blood "$2/"
    rm -f "$2"/*_tests.blood
}

copy "$O/src/blood-html5" "$O/build/blood-html5/html5"
build blood-html5 'Dep { name: "html5" }' html5

for p in base dom html; do copy "$O/src/blood-browser/pkg/$p" "$O/build/blood-browser/$p"; done
build blood-browser 'Dep { name: "html" }, Dep { name: "dom" }, Dep { name: "base" }' base dom html

copy "$O/src/blood-web/pkg/html" "$O/build/blood-web/html"
build blood-web 'Dep { name: "html" }' html

copy "$O/src/whatwg" "$O/build/whatwg/whatwg"
# `toolchain` may only be named by a workspace.
sed -i '' '/toolchain:/d' "$O/build/whatwg/whatwg/package.blood"
build whatwg 'Dep { name: "whatwg" }' whatwg

rm -rf "$O/build/parsec" && cp -R "$here/parsec" "$O/build/parsec"
(cd "$O/build/parsec" && CARGO_HOME="$O/cargo" CARGO_TARGET_DIR="$O/target" cargo build --release --locked -q)
cp "$O/target/release/parsec-bench" "$O/bin/parsec"
