# Marrow against other HTML parsers, 2026-12-25 (v0.1.0)

Marrow parsed a 22-page, 39.9 MB corpus at **714 MB/s**: 2.3x lexbor, 6x to 7x html5ever and Go's
`x/net/html`, and 15x to 19x parse5 and cheerio, with the lowest peak memory of the six libraries.

The question: is a parser written in Blood fast enough to build a headless browser on? It would not
be if it lost to the C and Rust parsers one could bind to instead.

## Before the numbers

- Marrow is zero-copy: the document keeps the whole decoded input alive, and removed nodes and
  replaced strings are not reclaimed until it is dropped. That is much of its speed and memory lead.
  A long-lived document that is edited repeatedly only grows.
- One Apple M4 Max, with a 16-byte SIMD scanner. The `scalar scanner` row swaps Marrow's scanner for a
  byte loop, as a rough guide to other CPUs. The standard library and compiler still vectorize.
- Warm file cache. "Cold" is a new process, not a cold disk.
- Scripting is off in every parser.
- 22 pages fetched on one day.
- PGO is a separate row, trained on 8 of the corpus pages. No rival was built with PGO.

## Results

Warm: in one process, parse and free the document repeatedly; 5 processes per engine per page, engines
taking turns. The range is the slowest and fastest of the 5. Cold: a new process that reads one file,
parses once and exits; median of 7. Selectors: 16 of them (`SELECTORS` in
`bench/engines/marrow/main.blood`), each collecting every match on a parsed document, compiled once
except in cheerio, whose API compiles on each call.

22 pages, 39.9 MB. Load at start 6.1, at end 6.3.

| parser | corpus MB/s | range | time vs marrow (geo-mean) | spec (16.1 MB) MB/s | peak RSS on spec | empty-input RSS |
|---|--:|--:|--:|--:|--:|--:|
| **marrow** (Blood) | 714 | 659–737 | 1.00x | 621 | 67 MiB | 2 MiB |
| marrow + PGO | 868 | 839–889 | 0.84x | 767 | 67 MiB | 2 MiB |
| marrow, scalar scanner | 617 | 583–634 | 1.20x | 535 | 67 MiB | 2 MiB |
| lexbor 3.0.0 (C) | 317 | 301–340 | 2.46x | 285 | 226 MiB | 2 MiB |
| html5ever 0.40.1 + rcdom | 103 | 91–113 | 7.63x | 96 | 199 MiB | 2 MiB |
| scraper 0.29.0 (html5ever) | 115 | 111–126 | 7.08x | 109 | 165 MiB | 2 MiB |
| x/net/html 0.65.0 (Go) | 110 | 78–118 | 7.76x | 100 | 144 MiB | 5 MiB |
| parse5 8.1.1 (Node) | 47 | 38–51 | 19.49x | 42 | 471 MiB | 73 MiB |
| cheerio 1.2.0 (Node) | 37 | 36–40 | 24.58x | 34 | 736 MiB | 74 MiB |

| parser | cold: one page, process start to exit (geo-mean) | cold: spec | peak RSS (geo-mean) |
|---|--:|--:|--:|
| **marrow** (Blood) | 7.3 ms | 42 ms | 5.4 MiB |
| marrow + PGO | 6.5 ms | 41 ms | 5.2 MiB |
| marrow, scalar scanner | 7.1 ms | 67 ms | 5.4 MiB |
| lexbor 3.0.0 (C) | 8.4 ms | 119 ms | 9.4 MiB |
| html5ever 0.40.1 + rcdom | 13.3 ms | 235 ms | 8.8 MiB |
| scraper 0.29.0 (html5ever) | 13.0 ms | 182 ms | 8.6 MiB |
| x/net/html 0.65.0 (Go) | 15.0 ms | 191 ms | 11.9 MiB |
| parse5 8.1.1 (Node) | 166.6 ms | 565 ms | 104.6 MiB |
| cheerio 1.2.0 (Node) | 183.0 ms | 695 ms | 127.5 MiB |

