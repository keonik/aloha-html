# aloha-html against other HTML parsers, 2026-12-26 (v0.1.1, Blood 0.0.23)

The raw files in `results/` are as measured and use the project's earlier name.

aloha-html parsed a 22-page, 39.9 MB corpus at **777 MB/s** on Blood 0.0.23: 2.5x lexbor, 7x to 8x
html5ever and Go's `x/net/html`, and 17x to 21x parse5 and cheerio, with the lowest peak memory of
the six libraries.

The question: is a parser written in Blood fast enough to build a headless browser on? It would not
be if it lost to the C and Rust parsers one could bind to instead.

## Before the numbers

- aloha-html is zero-copy: the document keeps the whole decoded input alive, and removed nodes and
  replaced strings are not reclaimed until it is dropped. That is much of its speed and memory lead.
  A long-lived document that is edited repeatedly only grows.
- One Apple M4 Max, with a 16-byte SIMD scanner. The `scalar scanner` row swaps aloha-html's scanner for a
  byte loop, as a rough guide to other CPUs. The standard library and compiler still vectorize.
- Warm file cache. "Cold" is a new process, not a cold disk.
- Scripting is off in every parser.
- 22 pages fetched on 25 December, the same files as the v0.1.0 run.
- PGO is a separate row, trained on 8 of the corpus pages. No rival was built with PGO. The compiler
  warned that the profile left many functions uncovered.
- aloha-html and its variants are built with Blood 0.0.23.

## Results (Blood 0.0.23)

Warm: in one process, parse and free the document repeatedly; 5 processes per engine per page, engines
taking turns. The range is the slowest and fastest of the 5. Cold: a new process that reads one file,
parses once and exits; median of 7. Selectors: 16 of them (`SELECTORS` in
`bench/engines/aloha/main.blood`), each collecting every match on a parsed document, compiled once
except in cheerio, whose API compiles on each call.

22 pages, 39.9 MB. Load at start 6.0, at end 10.8.

| parser | corpus MB/s | range | time vs aloha-html (geo-mean) | spec (16.1 MB) MB/s | peak RSS on spec | empty-input RSS |
|---|--:|--:|--:|--:|--:|--:|
| **aloha-html** (Blood) | 777 | 755–798 | 1.00x | 659 | 71 MiB | 2 MiB |
| aloha-html + PGO | 926 | 896–955 | 0.83x | 808 | 71 MiB | 2 MiB |
| aloha-html, scalar scanner | 654 | 621–674 | 1.24x | 550 | 71 MiB | 2 MiB |
| lexbor 3.0.0 (C) | 308 | 279–328 | 2.55x | 256 | 226 MiB | 2 MiB |
| html5ever 0.40.1 + rcdom | 103 | 94–107 | 7.91x | 90 | 199 MiB | 2 MiB |
| scraper 0.29.0 (html5ever) | 115 | 100–120 | 7.41x | 103 | 165 MiB | 2 MiB |
| x/net/html 0.65.0 (Go) | 110 | 105–116 | 8.09x | 95 | 144 MiB | 5 MiB |
| parse5 8.1.1 (Node) | 47 | 38–50 | 20.24x | 40 | 458 MiB | 74 MiB |
| cheerio 1.2.0 (Node) | 37 | 30–39 | 26.08x | 32 | 723 MiB | 74 MiB |

| parser | cold: one page, process start to exit (geo-mean) | cold: spec | peak RSS (geo-mean) |
|---|--:|--:|--:|
| **aloha-html** (Blood) | 7.0 ms | 48 ms | 5.4 MiB |
| aloha-html + PGO | 5.9 ms | 46 ms | 5.3 MiB |
| aloha-html, scalar scanner | 6.4 ms | 48 ms | 5.3 MiB |
| lexbor 3.0.0 (C) | 7.4 ms | 87 ms | 9.4 MiB |
| html5ever 0.40.1 + rcdom | 12.4 ms | 201 ms | 8.9 MiB |
| scraper 0.29.0 (html5ever) | 12.0 ms | 195 ms | 8.6 MiB |
| x/net/html 0.65.0 (Go) | 13.9 ms | 196 ms | 11.8 MiB |
| parse5 8.1.1 (Node) | 168.8 ms | 546 ms | 104.5 MiB |
| cheerio 1.2.0 (Node) | 181.3 ms | 661 ms | 127.8 MiB |

