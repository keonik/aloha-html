#!/bin/sh
set -eu
compat="$(cd "$(dirname "$0")" && pwd)"
. "$compat/versions.env"
W="$compat/.work"
R="$W/reports"
mkdir -p "$R" "$W/bin"
export CARGO_HOME="$W/cargo" CARGO_BUILD_JOBS=4 RUST_TEST_THREADS=1 CARGO_TARGET_DIR="$W/target"

(cd "$W/src/html5ever" && git submodule update --init -q --depth 1 rcdom/html5lib-tests)

rm -rf "$W/rust" && mkdir -p "$W/rust" && cp -R "$compat/adapters/rust/Cargo.toml" "$compat/adapters/rust/src" "$W/rust/"
(cd "$W/rust" && cargo build --release -q && cp "$W/target/release/html5ever-engine" "$W/bin/")

rm -rf "$W/html5ever-fibrin" && cp -R "$W/src/html5ever" "$W/html5ever-fibrin"
python3 -I "$compat/adapters/rust/swap.py" "$W/html5ever-fibrin" "$compat/adapters/rust"

for side in original fibrin; do
    rm -rf "$W/scraper-$side" && cp -R "$W/src/scraper" "$W/scraper-$side"
    h="$W/src/html5ever"
    [ "$side" = fibrin ] && h="$W/html5ever-fibrin"
    printf '\n[patch.crates-io]\nhtml5ever = { path = "%s/html5ever" }\nmarkup5ever = { path = "%s/markup5ever" }\n' "$h" "$h" >>"$W/scraper-$side/Cargo.toml"
done

link="-L $W/lib -C link-arg=-Wl,-rpath,$W/lib"
html5ever_tests="-p markup5ever_rcdom --test html-tree-builder --test html-tokenizer --test html-serializer --test html-driver --test html-tree-sink --test duplicate-attributes-integration"
run() {
    name="$1"; dir="$2"; shift 2
    vars=""
    while [ "$1" != -- ]; do vars="$vars $1"; shift; done
    shift
    "$compat/waitload.sh"
    (cd "$dir" && env $vars cargo test --no-fail-fast "$@" >"$R/$name.log" 2>&1) || true
    grep -q '^test ' "$R/$name.log" || { echo "$name did not run:" >&2; tail -30 "$R/$name.log" >&2; exit 1; }
}
for side in original fibrin fibrin-poison fibrin-match; do
    h="$W/src/html5ever"; s="$W/scraper-original"; flags=""; extra="FIBRIN_X=0"
    case "$side" in
        fibrin) h="$W/html5ever-fibrin"; s="$W/scraper-fibrin"; flags="$link" ;;
        fibrin-poison) h="$W/html5ever-fibrin"; s="$W/scraper-fibrin"; flags="$link"; extra="FIBRIN_POISON=1" ;;
        fibrin-match) h="$W/html5ever-fibrin"; s="$W/scraper-fibrin"; flags="$link"; extra="FIBRIN_MATCH=1" ;;
    esac
    export RUSTFLAGS="$flags" RUSTDOCFLAGS="$flags"
    run "html5ever-tree.$side" "$h" "$extra" -- $html5ever_tests
    run "html5ever-lib.$side" "$h" "$extra" -- -p html5ever
    run "scraper.$side" "$s" "$extra" --
done
