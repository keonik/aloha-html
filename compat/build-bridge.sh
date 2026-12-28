#!/bin/sh
set -eu
compat="$(cd "$(dirname "$0")" && pwd)"
repo="$(dirname "$compat")"
. "$compat/versions.env"
W="$compat/.work"
rm -rf "$W/aloha" && mkdir -p "$W/aloha/bridge" "$W/lib"
git -C "$repo" archive "$ALOHA_REF" | tar -x -C "$W/aloha"
cp "$compat/bridge/"*.blood "$W/aloha/bridge/"
printf 'Workspace { toolchain: "%s", members: [".", "bridge"] }\n' "$BLOOD_VERSION" >"$W/aloha/workspace.blood"
(cd "$W/aloha" && blood build fbridge --release --emit cdylib --emit-header "$W/lib/aloha.h" -o "$W/lib/libaloha.dylib")
