# Routes to the claims aloha-html cannot make yet

The claims are those listed as "not to make" after the run of 4,000 Common Crawl pages
(`bench/cc/RESULTS.md`, aloha-html 0.2.1, 27 December 2026). Evidence and commands: `bench/claims/`.
Numbers not in `bench/cc/RESULTS.md` are unchecked until I Bench has checked them.
Timed figures were taken on the M4 Max under the shared run lock, at 1-minute load 4.3 to 7.8.

## Verdicts

| claim | verdict | evidence | what it would take |
|---|---|---|---|
| "Parses the web correctly" | Leave unclaimed. Claim the measurement: on 5,000 random pages, no disagreement traced to a aloha-html fault | Every differing page shrunk and judged against the standard; html5ever or parse5 is behind it in each | A proof no sample gives. A fault all three share would not show |
| "Identical trees to html5ever and parse5" | Leave unclaimed; they lag the standard. With `processing_instructions: false`, "the same tree as html5ever on 3,999 of 4,000 pages" is measurable | 3,999/4,000 and 1,000/1,000 (html5ever), 3,979/4,000 and 995/1,000 (parse5) | html5ever and parse5 adopting processing instructions and customizable `<select>` |
| "Fastest queries" | Leave unclaimed: scraper is still quicker at tables. Claimable for selectors: ahead of scraper in all three rounds, by 1% to 7% | Parsed document: tables 29.9 ms to scraper's 27.1, selectors 128.0 to 135.2, links 48.4 to 51.3 | Tables: cheaper tree walking. With the parse included aloha-html is already first by over 2x |
| "Starts fastest" | Leave unclaimed: level with lexbor for a whole process. A first parse inside a running process is claimable | Start to exit 1.52 ms each; first parse 119 µs to lexbor's 266 | Less start-up work in the Blood runtime, which an empty program pays too |
| "Uses far less memory" | Fixable on large pages only | 1.05x less than lexbor under 16 KB, 1.45x over 1 MB | A smaller node record; about 1.9x is the ceiling at today's slopes without it |
| "1.5 GB/s" | Measure better: give it with a page size | 655 MB/s under 16 KB to 2,693 MB/s over 1 MB; 762 to 1,872 on three other page sets, 2.4x to 2.7x lexbor on each | Publish the table by size, and give the ratio to lexbor rather than one speed |
| "A random sample of the web" | Measure better: say "of one Common Crawl crawl's captures" | The sample is already random and reproducible; intervals below | A traffic- or domain-weighted population, which Common Crawl's index does not give |
| x86, Linux, scripting, threads | Correct: claimable for Linux x86-64 and arm64. Fast on x86: leave unclaimed until measured | See "What runs where" | An x86 machine for speed; costed below |

## Correct on the web, and identical trees

Of the 4,000 pages, 28 build a tree that differs from html5ever's or parse5's. Each was shrunk to the
smallest input that still differs (`bench/claims/minimised.json`).

| pages | smallest input | differs from | who departs from the standard |
|--:|---|---|---|
| 18 | `<select><i>` | parse5 | parse5 drops the element. The standard no longer has an "in select" mode |
| 6 | `<?` | both | html5ever and parse5 make a comment. The standard has processing instruction states |
| 1 | `<svg><feDropShadow>` | parse5 | parse5 writes `fedropshadow`; the SVG name table has `feDropShadow` |
| 1 | `<script></script>` then U+FEFF then `b` | html5ever | html5ever drops a U+FEFF that starts any chunk fed to its tokenizer (`discard_bom` in `tokenizer/mod.rs`, 0.40.1) |
| 2 | U+FEFF U+FEFF | parse5 | Neither: decoding strips one byte order mark, and parse5 takes a string that has not been decoded |

A further page (1704) differs only between its original bytes and the UTF-8 copy: it declares no
encoding, aloha-html takes windows-1252 and the harness's detector took windows-1251.

So aloha-html needed no fix. The second sample (1,000 pages of CC-MAIN-2026-47, seed 20261228) gives the
same: html5ever differs on 2 pages and parse5 on 7, all processing instructions, `<select>` or
`feDropShadow`.

