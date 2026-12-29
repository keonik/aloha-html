# Discord: Blood showcase

**aloha-html**: an HTML5 parser, DOM, CSS selector engine and serializer written from scratch in Blood.
Only `std`, no C. A parser and nothing else: no browser, no network. HTML goes in, the good stuff comes out.

```
blood pkg add github:keonik/aloha-html@v0.3.0 --name aloha
```

On 22 real pages (39.9 MB), aloha-html v0.1.1, Apple M4 Max, Blood 0.0.23, lexbor 3.0.0 without LTO:
- parse: **777 MB/s** (lexbor 308, scraper 115, x/net/html 110, html5ever + rcdom 103, parse5 47, cheerio 37)
- peak memory on the 16 MB HTML spec: **71 MiB** (lexbor 226 MiB)
- 16 selectors over every page: **122 ms** (scraper 189, lexbor 686). Not the same work: scraper also matches inside `<template>`

At v0.3.0, against lexbor 3.0.1's best measured build (LTO, one reused document), parsing those 22 pages is **2.3x** (927 to 405 MB/s).

Conformance at v0.3.0: html5lib/WPT tree construction 1967/1973 (the six misses need JavaScript), tokenizer 7042/7042 with 4 skipped.

Others are writing HTML parsers in Blood too. Same pages, a separate run, Blood 0.0.23, parse MB/s: aloha-html 811, djgrant/blood-html5 365, the one inside Blood Browser 328, adonm/blood-web 260, jamesward/blood-html 88. Parsec (Rust) 496. I did not check their conformance, and some of them do more than parse.

Caveats: it's zero-copy, so a document keeps its source alive and a long-lived edited one only grows. One machine with 16-byte SIMD (654 MB/s with aloha-html's scanner made scalar, Blood 0.0.23), warm file cache, scripting off everywhere. PGO (926 MB/s, Blood 0.0.23) is not the headline. No scripting, layout or networking.

Writing it in Blood mostly went well. The sharp bits (inlining, visibility, memory growth) are in the README.

Repo: https://github.com/keonik/aloha-html

Feedback wanted, especially: numbers from x86 and Linux, markup that breaks it, and anywhere the Blood could be more idiomatic.
