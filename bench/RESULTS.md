<!-- wide:begin -->
# aloha-html against the most used and the fastest HTML parsers, 2026-12-29 (0.2.1)

aloha-html 0.2.1 parsed the 22-page, 39.9 MB corpus at **874 MB/s**, about **2.5x lexbor and selectolax**, the
next fastest full HTML5 tree builders, and used 71 MiB at peak on the 16.1 MB HTML spec page against
their 226 to 240 MiB. Part of that lead comes from being zero-copy. These are warm, single-process
parses on one Apple M4 Max.

**What was measured:** aloha-html v0.2.1, commit `867ede7`. This is earlier than v0.3.0 (`37440517`),
which was not measured. Every aloha-html figure here comes from the same v0.2.1 build.

All five warm rounds are in, with memory (3 runs on the spec page), cold starts (5) and the CLI
tools (10). Only compare rows within one table.

aloha-html v0.2.1, commit 867ede7 (<https://github.com/keonik/aloha-html>), formerly Fibrin.
aloha-html is zero-copy: the document keeps the whole decoded input alive, and removed nodes and replaced strings are not reclaimed until it is dropped. tl borrows its input too.

## Full DOM, HTML5 tree construction

| parser | version | warm MB/s, 22 pages | range over rounds | time vs aloha-html (geo-mean of pages) | warm MB/s, spec | cold first parse, spec | cold process, one page (geo-mean) | peak RSS, spec | follows HTML5 (html5lib-tests) | full DOM | runs on |
|---|---|--:|--:|--:|--:|--:|--:|--:|---|---|---|
| **aloha-html** | 0.2.1 (867ede7), Blood 0.0.23 | 874 | 740–880 | 1.00x | 759 | 23 ms | 4.3 ms | 71 MiB | yes (1612/1616) | yes | its own parser, in Blood |
| lexbor | 3.0.1 | 350 | 301–355 | 2.61x | 312 | 60 ms | 5.4 ms | 226 MiB | yes (1602/1616) | yes | C |
| selectolax (Python) | 1.0.2, CPython 3.15.3 | 344 | 335–354 | 2.61x | 298 | 59 ms | 26.6 ms | 240 MiB | yes (1599/1616) | yes | lexbor f4cbbcd (C) |
| jsoup (Java) | 1.24.1, OpenJDK 27.0.1 | 204 | 190–210 | 4.31x | 181 | 203 ms | 92.2 ms | 275 MiB | yes (1567/1616) | yes | its own parser, in Java |
| scraper (Rust) | 0.29.0 | 130 | 124–131 | 7.45x | 122 | 136 ms | 8.6 ms | 165 MiB | yes (1598/1616) | yes | html5ever |
| x/net/html (Go) | 0.65.0, Go 1.27.5 | 123 | 117–125 | 8.40x | 113 | 142 ms | 9.6 ms | 144 MiB | yes (1601/1616) | yes | Go |
| html5ever + rcdom (Rust) | 0.40.1 | 116 | 111–118 | 7.99x | 104 | 161 ms | 9.0 ms | 200 MiB | yes (1598/1616) | yes | Rust |
| Gumbo | 0.14.1 (Codeberg fork) | 72 | 69–73 | 15.44x | 65 | 252 ms | 12.0 ms | 173 MiB | yes (1607/1616) | yes | C |
| parse5 (Node) | 8.1.1, Node 26.15.1 | 52 | 46–55 | 19.32x | 46 | 359 ms | 81.1 ms | 384 MiB | yes (1574/1616) | yes | JavaScript |
| Nokogiri HTML5 (Ruby) | 1.20.0, Ruby 4.0.10 | 46 | 44–46 | 22.73x | 41 | 345 ms | 67.2 ms | 422 MiB | yes (1577/1616) | yes | its vendored Gumbo (C) |
| cheerio (Node) | 1.2.0 | 40 | 38–41 | 26.04x | 35 | 476 ms | 135.8 ms | 697 MiB | yes (1574/1616) | yes | parse5 7.3.0 |
| jsdom (Node) | 31.3.0 | 10 | 9.6–11 | 101.87x | 9.1 | 1693 ms | 306.0 ms | 780 MiB | yes (1572/1616) | yes | parse5 8.1.1 |

## Builds a tree, but not by the HTML5 algorithm (not comparable with the table above)

| parser | version | warm MB/s, 22 pages | range over rounds | time vs aloha-html (geo-mean of pages) | warm MB/s, spec | cold first parse, spec | cold process, one page (geo-mean) | peak RSS, spec | follows HTML5 (html5lib-tests) | full DOM | runs on |
|---|---|--:|--:|--:|--:|--:|--:|--:|---|---|---|
| tl (Rust) | 0.7.8 | 690 | 655–709 | 1.14x | 590 | 25 ms | 4.7 ms | 141 MiB | no (5/1616) | yes, borrowing the input | its own parser |
| lxml (Python) | 6.2.1 | 120 | 113–122 | 7.11x | 102 | 160 ms | 38.0 ms | 225 MiB | no (44/1616) | yes | libxml2 2.14.6 HTML parser (C) |
| htmlparser2 (Node) | 12.0.0 | 92 | 88–95 | 9.08x | 80 | 205 ms | 69.5 ms | 316 MiB | no (9/1616) | yes (domhandler) | its own parser |
| node-html-parser (Node) | 9.0.23 | 76 | 71–78 | 9.18x | 64 | 254 ms | 64.7 ms | 514 MiB | no (1/1616) | yes, simplified | regular expressions |
| Beautiful Soup + lxml (Python) | 4.15.0 | 9.4 | 8.9–9.6 | 72.06x | 7.5 | 1904 ms | 106.8 ms | 418 MiB | no (44/1616) | yes | lxml 6.2.1 / libxml2 |
| happy-dom (Node) | 21.0.4 | 4.5 | 4.3–4.9 | 118.58x | 3.0 | 3050 ms | 216.1 ms | 3212 MiB | partial (641/1616) | yes | its own regex tokenizer |
| Beautiful Soup + html.parser (Python) | 4.15.0 | 4.4 | 4.3–4.5 | 98.94x | 2.6 | 5987 ms | 132.7 ms | 432 MiB | no (6/1616) | yes | CPython html.parser |

## No tree: a different job (not comparable with either table above)

| parser | version | warm MB/s, 22 pages | range over rounds | time vs aloha-html (geo-mean of pages) | warm MB/s, spec | cold first parse, spec | cold process, one page (geo-mean) | peak RSS, spec | follows HTML5 (html5lib-tests) | full DOM | runs on |
|---|---|--:|--:|--:|--:|--:|--:|--:|---|---|---|
| lol_html, one `*` handler (Rust) | 3.0.3 | 375 | 329–378 | 1.99x | 323 | 51 ms | 5.0 ms | 18 MiB | no tree construction | no: streaming rewriter | Rust |
| html5gum (Rust) | 0.9.2 | 193 | 175–197 | 5.31x | 182 | 86 ms | 7.1 ms | 19 MiB | no tree construction | no: tokens only | Rust |

Baseline peak RSS on a 3-byte document (the runtime's own cost): aloha-html 2 MiB, lexbor 2 MiB, gumbo 2 MiB, html5ever 2 MiB, scraper 2 MiB, go 5 MiB, selectolax 17 MiB, nokogiri 19 MiB, jsoup 52 MiB, parse5 46 MiB, cheerio 70 MiB, jsdom 107 MiB, htmlparser2 49 MiB, node-html-parser 48 MiB, happy-dom 80 MiB, lxml 19 MiB, bs4-htmlparser 23 MiB, bs4-lxml 23 MiB, tl 2 MiB, lol_html 2 MiB, html5gum 2 MiB.

| parser | timed iterations per process: spec | median page | spec: last warm-up iteration / timed mean |
|---|--:|--:|--:|
| aloha-html | 15 | 803 | 0.99 |
| lexbor | 6 | 349 | 0.98 |
| selectolax | 6 | 355 | 0.99 |
| gumbo | 3 | 44 | 1.02 |
| nokogiri | 3 | 28 | 1.02 |
| scraper | 3 | 104 | 1.02 |
| html5ever | 3 | 102 | 1.03 |
| go | 3 | 84 | 1.01 |
| jsoup | 4 | 182 | 0.97 |
| parse5 | 3 | 35 | 0.96 |
| cheerio | 3 | 23 | 0.94 |
| jsdom | 3 | 8 | 1.02 |
| tl | 12 | 823 | 0.97 |
| htmlparser2 | 3 | 78 | 1.31 |
| node-html-parser | 3 | 82 | 1.00 |
| happy-dom | 3 | 9 | 1.05 |
| lxml | 3 | 122 | 1.03 |
| bs4-lxml | 3 | 12 | 0.97 |
| bs4-htmlparser | 3 | 8 | 1.03 |
| lol_html | 7 | 400 | 1.00 |
| html5gum | 4 | 140 | 1.02 |

## Command line tools: `select a[href]`, output written, process startup included

aloha-html is measured at v0.2.1, commit 867ede7. Its command is the one built from that tag, which was named `fibrin`.

| tool | version | MB/s, 22 pages | time per page (geo-mean) | spec | command |
|---|---|--:|--:|--:|---|
| **aloha-html CLI** | 0.2.1 (867ede7) | 241 | 5.6 ms | 44 ms | `fibrin select 'a[href]' FILE` |
| htmlq (Rust) | 0.4.0 | 53 | 13.7 ms | 315 ms | `htmlq -f FILE 'a[href]'` |
| pup (Go) | 0.4.0 | 42 | 17.4 ms | 383 ms | `pup -f FILE 'a[href]'` |

## Per page

Warm parse, ms.

| page | KB | aloha-html | lexbor | selectolax | gumbo | nokogiri | scraper | html5ever | go | jsoup | parse5 | cheerio | jsdom | tl | htmlparser2 | node-html-parser | happy-dom | lxml | bs4-lxml | bs4-htmlparser | lol_html | html5gum |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| spec | 16101 | 21.2 | 51.6 | 54.1 | 246 | 394 | 132 | 155 | 143 | 88.9 | 353 | 454 | 1.77e+03 | 27.3 | 201 | 252 | 5.41e+03 | 157 | 2.16e+03 | 6.23e+03 | 49.9 | 88.3 |
| ecma262 | 7830 | 12 | 30.2 | 30.6 | 125 | 205 | 76.9 | 87 | 74 | 52.8 | 165 | 205 | 993 | 15.3 | 111 | 143 | 2.02e+03 | 74.1 | 1.17e+03 | 1.55e+03 | 32.4 | 50.8 |
| wiki-us | 3038 | 2.32 | 6.37 | 5.99 | 32 | 50.4 | 18.6 | 18.4 | 21 | 9.73 | 49.5 | 60 | 184 | 2.8 | 25 | 26.3 | 298 | 21.3 | 162 | 197 | 3.94 | 13 |
| wiki-ja | 2278 | 1.82 | 4.82 | 4.84 | 23.3 | 41.8 | 15.3 | 15.9 | 17.1 | 8.38 | 30.3 | 44 | 128 | 2.81 | 18.2 | 18.3 | 288 | 16.9 | 126 | 173 | 3.32 | 10.5 |
| wiki-ww2 | 2091 | 1.59 | 4.14 | 4.05 | 22.4 | 36.2 | 12.4 | 13.1 | 14.6 | 6.77 | 33.1 | 46.4 | 129 | 2.03 | 16.9 | 17.6 | 189 | 14.2 | 111 | 145 | 2.98 | 9.06 |
| guardian | 1494 | 0.676 | 1.63 | 1.56 | 14.9 | 18.8 | 6.34 | 6.47 | 5.92 | 3.21 | 17.2 | 35.7 | 40.1 | 0.433 | 5.86 | 4.44 | 39.6 | 4.03 | 27 | 40.8 | 0.903 | 3.93 |
| wiki-rust | 1086 | 0.896 | 2.39 | 2.33 | 11.9 | 19.5 | 7.25 | 7.74 | 8.26 | 3.84 | 16 | 22.8 | 73.8 | 1.13 | 9.38 | 9.05 | 77.1 | 8.31 | 66.1 | 86.2 | 1.79 | 5.06 |
| rustdoc | 957 | 1.16 | 3 | 2.86 | 13.6 | 20.1 | 8.46 | 9.12 | 8.5 | 4.7 | 16.9 | 22.5 | 106 | 1.38 | 10.2 | 14.6 | 107 | 7.25 | 102 | 128 | 2.59 | 5.45 |
| pydocs | 832 | 1.25 | 2.97 | 3 | 12.6 | 19.7 | 8.45 | 9.36 | 8.23 | 5.12 | 15.8 | 22.9 | 108 | 1.5 | 10.3 | 15 | 112 | 7.79 | 114 | 154 | 3.23 | 5.22 |
| gutenberg | 806 | 0.329 | 0.681 | 0.687 | 11.5 | 13.8 | 1.61 | 2.01 | 3.22 | 1.48 | 16.7 | 20.7 | 68.2 | 0.314 | 3.63 | 3.15 | 33.7 | 1.86 | 27.3 | 40 | 0.693 | 1.97 |
| wiki-countries | 777 | 0.584 | 1.7 | 1.66 | 8.41 | 13.5 | 5.21 | 5.34 | 5.76 | 2.82 | 10.6 | 16 | 45.7 | 0.839 | 6.24 | 6.17 | 58.9 | 5.98 | 44.3 | 58.5 | 1.33 | 3.71 |
| wiki-blood | 506 | 0.432 | 1.13 | 1.1 | 5.86 | 9.27 | 3.41 | 3.59 | 4 | 1.86 | 7.39 | 11.1 | 37.9 | 0.508 | 4.07 | 4.18 | 44.2 | 3.69 | 31.3 | 40.3 | 0.822 | 2.37 |
| github-pr | 443 | 0.274 | 0.696 | 0.674 | 5.05 | 6.78 | 2.53 | 2.52 | 2.62 | 1.23 | 6.14 | 8.44 | 23.8 | 0.281 | 2.21 | 2.03 | 18 | 1.82 | 14.1 | 19.3 | 0.461 | 1.55 |
| bbc | 383 | 0.184 | 0.397 | 0.382 | 3.84 | 4.94 | 1.29 | 1.31 | 1.64 | 0.706 | 5.12 | 7.05 | 14.7 | 0.129 | 1.49 | 1.23 | 11 | 1.16 | 8.71 | 11.6 | 0.249 | 1.04 |
| github-repo | 322 | 0.258 | 0.594 | 0.604 | 3.63 | 4.67 | 2.04 | 2.11 | 2.17 | 1.21 | 4.53 | 5.95 | 17.6 | 0.266 | 2.08 | 1.9 | 15.8 | 1.69 | 13.2 | 18.4 | 0.45 | 1.32 |
| cnn-lite | 257 | 0.0331 | 0.133 | 0.131 | 2.69 | 3.23 | 0.298 | 0.318 | 0.687 | 0.183 | 2.49 | 3.46 | 5.55 | 0.215 | 0.379 | 0.23 | 3.45 | 0.267 | 1.88 | 2.25 | 0.0409 | 0.432 |
| mdn-array | 247 | 0.178 | 0.442 | 0.433 | 3.01 | 4.25 | 1.4 | 1.54 | 1.47 | 0.812 | 3.62 | 4.3 | 17.3 | 0.167 | 1.73 | 1.55 | 16.9 | 1.14 | 14.2 | 19.5 | 0.383 | 0.936 |
| mdn | 233 | 0.196 | 0.456 | 0.456 | 2.84 | 4.02 | 1.5 | 1.64 | 1.42 | 0.851 | 3.55 | 4.5 | 17.3 | 0.167 | 1.71 | 1.53 | 17.5 | 1.11 | 14.5 | 20.5 | 0.424 | 0.979 |
| hn | 100 | 0.122 | 0.307 | 0.334 | 1.54 | 2.32 | 0.934 | 0.986 | 0.91 | 0.547 | 1.79 | 2.12 | 14.5 | 0.12 | 1.06 | 1.22 | 14.5 | 0.997 | 10.4 | 15.1 | 0.343 | 0.59 |
| lobsters | 53 | 0.0621 | 0.164 | 0.173 | 0.753 | 1.17 | 0.528 | 0.572 | 0.509 | 0.262 | 0.811 | 0.955 | 5.66 | 0.0707 | 0.507 | 0.553 | 7.91 | 0.451 | 5.53 | 7.13 | 0.147 | 0.318 |
| arxiv | 43 | 0.045 | 0.108 | 0.108 | 0.544 | 0.834 | 0.332 | 0.363 | 0.344 | 0.181 | 0.628 | 0.734 | 4.66 | 0.0447 | 0.396 | 0.374 | 4.91 | 0.309 | 3.65 | 4.58 | 0.0933 | 0.224 |
| example | 1 | 0.000841 | 0.00378 | 0.00407 | 0.00828 | 0.0123 | 0.0036 | 0.00389 | 0.00383 | 0.00236 | 0.00892 | 0.0121 | 0.96 | 0.000527 | 0.00434 | 0.00571 | 2.2 | 0.00375 | 0.0671 | 0.0747 | 0.00201 | 0.00253 |

## Popularity

Checked on 2026-12-27. The registries count different periods and different things, so these are three
separate tables and never one axis. A download is not a user. Sources are in `wide/popularity.md`.

| npm package | downloads, 2026-12-19 to 2026-12-25 |
|---|--:|
| parse5 | 249,966,097 |
| jsdom | 164,922,325 |
| htmlparser2 | 136,388,252 |
| happy-dom | 41,822,280 |
| cheerio | 32,904,085 |
| node-html-parser | 14,824,937 |

| PyPI package | downloads, the week before 2026-12-27 |
|---|--:|
| lxml | 105,964,100 |
| beautifulsoup4 | 81,322,847 |
| selectolax | 1,502,423 |

| crate | downloads, 90 days to 2026-12-27 |
|---|--:|
| html5ever | 87,739,946 |
| scraper | 14,015,552 |
| tl | 850,811 |

| repository | GitHub stars, 2026-12-27 |
|---|--:|
| cheeriojs/cheerio | 30,570 |
| jhy/jsoup | 11,436 |
| ericchiang/pup | 8,423 |
| mgdm/htmlq | 7,600 |
| lexbor/lexbor | 2,165 |

parse5 and htmlparser2 are also dependencies of other rows, so the npm counts overlap.

## The three facts

**Follows HTML5.** The count is html5lib-tests tree-construction cases passed out of 1616: fragment and
scripting-on cases are skipped, adapter differences (doctype lines, namespace prefixes, adjacent text)
are forgiven, and `processing-instructions.dat` is left out because it is a recent addition to the
standard. `wide/conform/` has the scorer and `results/2026-12-27-wide-conformance.json` the strict and
full-set scores. The low scores mostly come from not building `html`, `head` and `body` as the standard
requires, and the libraries' own documentation agrees: tl's README says it does not strictly follow the
specification, htmlparser2's points to parse5 for strict compliance, and node-html-parser's calls it
simplified. scraper was not tested separately and takes html5ever's score.

**Full DOM** and **runs on** were read from each project's source or documentation.

**Why the extra contenders are here.** tl: a Rust parser built for speed. lol_html: Cloudflare's
streaming rewriter, the choice when no tree is needed. html5gum: a standalone HTML5 tokenizer, which
shows the cost of tokenizing alone. Gumbo: the C HTML5 parser that Nokogiri's is derived from.
x/net/html: the standard Go choice. Left out: myhtml and Modest (superseded by lexbor, by the same
author), goquery (parses with x/net/html), and aloha-html's PGO and scalar builds (see the 2026-12-26 run).

## How it was run

- Apple M4 Max, 16 cores, 128 GB, macOS 27.3. aloha-html at `867ede7`
  (tag v0.2.1), Blood 0.0.23, rustc 1.100.1, Node 26.15.1, OpenJDK 27.0.1, CPython 3.15.3, Ruby 4.0.10,
  Go 1.27.5.
- Measured from 2026-12-28 09:13 to 2026-12-29 08:40 EST, in eleven phases under the machine's shared
  benchmark lock. The harness changed between phases only in its locking and reporting; the binaries and
  drivers that were timed did not change. Phases ended on a local AI request, a CI job, the hourly
  blackout, the runner's own time limit, or 1-minute load over 8. 152 of 2,430 warm samples started at
  a load above 6, none above 8; each sample's load is in the raw file, and the median over five rounds
  is what absorbs them. An earlier attempt at 02:42 on 2026-12-28 stopped when happy-dom ran out of
  memory under repeated parses; its data was discarded and the driver now makes a window per parse,
  as for jsdom.
- The low end of some ranges is one round on a busier machine. The medians hardly moved from the first
  two rounds to all five (aloha-html 878 to 874 MB/s, lexbor 353 to 350, selectolax 352 to 344).
- For publication the code comments moved to `wide/README.md`, the machine's own lock and busy checks
  became settings of `run.py`, and the names of other jobs were removed from the waits in the raw file.
  No number changed. The commit ids in the raw file are from the branch before it was squashed.
- Warm: a process per parser per page. Warm-up is at least 200 ms and 2 iterations (1 s and 3 for Node
  and Java), then at least 300 ms and 3 timed iterations. A process's figure is the mean of its timed
  iterations, garbage collection included; the reported figure is the median over rounds.
- Cold first parse is timed inside a new process after the library is loaded. Cold process is the whole
  life of that process.
- No core pinning (macOS does not allow it). Java, Go and Node collect garbage on other cores.
- 22 pages fetched on 25 December, scripting off, the same bytes for every parser. Decoding to a string,
  where a library wants one, is timed.
- Not default: node-html-parser keeps comments and parses `<pre>`; lxml is told the input is UTF-8;
  Gumbo records no errors.
- Install and compile commands: `wide/build.sh`. Raw samples (each process's warm-up ends, up to 500
  timed iterations and the mean of all): `results/2026-12-28-wide.json.gz`. Method: `wide/README.md`.

## What not to claim

- That these came from an idle, dedicated machine: it was shared, and load varied between rounds.
- That aloha-html's lead is all parsing technique: part of it is zero-copy, which keeps the whole input
  alive and does not reclaim removed nodes.
- That aloha-html is faster than tl by a meaningful or comparable margin, or that tl, lxml, htmlparser2,
  node-html-parser, happy-dom or Beautiful Soup are slower or faster "HTML5 parsers": they do not follow
  the algorithm.
- That lol_html or html5gum lose to aloha-html at the same job: they build no tree.
- That any parser "fails HTML5" because of processing-instruction cases, or that aloha-html is the most
  conformant parser: the measure here is tree construction only, and the top scores are close.
- That downloads are users, or that npm, PyPI and crates.io figures can be compared.
- Anything about x86 or other CPUs: one M4 Max, with a 16-byte SIMD scanner.
- That jsdom or happy-dom only parse: they set up a DOM environment, which dominates small pages.
- That the CLI figures are parse speed: they include process startup and writing output, and pup
  pretty-prints, so its output differs in bytes and counts templates differently.
- Any selector-speed result from this run: only the CLI `a[href]` query was timed.
<!-- wide:end -->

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
