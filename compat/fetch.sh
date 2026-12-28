#!/bin/sh
set -eu
compat="$(cd "$(dirname "$0")" && pwd)"
. "$compat/versions.env"
S="$compat/.work/src"
mkdir -p "$S"
fetch() {
    d="$S/$1"
    if [ "$(git -C "$d" rev-parse HEAD 2>/dev/null || true)" != "$3" ]; then
        rm -rf "$d" && git init -q "$d"
        git -C "$d" fetch -q --depth 1 "$2" "$3"
        git -C "$d" checkout -q FETCH_HEAD
        git -C "$d" remote add origin "$2"
    fi
    [ "$(git -C "$d" rev-parse HEAD)" = "$3" ] || { echo "$1 is not at $3" >&2; exit 1; }
}
fetch html5lib-tests https://github.com/html5lib/html5lib-tests "$HTML5LIB_TESTS"
fetch parse5 https://github.com/inikulin/parse5 "$PARSE5_REF"
fetch cheerio https://github.com/cheeriojs/cheerio "$CHEERIO_REF"
fetch htmlparser2 https://github.com/fb55/htmlparser2 "$HTMLPARSER2_REF"
fetch domhandler https://github.com/fb55/domhandler "$DOMHANDLER_REF"
fetch html5ever https://github.com/servo/html5ever "$HTML5EVER_REF"
fetch scraper https://github.com/rust-scraper/scraper "$SCRAPER_REF"
fetch net https://github.com/golang/net "$XNET_REF"
fetch lexbor https://github.com/lexbor/lexbor "$LEXBOR_REF"
git -C "$S/parse5" submodule update --init -q --depth 1
git -C "$S/html5ever" submodule update --init -q --depth 1 rcdom/html5lib-tests
