# X

## Main post

aloha-html: an HTML5 parser, DOM and CSS selector engine written from scratch in Blood.

v0.1.1: 777 MB/s on 22 real pages, 2.5x lexbor (no LTO). 71 MiB peak on the HTML spec, vs lexbor's 226 (Blood 0.0.23).

Zero-copy, one M4 Max. Caveats in the README.

https://github.com/keonik/aloha-html

## Thread (optional)

**1/**
Parse speed on 39.9 MB of real pages, v0.1.1, lexbor without LTO, MB/s:

aloha-html (Blood 0.0.23) 777
lexbor (C) 308
scraper (Rust) 115
x/net/html (Go) 110
html5ever + rcdom (Rust) 103
parse5 (Node) 47
cheerio (Node) 37

**2/**
On Blood 0.0.23:
Tree construction: 1967/1973. The six misses all need JavaScript.
Tokenizer: 7042/7042, 4 skipped.
Every WHATWG encoding, 0 differences from encoding_rs in 23590 cases.

**3/**
The honest part: it's zero-copy, so a document keeps its source alive and a long-lived, much-edited one only grows. One Apple M4 Max, warm file cache, scripting off everywhere, 22 pages.

**4/**
Blood 0.0.23, scalar scanner: 654 MB/s. With PGO: 926. Neither is the headline.
Reproduce it with one command: bench/bench.sh

**5/**
Other new parsers, same pages, a separate run, MB/s (Blood 0.0.23):

aloha-html 811
parsec (Rust) 496
blood-html5 365
Blood Browser's 328
blood-web 260
whatwg 88

Some do more than parse. I did not check their conformance.
