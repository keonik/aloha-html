# X

## Main post

Marrow: an HTML5 parser, DOM and CSS selector engine written from scratch in Blood.

714 MB/s on 22 real pages. 2.3x lexbor. 67 MiB peak on the HTML spec, against lexbor's 226.

Zero-copy, one M4 Max. Caveats in the README.

https://github.com/keonik/marrow

## Thread (optional)

**1/**
Parse speed on 39.9 MB of real pages:

marrow 714 MB/s
lexbor (C) 317
scraper (Rust) 115
x/net/html (Go) 110
html5ever + rcdom (Rust) 103
parse5 (Node) 47
cheerio (Node) 37

**2/**
Tree construction: 1967/1973. The six misses all need JavaScript.
Tokenizer: 7042/7042, 4 skipped.
Every WHATWG encoding, 0 differences from encoding_rs in 6570 comparisons.

**3/**
The honest part: it's zero-copy, so a document keeps its source alive and a long-lived, much-edited one only grows. One Apple M4 Max, warm file cache, scripting off everywhere, 22 pages.

**4/**
Scalar scanner: 617 MB/s. With PGO: 868. Neither is the headline.
Reproduce it with one command: bench/bench.sh
