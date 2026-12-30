# Discord: Blood showcase

**aloha-html**: an HTML5 parser, DOM, CSS selector engine and serializer written from scratch in Blood.
Only `std`, no C. A parser and nothing else: no browser, no network. HTML goes in, the good stuff comes out.

```
blood pkg add github:keonik/aloha-html@v0.3.1 --name aloha
```

On 4,000 random Common Crawl pages (782.3 MB), aloha-html 0.3.0, Apple M4 Max, Blood 0.0.23, parsers told the input is UTF-8:
- parse: **1,887 MB/s**, **2.4x lexbor** at its best build (LTO, one reused document: 786). scraper 246, html5ever + rcdom 224, parse5 72
- same tree as html5ever on 3,993 pages, as parse5 on 3,973
- html5lib/WPT tree construction 1967/1973 (the six misses need JavaScript), tokenizer 7042/7042 with 4 skipped

Older figures, v0.1.1 on 22 pages, lexbor 3.0.0 without LTO: 71 MiB peak on the 16 MB HTML spec (lexbor 226), 16 selectors over every page 122 ms (scraper 189, lexbor 686; scraper also matches inside `<template>`, so not the same work).

Others are writing HTML parsers in Blood too. The 22 pages, a separate run, v0.1.1, parse MB/s: aloha-html 811, djgrant/blood-html5 365, the one inside Blood Browser 328, adonm/blood-web 260, jamesward/blood-html 88. Parsec (Rust) 496. I did not check their conformance, and some of them do more than parse.

Caveats: it's zero-copy, so a document keeps its source alive and a long-lived edited one only grows. One machine with 16-byte SIMD (v0.1.1 on 22 pages: 654 MB/s with the scanner made scalar), warm file cache, scripting off everywhere. PGO (926 MB/s there) is not the headline. No scripting, layout or networking.

Writing it in Blood mostly went well. The sharp bits (inlining, visibility, memory growth) are in the README.

Repo: https://github.com/keonik/aloha-html

Feedback wanted, especially: numbers from x86 and Linux, markup that breaks it, and anywhere the Blood could be more idiomatic.
