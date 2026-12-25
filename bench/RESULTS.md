# Marrow against other HTML parsers, 2026-12-25

Marrow parsed a 22-page, 39.9 MB corpus at **713 MB/s**, 2.3x lexbor, 6x to 7x html5ever and Go's
`x/net/html`, and 15x to 20x parse5 and cheerio, with the lowest peak memory of the six libraries.

The question: is a parser written in Blood fast enough to build a headless browser on? It would not
be if it lost to the C and Rust parsers one could bind to instead.

## Results

### Warm parsing

In one process, parse and free the document, repeatedly. Median of 5 processes per engine per page;
the range is the slowest and fastest of those 5.

| parser | corpus MB/s | range | time vs marrow (geo-mean of pages) | spec (16.1 MB) MB/s | peak RSS on spec |
|---|--:|--:|--:|--:|--:|
| **marrow** (Blood) | **713** | 672–733 | 1.00x | **613** | **67 MiB** |
| marrow + PGO | 876 | 830–894 | 0.81x | 760 | 67 MiB |
| lexbor 3.0.0 (C) | 311 | 293–323 | 2.54x | 277 | 226 MiB |
| scraper 0.29.0 (html5ever) | 114 | 111–119 | 7.20x | 107 | 165 MiB |
| x/net/html 0.65.0 (Go) | 106 | 101–112 | 8.24x | 102 | 144 MiB |
| html5ever 0.40.1 + rcdom | 103 | 86–106 | 7.76x | 94 | 199 MiB |
| parse5 8.1.1 (Node) | 46 | 44–48 | 20.30x | 41 | 461 MiB |
| cheerio 1.2.0 (Node) | 36 | 33–37 | 26.48x | 34 | 732 MiB |

### Cold start

A new process that reads one file, parses it once and exits. Median of 7 runs, OS file cache warm
(purging it needs root).

| parser | one page (geo-mean of pages) | spec | peak RSS (geo-mean) | RSS on empty input |
|---|--:|--:|--:|--:|
| **marrow** | 7.1 ms | 42 ms | 5.1 MiB | 2 MiB |
| marrow + PGO | 6.6 ms | 38 ms | 5.0 MiB | 2 MiB |
| lexbor | 7.9 ms | 84 ms | 9.4 MiB | 2 MiB |
| scraper | 12.4 ms | 186 ms | 8.6 MiB | 2 MiB |
| html5ever + rcdom | 12.6 ms | 207 ms | 8.9 MiB | 2 MiB |
| x/net/html | 14.7 ms | 194 ms | 11.9 MiB | 5 MiB |
| parse5 | 180.8 ms | 600 ms | 103.9 MiB | 74 MiB |
| cheerio | 188.8 ms | 698 ms | 127.8 MiB | 74 MiB |

### Selectors

Sixteen selectors, each collecting every match, on an already parsed document
(the list is `SELECTORS` in `mbench.blood`). Selectors are compiled once, except in cheerio, whose
API compiles on each call.

| engine | all 22 pages, summed | range | time vs marrow (geo-mean of pages) | spec |
|---|--:|--:|--:|--:|
| **marrow** | **113 ms** | 111–116 | 1.00x | 56.5 ms |
| marrow + PGO | 105 ms | 102–108 | 0.90x | 53.3 ms |
| scraper | 188 ms | 185–195 | 1.01x | 137 ms |
| lexbor | 673 ms | 644–714 | 2.06x | 537 ms |
| x/net/html + cascadia 1.3.5 | 718 ms | 648–729 | 2.72x | 566 ms |
| cheerio | 1913 ms | 1800–2005 | 12.50x | 1145 ms |

Marrow and scraper are level on a typical page (1.01x); Marrow's lead is on large ones.

## Same work

Checked before timing, on every page:

- Serialized output is byte for byte the same from Marrow, lexbor and parse5. html5ever's differs
  only on the four GitHub and MDN pages, where the rcdom serializer leaves out `<template>` contents.
- All selector engines return the same match counts, except: scraper, cascadia and cheerio also match
  inside `<template>` on the two MDN pages (the DOM standard says `querySelectorAll` does not, and
  Marrow and lexbor do not).
- Scripting is off in every parser. `scraper::Html::parse_document` turns it on, so scraper's tree is
  built through `HtmlTreeSink` with it off.

## Settings

| | |
|---|---|
| Machine | Apple M4 Max, macOS 27.3.1, shared with other work |
| Load | 5-minute average 5.5 at start, 6.5 at end; each page waited for 6 or less before starting |
| Input | the same bytes, read into memory before timing |
| Marrow | blood 0.0.22, default release flags; PGO row trained on 8 pages of the corpus (not spec, ecma262 or the big Wikipedia ones) |
| lexbor | tag v3.0.0, CMake Release, `-O3`, static, caller built with `-flto` |
| Rust | rustc 1.100.0, `lto = "fat"`, `codegen-units = 1`, `panic = "abort"` |
| Go | go 1.27.5, default build and GC settings |
| Node | v24.24.0, default flags |

Versions were read from crates.io, npm, the Go module proxy and lexbor's GitHub releases the same day.

## Rerun it

```sh
bench/fetch.sh                       # the corpus; not committed
bench/engines/build.sh               # everything goes under /tmp/bh-rivals
python3 -I bench/run.py out.json
python3 -I bench/report.py out.json  # also prints the per-page table
```

Raw samples: `bench/results/2026-12-25-m-series.json`.

## What this does not show

- One Apple Silicon machine. Marrow's scanner uses 16-byte SIMD; nothing here says how it does on x86.
- The load gate applies when a page starts, not while it runs. Engines take turns within each page, so
  noise falls on all of them, but a single page's figure can be off (Go on `wiki-ja` looks high).
- Marrow is zero-copy: text and attribute values point into the input buffer. That is much of its
  speed and memory lead, and it keeps the whole source alive as long as the document.
- No incremental-feed, mutation or serialization benchmarks.
- The corpus is 22 pages fetched on one day. Yours will differ.
- Flags tried and dropped: `--opt 3` made no difference; `--lto thin` was up to 19% slower.
