# Independent check of the PR 11 measurements

Measured at aloha-html v0.3.0 (37440517), 29 December 2026, 04:52 to 05:16 EST. Apple M4 Max,
macOS 27.3, Blood 0.0.23, alone under the run lock, 1-minute load 1.4 to 2.4. 5 rotating rounds (7 for
`mbench`), medians, range over rounds. Raw: `rerun030.json.gz`; tables: `analysis030.txt`.

`run030.py` needs `bin/` beside it: `aloha-030` (`ccbench.main` at v0.3.0), `m-030` and `m-021`
(`mbench.main` at v0.3.0 and v0.2.1), `fibrin-base` (`ccbench.main` at 0fa5a77), `fibrin-new` (at
9ef4554), `lexbor-rel` (lexbor 3.0.1 as `bench/cc/build.sh` builds it), `lexbor-lto` (library and
driver with `-O3 -flto=full`) and `lexbor-reuse` (`lexbor_reuse.c`, built the same way: one document,
cleaned per page). Its times for single pages are not usable, since cleaning is charged to the next page.
0.2.1's `ccbench`, scraper and the empty programs are the binaries PR 11 used.

| claim | at v0.3.0 | the other side | verdict |
|---|---|---|---|
| five selectors, parsed documents, ms | 122.7 (122.5-124.0) | scraper 126.2 (126.1-127.3); 0.2.1 147.4 | level with scraper |
| tables, ms | 28.7 (28.6-28.9) | scraper 25.5 (25.4-25.6); 0.2.1 32.9 | close, scraper a little quicker |
| process start to exit, ms | 1.36 (1.33-1.39) | lexbor 1.39, lexbor LTO 1.37 | level |
| second crawl draw, MB/s | 1,943 (1,937-1,945) | lexbor 809, LTO 868, reused 894 | 2.2x the best lexbor |
| 22 pages, MB/s | 927 (897-930) | lexbor 338, LTO 376, reused 405 | 2.3x the best lexbor |
| WHATWG standard, one of the 22, MB/s | 789 (771-814) | lexbor 319, LTO 360, reused 357 | 2.2x the best lexbor |
| parse, 22 pages, against 0.2.1, ms | 42.95 (42.84-43.04) | 0.2.1 43.14 (42.67-43.43) | level |
| 16 selectors, 22 pages, against 0.2.1, ms | 91.24 (90.91-92.75) | 0.2.1 98.45 (97.83-99.14) | close, 7% less |

Every aloha-html build gives the same counts and bytes on all 4,000 pages. scraper differs on 173,
all of which contain `<template>`: it also matches inside templates.

Side note on PR 11's own change, 0fa5a77 to 9ef4554: links 49.8 to 46.4 ms, tables 31.5 to 28.6,
selectors 141.8 to 122.6, results unchanged.

## Safe wording and what not to say

All on an Apple M4 Max, aloha-html 0.3.0 (37440517). x86 speed is unmeasured.

**1. Selectors. Holds with new wording.** "On already parsed documents (4,000 Common Crawl pages), at
five common selectors, aloha-html and scraper are level: 123 ms and 126 ms." Not: ahead of or faster
than scraper (3% on all pages, 2% on pages with equal results); 151.7 to 128.0 as a 0.3.0 figure;
faster than 0.2.1 (17% less time, under the 20% bar); same results as scraper on every page.

**2. Tables. Holds with new wording.** "At tables the two are close, and scraper is a little quicker:
25.5 ms to 28.7." Not: level or ahead without that second half; 27.1 and 29.9 as 0.3.0 figures.

**3. Process start. Holds.** "Starting a process to parse one page takes about the same time as with
lexbor: 1.36 ms and 1.39 ms, median of 200 pages." Not: faster than lexbor; 1.52 ms as a 0.3.0
figure. An empty Blood program takes 1.11 ms and an empty C program 0.94.

**4. Other page sets. Does not hold as written.** "Over two further page sets, 1,000 pages from a
second Common Crawl draw and 22 popular pages, aloha-html parses at least 2x as fast as lexbor 3.0.1,
taken over each set as a whole: 1,943 MB/s to 894, and 927 to 405." Not: three page sets (the WHATWG
page is one of the 22, 16.1 of their 39.9 MB); 2.4x to 2.7x (lexbor was built without LTO and made a
new document per page); 2x on every page (against that build, 127 of the 1,000 are under 2x, the
lowest 1.14x); 762 to 1,872 MB/s as 0.3.0 figures.

The second draw was taken by seed and committed before timing. The 22 pages date from 25 December and
the parser was developed against them, so they are not an independent sample. The runner named all
three sets before its timed run; nothing suggests a set was chosen after seeing results.

**Parse against 0.2.1. Holds.** "0.3.0 parses about as fast as 0.2.1": 42.95 and 43.14 ms, cycles 1%
apart. `ccbench`, which is told the input is UTF-8, shows 6% to 10% less time, still under the bar.

**16 selectors against 0.2.1. Figures hold, "faster" does not.** 91.2 to 98.5 ms is 7% less time:
"about the same as 0.2.1". `CHANGELOG.md` at v0.3.0 opens "Faster selectors and serializing"; neither
this set (7%) nor the five selectors (17%) reaches 20% for selectors. Serializing was not measured.

`docs/claims-routes.md` at v0.3.0 still says ahead of scraper at selectors, "three other page sets"
and "2.4x to 2.7x".
