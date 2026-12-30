# X

## Main post

aloha-html: an HTML5 parser, DOM and CSS selector engine written from scratch in Blood.

1,887 MB/s on 4,000 random Common Crawl pages: 2.4x lexbor at its best build (LTO, one reused document).

0.3.0, zero-copy, one M4 Max. Caveats in the README.

https://github.com/keonik/aloha-html

## Thread (optional)

**1/**
Parse speed on 782.3 MB of real pages, input known to be UTF-8, MB/s:

aloha-html 0.3.0 1,887
lexbor (C), LTO, reused document 786
lexbor, LTO 765
lexbor, no LTO 716
scraper (Rust) 246
html5ever + rcdom (Rust) 224
parse5 (Node) 72

**2/**
On Blood 0.0.23:
Tree construction: 1967/1973. The six misses all need JavaScript.
Tokenizer: 7042/7042, 4 skipped.
Same tree as html5ever on 3,993 of 4,000 pages.
Every WHATWG encoding, 0 differences from encoding_rs in 23590 cases.

**3/**
The honest part: it's zero-copy, so a document keeps its source alive and a long-lived, much-edited one only grows. One Apple M4 Max, warm file cache, scripting off everywhere, one crawl's captures.

**4/**
v0.1.1 on 22 pages: 777 MB/s, scalar scanner 654, PGO 926.
Method and raw data: bench/cc/RESULTS.md

**5/**
Other new parsers, those 22 pages, a separate run, v0.1.1, MB/s:

aloha-html 811
parsec (Rust) 496
blood-html5 365
Blood Browser's 328
blood-web 260
whatwg 88

Some do more than parse. I did not check their conformance.