| selector engine | 16 selectors over every page | range | time vs marrow (geo-mean) | spec |
|---|--:|--:|--:|--:|
| **marrow** (Blood) | 110.9 ms | 102.2–115.1 | 1.00x | 55.5 ms |
| marrow + PGO | 104.6 ms | 98.3–107.7 | 0.90x | 52.8 ms |
| marrow, scalar scanner | 110.7 ms | 101.2–116.3 | 1.00x | 54.5 ms |
| lexbor 3.0.0 (C) | 652.6 ms | 612.5–719.3 | 2.08x | 514.8 ms |
| scraper 0.29.0 (html5ever) | 182.8 ms | 167.3–189.4 | 1.01x | 132.0 ms |
| x/net/html 0.65.0 (Go) | 694.9 ms | 625.7–726.9 | 2.74x | 541.0 ms |
| cheerio 1.2.0 (Node) | 1935.3 ms | 1787.2–2850.5 | 12.91x | 1135.5 ms |

### Per page, warm parse, ms

| page | KB | marrow | marrow-pgo | marrow-scalar | lexbor | html5ever | scraper | go | parse5 | cheerio |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| spec | 16101 | 25.93 | 21.00 | 30.12 | 56.50 | 167.02 | 147.09 | 160.53 | 381.25 | 474.90 |
| ecma262 | 7830 | 14.96 | 12.51 | 16.10 | 33.07 | 101.58 | 87.59 | 80.02 | 179.36 | 220.61 |
| wiki-us | 3038 | 2.70 | 2.26 | 3.49 | 6.57 | 21.68 | 20.78 | 23.36 | 54.31 | 72.63 |
| wiki-ja | 2278 | 2.26 | 1.99 | 2.90 | 5.78 | 18.87 | 18.09 | 19.77 | 37.35 | 52.92 |
| wiki-ww2 | 2091 | 2.06 | 1.65 | 2.63 | 5.10 | 16.97 | 15.46 | 18.64 | 42.92 | 58.57 |
| guardian | 1494 | 0.77 | 0.67 | 0.89 | 1.75 | 7.24 | 7.24 | 6.62 | 19.93 | 36.41 |
| wiki-rust | 1086 | 1.00 | 0.86 | 1.23 | 2.55 | 8.50 | 8.01 | 9.07 | 17.93 | 23.93 |
| rustdoc | 957 | 1.41 | 1.13 | 1.61 | 3.37 | 10.53 | 9.47 | 8.79 | 19.11 | 24.02 |
| pydocs | 832 | 1.55 | 1.23 | 1.68 | 3.67 | 10.90 | 9.73 | 9.16 | 18.14 | 22.55 |
| gutenberg | 806 | 0.40 | 0.32 | 0.74 | 0.77 | 2.20 | 1.83 | 3.56 | 19.65 | 22.66 |
| wiki-countries | 777 | 0.69 | 0.57 | 0.80 | 1.82 | 5.61 | 5.33 | 5.76 | 12.07 | 17.49 |
| wiki-blood | 506 | 0.51 | 0.42 | 0.64 | 1.30 | 4.08 | 3.86 | 4.46 | 8.48 | 10.13 |
| github-pr | 443 | 0.31 | 0.27 | 0.37 | 0.74 | 2.72 | 2.70 | 2.90 | 6.84 | 7.97 |
| bbc | 383 | 0.21 | 0.19 | 0.27 | 0.43 | 1.51 | 1.47 | 1.89 | 5.72 | 6.37 |
| github-repo | 322 | 0.30 | 0.26 | 0.36 | 0.69 | 2.34 | 2.36 | 2.39 | 5.11 | 5.90 |
| cnn-lite | 257 | 0.04 | 0.03 | 0.05 | 0.15 | 0.36 | 0.34 | 0.69 | 2.93 | 3.26 |
| mdn-array | 247 | 0.19 | 0.16 | 0.23 | 0.44 | 1.62 | 1.43 | 1.51 | 3.98 | 4.35 |
| mdn | 233 | 0.23 | 0.19 | 0.25 | 0.49 | 1.75 | 1.60 | 1.55 | 4.02 | 4.25 |
| hn | 100 | 0.15 | 0.12 | 0.17 | 0.35 | 1.13 | 1.03 | 0.96 | 2.04 | 2.35 |
| lobsters | 53 | 0.08 | 0.06 | 0.09 | 0.19 | 0.65 | 0.60 | 0.54 | 0.95 | 1.16 |
| arxiv | 43 | 0.05 | 0.04 | 0.06 | 0.12 | 0.42 | 0.38 | 0.38 | 0.74 | 0.95 |
| example | 1 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.03 | 0.04 |