Random markup (`fuzzdiff.py`, 45,000 documents, without `<?` and `<select>`) found one more
disagreement with both: `<template><table><form>` keeps the `form` in aloha-html. The standard ignores
it only when the parser is *not* parsing template contents, so aloha-html is right and both lag.

Conformance suites are I Bench's (`compat/`, merged in #12), one runner for all engines, on 0.2.1:

| suite | cases | aloha-html | parse5 8.1.1 | html5ever 0.40.1 | lexbor 3.0.0 |
|---|--:|--:|--:|--:|--:|
| tree construction, web-platform-tests `078ddfb` | 1973 | 1967 | 1836 | 1863 | 1870 |
| tree construction, html5lib-tests `a9f4496` (older standard) | 1764 | 1743 | 1764 | 1746 | 1747 |
| tokenizer, html5lib-tests `c5495c5` | 7042 | 7042 | 7014 | 7014 | 7014 |

Never give the first row without the second. aloha-html's 6 misses in the first need a JavaScript
engine; its 21 in the second are newer behaviour (4 processing instructions, 17 `<select>`). parse5's
own test suite run through a bridge to aloha-html also has 22 failures I Bench labels "other", which
neither run has explained.

## Queries

Corpus milliseconds on already parsed documents, 4,000 pages, three rounds (`bench/claims/timed.md`).
"Stack" is the branch this one sits on (#6, #8, #10); "this" adds the tag-name reject.

| | 0.2.1 | stack | this | lexbor | scraper | this / scraper, per round |
|---|--:|--:|--:|--:|--:|---|
| links | 51.1 | 53.3 | 48.4 | 65.6 | 51.3 | 0.93 to 1.01 |
| tables | 32.5 | 33.7 | 29.9 | 45.9 | 27.1 | 1.09 to 1.15 |
| selectors | 145.4 | 151.7 | 128.0 | 218.2 | 135.2 | 0.93 to 0.99 |

All builds return the same counts and bytes on every page.

The profile: time goes to walking the tree and to the per-node match test, not to setup or
allocation. Two changes to the walk in `match.blood`: a compound that names a tag rejects other
elements by comparing two numbers, and the node is loaded once. Against the stack that is 2% to 8%
less on links, 8% to 11% on tables and 12% to 15% on selectors.

Tried and dropped: skipping a copy in `text_content` for a single text child (no change). Not tried:
walking the node array in order instead of following links, which needs a "nodes are in tree order"
flag that every tree change keeps. It is the lever left for tables. The bloom check during ancestor
climbs and a faster `*=` are in the stack.

## Start

One new process per page, 200 pages, three rounds, median milliseconds from start to exit:

| aloha-html | lexbor | html5ever | scraper | empty Blood program | empty C program |
|--:|--:|--:|--:|--:|--:|
| 1.52 | 1.52 | 2.21 | 2.17 | 1.26 | 1.05 |

The first run had aloha-html 0.25 ms behind lexbor (1.93 to 1.68); here they are level, with 0.2.1 at
1.54. An empty Blood program already costs 0.21 ms more than an empty C one, so what is left to win
is in the Blood runtime, not in aloha-html. Link-time optimisation and size optimisation each moved the
start by under 0.05 ms. Per-document setup is not the problem: aloha-html's first parse in a process is
the quickest of the four.

## Memory

Median peak RSS of a whole process (`bench/claims/buckets.md`, from the first run):

| page size | pages | aloha-html MiB | lexbor MiB | lexbor / aloha-html |
|---|--:|--:|--:|--:|
| under 16 KB | 349 | 2.25 | 2.36 | 1.05x |
| 64 to 128 KB | 942 | 2.58 | 3.00 | 1.16x |
| 512 KB to 1 MB | 269 | 3.98 | 5.55 | 1.39x |
| 1 MB and up | 81 | 5.55 | 8.02 | 1.45x |

A line fitted over pages gives aloha-html 2.35 MiB plus 2.4 bytes per input byte, lexbor 2.63 MiB plus
4.7. Small pages are mostly the process, so no parser change widens the lead there. On large pages
the lead tends to about 1.9x. aloha-html's share includes keeping the whole input alive (zero-copy), so a
smaller node record is the lever left; it was not tried.

## Throughput

The first run by page size (`bench/claims/buckets.md`), MB/s:

| page size | aloha-html | lexbor | aloha-html / lexbor |
|---|--:|--:|--:|
| under 16 KB | 655 | 324 | 2.0x |
| 64 to 128 KB | 1,107 | 539 | 2.1x |
| 256 to 512 KB | 1,572 | 528 | 3.0x |
| 1 MB and up | 2,693 | 1,118 | 2.4x |

Other page sets, this branch, three rounds:

| pages | aloha-html | lexbor | html5ever | scraper |
|---|--:|--:|--:|--:|
| 1,000 from a second crawl (CC-MAIN-2026-47) | 1,872 | 782 | 229 | 246 |
| the 22 pages of `bench/fetch.sh` | 899 | 327 | 111 | 124 |
| the WHATWG standard, one 16 MB page | 762 | 315 | 100 | 116 |

"1.5 GB/s" belongs to one corpus and one build. "Over twice lexbor's parse throughput" held on every
set here and on every size bucket but one (1.99x at 16 to 32 KB, in the first run). These figures are
of this branch, whose parser is faster than 0.2.1 (423 ms to 470 over the 4,000 pages), so do not
quote them for 0.2.1.

## A representative sample

`bench/cc/sample.py` already draws captures uniformly from a crawl's index (status 200,
`text/html`) under a fixed seed, and the manifest rebuilds the pages byte for byte. A claim should
name that population: one crawl's captures, not traffic, not sites, no JavaScript run.

