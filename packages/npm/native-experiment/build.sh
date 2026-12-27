#!/bin/sh
# macOS arm64 only. The other platforms would each need their own build of this.
set -eu
here="$(cd "$(dirname "$0")" && pwd)"
cd "$here/../../.."
blood build mjs --emit staticlib --emit-header "$here/mjs.h" -o "$here/libmjs.a"
node_include="$(node -p 'require("node:path").resolve(process.execPath, "../../include/node")')"
clang -O3 -bundle -undefined dynamic_lookup -I "$node_include" -I "$here" "$here/shim.c" "$here/libmjs.a" -o "$here/fibrin.node"
strip -x "$here/fibrin.node"
