#!/bin/sh
# Fetches the benchmark corpus into bench/corpus (not committed: other people's pages).
set -eu
dir="$(dirname "$0")/corpus"
mkdir -p "$dir"
failed=0
while read -r name url; do
    [ -s "$dir/$name.html" ] && continue
    curl -fsSL --compressed --max-time 90 -A 'fibrin-bench/0.1' -o "$dir/$name.part" "$url" && mv "$dir/$name.part" "$dir/$name.html" && continue
    rm -f "$dir/$name.part"
    echo "failed: $name" >&2
    failed=1
done <<'URLS'
spec https://html.spec.whatwg.org/
ecma262 https://tc39.es/ecma262/
wiki-ww2 https://en.wikipedia.org/wiki/World_War_II
wiki-us https://en.wikipedia.org/wiki/United_States
wiki-rust https://en.wikipedia.org/wiki/Rust_(programming_language)
wiki-countries https://en.wikipedia.org/wiki/List_of_countries_by_population_(United_Nations)
wiki-blood https://en.wikipedia.org/wiki/Blood
wiki-ja https://ja.wikipedia.org/wiki/%E6%97%A5%E6%9C%AC
github-repo https://github.com/rust-lang/rust
github-pr https://github.com/rust-lang/rust/pull/100000
cnn-lite https://lite.cnn.com/
bbc https://www.bbc.com/news
guardian https://www.theguardian.com/international
hn https://news.ycombinator.com/item?id=8863
lobsters https://lobste.rs/
mdn https://developer.mozilla.org/en-US/docs/Web/HTML/Element
pydocs https://docs.python.org/3/library/stdtypes.html
rustdoc https://doc.rust-lang.org/std/vec/struct.Vec.html
mdn-array https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array
arxiv https://arxiv.org/abs/1706.03762
gutenberg https://www.gutenberg.org/files/1342/1342-h/1342-h.htm
example https://example.com/
URLS
exit "$failed"