## Same work

Checked on every page:

- Serialized output is byte for byte the same from Marrow, lexbor and parse5. html5ever's differs only
  on the four GitHub and MDN pages, where the rcdom serializer leaves out `<template>` contents.
- All selector engines return the same match counts, except that scraper, cascadia and cheerio also
  match inside `<template>` on the two MDN pages. The DOM standard says `querySelectorAll` does not,
  and Marrow and lexbor do not.
- Scripting is off everywhere. `scraper::Html::parse_document` turns it on, so scraper's tree is built
  through `HtmlTreeSink` with it off.

## What v0.1.0's hardening cost

Each change was compared with the build before it, engines alternating, before the full run above.

| change | parse cost when first made | in the release |
|---|---|---|
| bounds on hostile markup | none measurable (715 against 723 MB/s) | none |
| SipHash for unknown names | about 3% | recovered with a small cache; about 80 ns fixed per document |
| legacy encodings | 12% (607 against 711 MB/s), from lost inlining | recovered with `@inline(always)` |
| hiding the internals | with the above, 9% under the starting build | recovered the same way |

The release measures 714 MB/s; the build before these changes measured 713 MB/s on the same pages in
an earlier run. What did not come back is size: the CLI grew from 456 KiB to 828 KiB.

## Decoders

`decode` was compared with `encoding_rs` 0.8.44 for all 40 encodings: every two-byte sequence with a
high first byte, four-byte gb18030 samples and range edges, the JIS X 0212 and ISO-2022-JP pairs, and
random bytes, whole and fed in pieces. 6570 comparisons, no differences.

## Settings

| | |
|---|---|
| Machine | Apple M4 Max, macOS 27.3.1, shared with other work |
| Load | machine shared with other work; each page waited for a 5-minute average of 6 or less before starting |
| Input | the same bytes, read into memory before timing |
| Marrow | blood 0.0.22, default release flags; PGO row trained on 8 pages of the corpus (not spec, ecma262 or the big Wikipedia ones) |
| lexbor | tag v3.0.0, CMake Release, `-O3`, static, caller built with `-flto` |
| Rust | rustc 1.100.0, `lto = "fat"`, `codegen-units = 1`, `panic = "abort"` |
| Go | go 1.27.5, default build and GC settings |
| Node | v24.24.0, default flags |

Versions were read from crates.io, npm, the Go module proxy and lexbor's GitHub releases the same day.

## Rerun it

```sh
bench/bench.sh            # fetch the pages, build every engine under /tmp, run, print the tables
```

Raw samples of this run: [`results/2026-12-25-v0.1.0.json`](results/2026-12-25-v0.1.0.json).

## What this does not show

- Anything about x86. See the scalar row for the closest thing to a hint.
- The load gate applies when a page starts, not while it runs. Engines take turns within each page, so
  noise falls on all of them, but a single page's figure can be off.
- No incremental-feed, mutation, serialization or legacy-encoding benchmarks: the corpus is all UTF-8.
- Flags tried on an earlier build and dropped: `--opt 3` made no difference; `--lto thin` was up to
  19% slower.
