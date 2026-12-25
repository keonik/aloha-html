# Discord: Blood showcase

**Marrow**: an HTML5 parser, DOM, CSS selector engine and serializer written from scratch in Blood.
Only `std`, no C. HTML goes in, the good stuff comes out.

```
blood pkg add github:keonik/marrow@v0.1.0
```

On 22 real pages (39.9 MB), Apple M4 Max:
- parse: **714 MB/s** (lexbor 317, scraper 115, x/net/html 110, html5ever + rcdom 103, parse5 47, cheerio 37)
- peak memory on the 16 MB HTML spec: **67 MiB** (lexbor 226 MiB)
- 16 selectors over every page: **111 ms** (scraper 183, lexbor 653)
- html5lib/WPT tree construction 1967/1973 (the six misses need JavaScript), tokenizer 7042/7042 with 4 skipped

Caveats: it's zero-copy, so a document keeps its source alive and a long-lived edited one only grows. One machine with 16-byte SIMD (617 MB/s with Marrow's scanner made scalar), warm file cache, scripting off everywhere. PGO (868 MB/s) is not the headline. No scripting, layout or networking.

Writing it in Blood mostly went well. The sharp bits (inlining, visibility) are in the README.

Repo: https://github.com/keonik/marrow

Feedback wanted, especially: numbers from x86 and Linux, markup that breaks it, and anywhere the Blood could be more idiomatic.
