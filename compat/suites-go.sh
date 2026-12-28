#!/bin/sh
set -eu
compat="$(cd "$(dirname "$0")" && pwd)"
W="$compat/.work"
R="$W/reports"
mkdir -p "$R" "$W/bin" "$W/xnet-engine"
export GOPATH="$W/gopath" GOCACHE="$W/gocache" GOFLAGS="-modcacherw -p=4" GOMAXPROCS=4 CGO_ENABLED=1

cp "$compat/adapters/go/engine/main.go" "$W/xnet-engine/"
printf 'module engine\n\ngo 1.26.0\n\nrequire golang.org/x/net v0.65.0\n\nreplace golang.org/x/net => ../src/net\n' >"$W/xnet-engine/go.mod"
(cd "$W/xnet-engine" && go mod tidy >/dev/null 2>&1 && go build -o "$W/bin/xnet-engine" .)

rm -rf "$W/net-fibrin" && cp -R "$W/src/net" "$W/net-fibrin"
python3 -I - "$W/net-fibrin/html/parse.go" <<'PY'
import sys
path = sys.argv[1]
source = open(path).read()
for name in ("ParseWithOptions", "ParseFragmentWithOptions"):
    needle = f"\nfunc {name}("
    assert source.count(needle) == 1, name
    source = source.replace(needle, f"\nfunc unused{name}(")
open(path, "w").write(source)
PY
cp "$compat/adapters/go/zz_fibrin.go" "$W/net-fibrin/html/"
python3 -I - "$W/net-fibrin/html/zz_fibrin.go" <<'PY'
import sys
path = sys.argv[1]
source = open(path).read()
preamble = """/*
#cgo CFLAGS: -I${SRCDIR}/../../lib
#cgo LDFLAGS: -L${SRCDIR}/../../lib -lfibrin -Wl,-rpath,${SRCDIR}/../../lib
#include "fibrin.h"
*/
"""
needle = 'import "C"\n'
assert source.count(needle) == 1
open(path, "w").write(source.replace(needle, preamble + needle))
PY

run() {
    name="$1"; dir="$2"; shift 2
    (cd "$dir" && env "$@" go test -count=1 -json ./html/ >"$R/$name.json" 2>"$R/$name.log") || true
    grep -q '"Action":"pass"' "$R/$name.json" || { echo "$name did not run:" >&2; head -20 "$R/$name.log" "$R/$name.json" >&2; exit 1; }
}
run xnet.original "$W/src/net"
run xnet.fibrin "$W/net-fibrin"
run xnet.fibrin-poison "$W/net-fibrin" FIBRIN_POISON=1
run xnet.fibrin-match "$W/net-fibrin" FIBRIN_MATCH=1