| selector engine | 16 selectors over every page | range | time vs aloha-html (geo-mean) | spec |
|---|--:|--:|--:|--:|
| **aloha-html** (Blood) | 122.0 ms | 116.0–126.4 | 1.00x | 63.2 ms |
| aloha-html + PGO | 104.7 ms | 99.5–112.0 | 0.84x | 54.7 ms |
| aloha-html, scalar scanner | 121.6 ms | 115.7–126.5 | 0.99x | 63.3 ms |
| lexbor 3.0.0 (C) | 686.0 ms | 621.6–727.6 | 1.85x | 550.7 ms |
| scraper 0.29.0 (html5ever) | 189.2 ms | 181.7–195.1 | 0.94x | 139.6 ms |
| x/net/html 0.65.0 (Go) | 727.4 ms | 682.3–793.0 | 2.49x | 575.9 ms |
| cheerio 1.2.0 (Node) | 1985.9 ms | 1836.8–2434.7 | 11.56x | 1204.2 ms |

Scraper's total is higher than aloha-html's and its geometric mean over pages is lower: it is quicker on
many of the smaller pages and slower on the large ones.

### Per page, warm parse, ms (Blood 0.0.23)

| page | KB | aloha-html | aloha-html-pgo | aloha-html-scalar | lexbor | html5ever | scraper | go | parse5 | cheerio |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| spec | 16101 | 24.42 | 19.92 | 29.30 | 62.84 | 178.98 | 156.23 | 169.44 | 397.68 | 497.72 |
| ecma262 | 7830 | 13.39 | 11.84 | 14.53 | 33.16 | 98.12 | 86.14 | 80.41 | 181.86 | 227.54 |
| wiki-us | 3038 | 2.48 | 2.11 | 3.41 | 6.25 | 20.61 | 19.70 | 22.02 | 52.41 | 70.84 |
| wiki-ja | 2278 | 2.07 | 1.79 | 2.60 | 5.19 | 17.24 | 16.86 | 17.72 | 33.55 | 47.88 |
| wiki-ww2 | 2091 | 1.79 | 1.51 | 2.36 | 4.55 | 15.05 | 14.06 | 15.13 | 34.83 | 46.98 |
| guardian | 1494 | 0.66 | 0.57 | 0.81 | 1.54 | 6.65 | 6.24 | 5.67 | 17.55 | 31.56 |
| wiki-rust | 1086 | 0.94 | 0.78 | 1.18 | 2.37 | 7.49 | 7.10 | 8.06 | 15.83 | 22.77 |
| rustdoc | 957 | 1.18 | 0.97 | 1.34 | 2.85 | 9.20 | 8.45 | 8.61 | 17.98 | 22.71 |
| pydocs | 832 | 1.46 | 1.15 | 1.61 | 3.47 | 11.16 | 9.91 | 9.43 | 18.47 | 23.41 |
| gutenberg | 806 | 0.37 | 0.30 | 0.72 | 0.78 | 2.29 | 1.93 | 3.64 | 20.48 | 23.51 |
| wiki-countries | 777 | 0.62 | 0.53 | 0.80 | 1.76 | 5.32 | 5.71 | 5.73 | 11.32 | 17.34 |
| wiki-blood | 506 | 0.45 | 0.38 | 0.57 | 1.19 | 3.74 | 3.63 | 4.00 | 7.71 | 10.59 |
| github-pr | 443 | 0.31 | 0.27 | 0.36 | 0.71 | 2.62 | 2.46 | 2.71 | 6.72 | 7.95 |
| bbc | 383 | 0.19 | 0.17 | 0.26 | 0.42 | 1.35 | 1.28 | 1.69 | 5.36 | 6.15 |
| github-repo | 322 | 0.28 | 0.23 | 0.32 | 0.59 | 2.08 | 2.06 | 2.13 | 4.77 | 5.61 |
| cnn-lite | 257 | 0.04 | 0.03 | 0.05 | 0.15 | 0.33 | 0.33 | 0.68 | 2.82 | 3.16 |
| mdn-array | 247 | 0.18 | 0.15 | 0.25 | 0.48 | 1.71 | 1.55 | 1.56 | 4.15 | 4.59 |
| mdn | 233 | 0.22 | 0.18 | 0.24 | 0.48 | 1.76 | 1.67 | 1.50 | 3.79 | 4.29 |
| hn | 100 | 0.14 | 0.10 | 0.16 | 0.35 | 1.10 | 1.02 | 0.99 | 2.05 | 2.36 |
| lobsters | 53 | 0.07 | 0.06 | 0.08 | 0.18 | 0.64 | 0.59 | 0.55 | 0.93 | 1.12 |
| arxiv | 43 | 0.05 | 0.04 | 0.06 | 0.11 | 0.37 | 0.34 | 0.36 | 0.66 | 0.88 |
| example | 1 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 | 0.03 | 0.04 |