95% half-widths by sample size (`bench/claims/intervals.md`):

| pages | aloha-html MB/s | aloha-html / lexbor | aloha-html / scraper | upper bound on faulty pages when none is seen |
|--:|--:|--:|--:|--:|
| 1,000 | ±6.0% | ±18% | ±1.5% | 0.30% |
| 4,000 | ±3.0% | ±9.2% | ±0.8% | 0.075% |
| 16,000 | ±1.5% | ±4.6% | ±0.4% | 0.019% |

4,000 pages is enough for agreement (99.83%, interval 99.64% to 99.92%), for MB/s and against
scraper. The ratio to lexbor is wide (2.19x to 2.62x) because it rests on a few heavy pages: quote
"over 2x", or draw 16,000.

## What runs where

Correctness at this branch; Linux x86-64 and arm64 also on every pull request (`platforms.yml`). "Suites" means unit tests, tree construction whole and byte by byte (1967/1973),
tokenizer (7042/7042), encoding sniffing (82/82) and 20,000 chunking fuzz documents.

| platform | correctness | speed |
|---|---|---|
| macOS arm64 (M4 Max) | suites pass | measured |
| Linux arm64 (Debian trixie, Colima VM on the M4) | suites pass | not measured |
| Linux x86-64, `BLOOD_CPU=generic` (cross-built, run under emulation) | suites pass | not measurable under emulation |
| Linux x86-64, default `x86-64-v3` (GitHub runner, AMD EPYC 9V45) | suites pass | not measured |
| Windows, WebAssembly, musl | not tested | not measured |

- **Scripting:** the tree suite runs each case with scripting on and off as the case asks. No web
  page was compared with scripting on. aloha-html runs no JavaScript.
- **Threads:** documents parsed on 16 threads, and one document queried 2,000 times at once, give the
  serial results, with no ThreadSanitizer report (macOS), and on 4 threads on Linux arm64. No
  scaling was measured.
- **Cost of x86 speed figures:** GitHub's runners are free for this public repository but shared, so
  good for correctness and for before-and-after ratios, not for published figures. A dedicated-vCPU
  cloud server (Hetzner CCX23) is about $0.14 an hour, so a day's measuring is under $5; a whole
  dedicated server (AX42) is about €100 a month plus setup. Sources disagree since Hetzner's June
  2026 price change: check the price page first. Renting needs the owner's approval.
