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
