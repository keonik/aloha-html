#!/bin/sh
set -eu
compat="$(cd "$(dirname "$0")" && pwd)"
repo="$(dirname "$compat")"
. "$compat/versions.env"
W="$compat/.work"
rm -rf "$W/fibrin" && mkdir -p "$W/fibrin/bridge" "$W/lib"
git -C "$repo" archive "$FIBRIN_REF" | tar -x -C "$W/fibrin"
cp "$compat/bridge/"*.blood "$W/fibrin/bridge/"
printf 'Workspace { toolchain: "%s", members: [".", "bridge"] }\n' "$BLOOD_VERSION" >"$W/fibrin/workspace.blood"
(cd "$W/fibrin" && blood build fbridge --release --emit cdylib --emit-header "$W/lib/fibrin.h" -o "$W/lib/libfibrin.dylib")
