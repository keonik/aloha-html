# Parse race at v0.3.0 on the 4,000 Common Crawl pages

aloha-html v0.3.0 (37440517), 29 December 2026, 05:28 to 05:44 EST, Apple M4 Max, macOS 27.3.1,
Blood 0.0.23, alone under the run lock, 1-minute load 1.8 to 5.8. 3 process rounds of 250-page shards,
1 warm-up and 3 timed passes; a page's time is the median of its 9 samples; throughput is the corpus
bytes (782.3 MB) over the sum. Parse and free. No parser failed a page.

| parser | total ms | MB/s | aloha-html time saved | multiple |
|---|--:|--:|--:|--:|
| aloha-html 0.3.0 | 414.5 | 1,887 | | |
| lexbor 3.0.1, standard (library without LTO) | 1,092.8 | 716 | 62% | 2.6x |
| lexbor 3.0.1, LTO | 1,023.0 | 765 | 59% | 2.5x |
| lexbor 3.0.1, LTO, one document reused | 995.9 | 786 | 58% | 2.4x |
| scraper 0.29.0 | 3,178.5 | 246 | 87% | 7.7x |
| html5ever 0.40.1, rcdom | 3,494.7 | 224 | 88% | 8.4x |
| parse5 8.1.1 | 10,806.9 | 72 | 96% | 26x |

Same tree: html5ever on 3,993 of 4,000 (99.83%), parse5 on 3,973 (99.33%), the same pages that
differed for 0.2.1.

## A post

Name the lexbor build with LTO reusing one document: it is lexbor's fastest here, so it gives the
smallest lead. 58% and 96% stand, 99.8% stands, 85% is now 87%.

> On 4,000 random Common Crawl pages, aloha-html 0.3.0 parsed in 58% less time than lexbor (C), 87%
> less than scraper (Rust) and 96% less than parse5 (Node), and built the same tree as html5ever on
> 99.8% of them (Apple M4 Max).

It is a total over the corpus, not every page: against the LTO build (new document per page),
1,157 pages are under 2x.

## Encoding

Every parser reads the same UTF-8 copies as UTF-8, none detects an encoding inside the timer, and all
4,000 copies are valid UTF-8. aloha-html is told with `Options.encoding`; html5ever and scraper with
`from_utf8()`; lexbor's parse takes UTF-8 and by default neither detects nor validates; parse5 gets
`bytes.toString('utf8')`, inside its timer. Nothing was changed. Letting aloha-html sniff instead
(`aloha-sniff`: `aloha.parse(bytes)` in `parse_once`) costs 2% on the 3,999 pages it survives.

## Crash found

`aloha.parse` traps, with no encoding given, when `<!--` starts at byte 1023: `prescan` in
`input.blood` calls `std.bytes.find` from byte 1025 with an end of 1024. Page 0177 does this.
Present in 0.2.1, 0.3.0 and `main` at the time of writing. Reproduce with 1,023 bytes of `a` followed
by `<!--`. The measured path, told UTF-8, does not reach it.

Fixed in 0.3.1 ([#22](https://github.com/keonik/aloha-html/pull/22)).

## Layout

`run_race.py` and `trees.py` expect `h/bench/cc` from `git archive v0.3.0 bench/cc` beside them,
drivers in `../bin`, and `cc/` with `bin/aloha`, `bin/rust`, `build/node` and `data` for `diff.py`.
`lexbor-reuse` is `../pr11-check/lexbor_reuse.c`. Raw: `race.json.gz` (with versions, binary hashes
and load), `events.jsonl`, `trees.json.gz`.
