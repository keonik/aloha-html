# The wide comparison

aloha-html (<https://github.com/keonik/aloha-html>, formerly Fibrin), measured at v0.2.1, against the most used and the fastest HTML parsers, and its CLI against
pup and htmlq.

```sh
bench/fetch.sh                    # the corpus; a published run must reuse the same files
bench/wide/build.sh               # installs and builds everything under ~/.cache/fibrin-bench
python3 -I bench/wide/conform/score.py bench/results/DATE-wide-conformance.json
python3 -I bench/wide/run.py bench/results/DATE-wide.json.gz
python3 -I bench/wide/report.py bench/results/DATE-wide.json.gz bench/results/DATE-wide-conformance.json
```

The driver protocol is in `PROTOCOL.md`, popularity figures and their sources in `popularity.md`.

## Method

- `run.py` times only while it holds a lock folder: it starts under 1-minute load 6, pauses above 8
  and from :55 to :10 each hour, then resumes. Its header lists the settings. The published run also
  paused for live AI requests and CI jobs on the machine it ran on, checks that `BENCH_BUSY` replaces.
- Warm: a process per parser per page. Warm-up is at least 200 ms and 2 iterations, or 1 s and 3 for
  Node and Java; then at least 300 ms and 3 timed iterations. A process's figure is the mean of its
  timed iterations, so collector pauses and freeing the tree are in it; the reported figure is the
  median of five processes.
- Cold: a new process that parses once. "Cold first parse" is timed inside it, after the library is
  loaded; "cold process" is its whole life.
- Peak memory: `/usr/bin/time -l` around one such process.
- Parsers take turns within each page. Nothing is pinned to a core: macOS does not allow it. Java, Go
  and Node use other cores for garbage collection.
- jsdom and happy-dom make a window for each parse and close it, inside the timing.
- Scripting is off. Input is the same bytes; decoding to a string, where a library wants one, is timed.
- Not default: node-html-parser keeps comments and parses `<pre>`; lxml is told the input is UTF-8;
  Gumbo records no errors (as Nokogiri does).
- Runtimes are the latest stable releases; Node 26 is the latest LTS line.
- Left out: myhtml and Modest (superseded by lexbor, by the same author); Go libraries built on
  `x/net/html` (goquery), which parse with it; aloha-html's PGO and scalar-scanner builds, which the
  2026-12-26 run covers.

## The published run and this code

The figures in `bench/RESULTS.md` are aloha-html v0.2.1 (`867ede7`), built before the project was
renamed, so the raw files and the engine key say `fibrin`. `build.sh` now builds whatever is checked
out: change the version label in `report.py` before reporting a new run. The names of other jobs on the
machine were removed from the waits in the raw file, and no number was changed.

## Why the harness does some things

- A library is imported only by its own driver run, so a cold process pays for the one it runs.
- Between timed iterations the Node driver returns to the event loop, where jsdom and happy-dom release
  timers and weak references.
- One happy-dom window kept for every parse holds each document (about 3 GB per parse of the spec page)
  and runs out of memory.
- The empty-input memory figure parses `<p>`, because lxml refuses an empty document.
- scraper's `Html::parse_document` turns scripting on, so its tree is built through its sink.
- lol_html with no handler skips most of its own tokenizer, so it gets one on every element.

