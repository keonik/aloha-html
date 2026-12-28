---
type: playbook
summary: A quick before-and-after check, the full run, and what a published number belongs to.
status: active
date: 2026-12-27
---

# Benchmarking

The method, settings and results are in `bench/RESULTS.md`. This page is about running it. Code claims are from 2026-12-27 at `keonik/fibrin@801c613`.

## Did my change slow it down?

Wall-clock time is unreliable on a busy machine. Instructions and cycles hold up better, and macOS prints both:

```sh
blood build mbench.main -o /tmp/before    # on the old commit
blood build mbench.main -o /tmp/after     # on the new one
/usr/bin/time -l /tmp/before parse PAGE 20
/usr/bin/time -l /tmp/after parse PAGE 20
```

- Alternate the two builds, at least five runs each, and compare medians of "instructions retired" and "cycles elapsed".
- Look at both. In the test in [Lost inlining](problem-lost-inlining.md), instructions rose 31% and cycles 52%.
- Use `query` in place of `parse` for selectors.
- Check that `dump` and `counts` still match, as in [Checking a change is correct](playbook-conformance.md). A faster wrong answer is easy to get.

## The full run

`bench/bench.sh` fetches the pages, builds every engine, runs them and prints the tables. Know first:

- **It is for macOS.** `bench/run.py` reads peak memory from `/usr/bin/time -l`, and `bench/engines/build.sh` calls `xcrun llvm-profdata`. It also needs `python3`, `npm` and `git`, besides the tools `bench.sh` lists. (`bench.sh` listed them in a comment until 2026-12-28; the list is now under "What the scripts need".)
- **It waits for a quiet machine.** Each page starts only when the 5-minute load is 6 or less, with no time limit. The gate does not apply while a page is running.
- **Leave `RIVALS` unset.** Superseded 2026-12-28 by `29b196b`, which passes it on. `build.sh` honours it, but `bench.sh` does not pass it on to `run.py`, which then looks in `/tmp/bh-rivals`. To use another folder, run the steps yourself and give `run.py` the folder as its second argument.
- **The pages are live.** `bench/fetch.sh` skips files it already has, so keep `bench/corpus/` between runs you want to compare. A fresh download is a different corpus. The pages are other people's and are not committed.
- **It leaves out the other new parsers.** Those need `bench/blood-parsers/build.sh` and `bench/blood-parsers/run.py`.
- **Selectors are defined once,** in `bench/engines/aloha/main.blood`. `gen_selectors.py` copies them to the other engines at build time.

## What the scripts need

Added 2026-12-28, read at `keonik/fibrin@7a9898d`:

- **`bench/bench.sh`** takes about an hour. It needs macOS with the Xcode command line tools, and `blood`, `cargo`, `go`, `node`, `npm`, `cmake`, `git` and `python3`. `bench/engines/build.sh` puts everything it builds or installs under `$RIVALS`, by default `/tmp/bh-rivals`.
- **`bench/blood-parsers/build.sh`** builds each of the newer parsers at the commit that was measured, all under `$OTHERS`, by default `/tmp/bh-others`. It needs `cargo`, `git` and `blood` at the version its `toolchain` line names. It deletes the `toolchain:` line from one parser's `package.blood`, because Blood lets only a workspace name one.
- **The scalar row** builds aloha-html with `bench/scalar/scan.blood.in` in place of `scan.blood`. It is not part of the library, and it must define every function `scan.blood` does: `scan_bare` had to be added to both.

## The engine drivers

Added 2026-12-28, read at `keonik/fibrin@7a9898d`. Every driver under `bench/engines/` follows the protocol of `bench/engines/aloha/main.blood`: one line per iteration with the elapsed nanoseconds and, after a `query` run, a `check` line with the number of matches. `counts` prints the matches of each selector. `dump` prints the page as HTML instead.

| Driver | Engines | Modes |
| --- | --- | --- |
| `c/lexbor.c` | lexbor | `parse`, `query`, `counts`, `dump` |
| `go/main.go` | `golang.org/x/net/html`, with cascadia for selectors | `parse`, `query`, `counts` |
| `node/bench.mjs` | first argument `parse5` or `cheerio` | `parse` and `dump` for parse5; `parse`, `query` and `counts` for cheerio |
| `rust/src/main.rs` | first argument `html5ever` or `scraper` | `parse` and `dump` for html5ever; `parse`, `query` and `counts` for scraper |

## What a number belongs to

A figure belongs to one aloha-html version, one Blood version, one machine and one download of the pages. Changing only Blood from 0.0.22 to 0.0.23 moved v0.1.0's parse speed by about 7% and its peak memory from 67 to 102 MiB (`bench/RESULTS.md`).

- Compare within a table, not between tables. aloha-html itself reads 777 MB/s in one table of `bench/RESULTS.md` and 811 in another, for the same version.
- As of 2026-12-27 at `801c613`, the published figures are for v0.1.1 on Blood 0.0.23. v0.2.1 changed how selectors match, and no later run was on `main`.
- Commit the raw file in `bench/results/` with any table made from it.
