---
type: problem
summary: Where the docs, the code and the history disagree.
status: active
date: 2026-12-27
---

# Doc drift

Found 2026-12-27 at `keonik/fibrin@801c613`. Nothing here was fixed when it was recorded. After a fix, strike the row and add a dated note.

| Doc | What it says | What the code or history says |
| --- | --- | --- |
| ~~`README.md`, "Hostile input"; `Options.hash_seed` in `parser.blood`~~ | ~~Passing `hash_seed` replaces the clock as the source of the SipHash key.~~ | ~~Only `Parser.with_options` reads it. `parse_with` and `parse_fragment_with` ignore it and use the clock. The test in `bounds_tests.blood` that sets it goes through `parse_with`, so it does not notice.~~ |
| ~~`README.md`, "Writing it in Blood"~~ | ~~`@inline(always)` on "two dozen functions" bought the speed back.~~ | ~~`7313ecc` and `5cc7eaf` took the count from 4 to 41, where it still is.~~ |
| ~~`README.md`, "Results"~~ | ~~`bench/bench.sh` reproduces "all of it".~~ | ~~It does not run the comparison with the other new parsers, which has its own scripts in `bench/blood-parsers/`.~~ |
| ~~`README.md`, "Results"; `bench/bench.sh`~~ | ~~The benchmark needs cargo, go, node, cmake and clang (`bench.sh` adds blood).~~ | ~~It also needs `python3`, `npm`, `git` and `xcrun`, and the `-l` flag of the macOS `/usr/bin/time`.~~ |
| ~~`bench/engines/build.sh`~~ | ~~`RIVALS` sets where the engines are built.~~ | ~~`bench/bench.sh` never passes it to `bench/run.py`, so a full run with it set looks in `/tmp/bh-rivals`.~~ |
| ~~`conform` usage message, `conform/main.blood`~~ | ~~The only flag is `-v`.~~ | ~~`-c` works too and `README.md` documents it. `decode-chunked` is also missing from the message.~~ |

2026-12-27: the two struck rows about `bench/bench.sh` no longer apply to `README.md`, which now points at `bench/cc/README.md` for the Common Crawl run and makes neither claim.

2026-12-28: the other four rows are fixed: `89dcbab` (`hash_seed`), `2a9daa5` (the `README.md` count), `29b196b` (`RIVALS`) and `db2c117` (`conform` usage).