## Against the other new parsers (Blood 0.0.23)

Several HTML parsers appeared in the same week, most of them in Blood. A separate run, same corpus,
same rounds and load gate, parsing only. The absolute figures differ a little from the run above;
compare within a table.

| parser | corpus MB/s | range | spec MB/s | peak RSS on spec | time vs aloha-html (geo-mean) | same output as aloha-html |
|---|--:|--:|--:|--:|--:|--:|
| aloha-html | 811 | 783–816 | 700 | 71 MiB | 1.00x |  |
| lexbor | 330 | 264–335 | 294 | 226 MiB | 2.56x | 22/22 |
| html5ever | 108 | 107–110 | 100 | 199 MiB | 7.97x |  |
| parsec | 496 | 477–502 | 410 | 83 MiB | 1.48x | 20/22 |
| blood-html5 | 365 | 355–369 | 309 | 168 MiB | 2.06x | 22/22 |
| blood-browser | 328 | 309–331 | 268 | 363 MiB | 2.77x | 18/22 |
| blood-web | 260 | 260–266 | 224 | 577 MiB | 3.20x | 4/22 |
| whatwg | 88 | 87–88 | 89 | 291 MiB | 10.14x | 0/22 |

| name | source | commit |
|---|---|---|
| parsec | [parsec-web 0.4.0](https://github.com/parsec-html/parsec), Rust | crates.io |
| blood-html5 | [djgrant/blood-html5](https://github.com/djgrant/blood-html5) | `3902212` |
| blood-browser | `pkg/html` of [context-dot-dev/blood-browser](https://github.com/context-dot-dev/blood-browser) | `7930f96` |
| blood-web | `pkg/html` of [adonm/blood-web](https://github.com/adonm/blood-web) | `aed57f6` |
| whatwg | [jamesward/blood-html](https://github.com/jamesward/blood-html) | `f4854fd` |

- **This measures speed and memory, not correctness.** Their conformance was not run.
- "Same output" compares serialized HTML with aloha-html's. A difference can come from a serializer or an
  option and not from parsing; none was diagnosed.
- They do different amounts of work. Parsec and Blood Browser's parser also track things aloha-html does
  not, and Blood Browser's runs scripts in the browser it belongs to.
- blood-html5, blood-web and whatwg take `str`, so their input is decoded once outside the timed loop.
  aloha-html's time includes encoding sniffing.
- Blood Browser's parser was given a higher `max_nodes` than its default.
- Default release flags for all; nobody's was tuned.

```sh
bench/engines/build.sh && bench/blood-parsers/build.sh
python3 -I bench/blood-parsers/run.py /tmp/others.json
```

Raw samples: [`results/2026-12-26-blood-parsers.json`](results/2026-12-26-blood-parsers.json). The
method is `bench/blood-parsers/`.

## Peak memory: 67 MiB, then 102, now 71

v0.1.0 peaked at 67 MiB on the 16 MB HTML spec on Blood 0.0.22. The same code on 0.0.23 peaked at
102 MiB ([raw](results/2026-12-26-v0.1.0-first-comparison.json)).

- aloha-html reserved one node slot per 24 input bytes. The spec has a node every 21.6 bytes, so the node
  array grew once, from about 32 MB to 48 MB.
- Blood 0.0.22 grew it with `realloc`. On macOS, Blood 0.0.23 grows any block over 2 MiB by
  allocating, copying and freeing (`DARWIN_REALLOC_MAX_BYTES` in `std/rt/buf.blood`), so both copies
  are resident at once.
- v0.1.1 reserves one slot per 16 bytes, more than the densest corpus page needs (18.2). Nothing
  grows, and the unused capacity is never touched.

71 MiB is 4 MiB above the 0.0.22 figure; that remainder was not chased. A page with a node more
often than every 16 bytes, or a streaming `Parser`, which cannot know the size, still grows and pays
for the copy.

## Same work

Checked on every page with v0.1.1:

- Serialized output is byte for byte the same from aloha-html, lexbor and parse5. html5ever's differs only
  on the four GitHub and MDN pages, where the rcdom serializer leaves out `<template>` contents.
- All selector engines return the same match counts, except that scraper, cascadia and cheerio also
  match inside `<template>` on the two MDN pages. The DOM standard says `querySelectorAll` does not,
  and aloha-html and lexbor do not.
- Scripting is off everywhere. `scraper::Html::parse_document` turns it on, so scraper's tree is built
  through `HtmlTreeSink` with it off.

## What moving to Blood 0.0.23 changed

The v0.1.0 code was built with both toolchains and run alternately.

- Parsing got about 7% faster (732 against 686 MB/s,
  [raw](results/2026-12-26-v0.1.0-first-comparison.json)).
- Selectors got about 5% to 10% slower on the three pages checked by hand (no raw file). The table
  above has 122 ms against 111 ms in the [v0.1.0 run](results/2026-12-25-v0.1.0.json), a different day.
  Not investigated.

## What v0.1.0's hardening cost (Blood 0.0.22)

Each change was compared with the build before it, engines alternating, before the full run above.

| change | parse cost when first made | in the release |
|---|---|---|
| bounds on hostile markup | none measurable (715 against 723 MB/s) | none |
| SipHash for unknown names | about 3% | recovered with a small cache; about 80 ns fixed per document |
| legacy encodings | 12% (607 against 711 MB/s), from lost inlining | recovered with `@inline(always)` |
| hiding the internals | with the above, 9% under the starting build | recovered the same way |

v0.1.0 measured 714 MB/s; the build before these changes measured 713 MB/s on the same pages in
an earlier run. What did not come back is size: the CLI grew from 456 KiB to 828 KiB.

## Decoders (Blood 0.0.23)

`decode` was compared with `encoding_rs` 0.8.44 for all 40 encodings: every single byte, every
two-byte sequence with a high first byte, random bytes, four-byte gb18030 samples, and the JIS X 0212
and ISO-2022-JP pairs. Each case was also fed to the streaming parser a few bytes at a time. 23590
cases, no differences.

```sh
cargo run --release --manifest-path tools/encdiff/Cargo.toml > /tmp/cases.bin
blood run conform.main -- decoders /tmp/cases.bin
```

## Settings

| | |
|---|---|
| Machine | Apple M4 Max, macOS 27.3, shared with other work |
| Load | each page waited for a 5-minute average of 6 or less before starting |
| Input | the same bytes, read into memory before timing |
| aloha-html | Blood 0.0.23, default release flags; PGO row trained on 8 pages of the corpus (not spec, ecma262 or the big Wikipedia ones) |
| lexbor | tag v3.0.0, CMake Release, `-O3`, static, caller built with `-flto` |
| Rust | rustc 1.100.0, `lto = "fat"`, `codegen-units = 1`, `panic = "abort"` |
| Go | go 1.27.5, default build and GC settings |
| Node | v24.24.0, default flags |

## Rerun it

```sh
bench/bench.sh            # fetch the pages, build every engine under /tmp, run, print the tables
```

Raw samples of this run: [`results/2026-12-26-v0.1.1.json`](results/2026-12-26-v0.1.1.json).

## What this does not show

- Anything about x86. See the scalar row for the closest thing to a hint.
- The load gate applies when a page starts, not while it runs. Load was 10.8 at the end of the main
  run. Engines take turns within each page, so noise falls on all of them, but a single page's figure
  can be off.
- No incremental-feed, mutation, serialization or legacy-encoding benchmarks: the corpus is all UTF-8.
- Flags tried on an earlier build (Blood 0.0.22) and dropped: `--opt 3` made no difference;
  `--lto thin` was up to 19% slower.
