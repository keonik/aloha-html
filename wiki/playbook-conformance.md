---
type: playbook
summary: The checks to run before a change lands, the results to expect, and what they don't cover.
status: active
date: 2026-12-27
---

# Checking a change is correct

The repo had no CI as of 2026-12-27 at `keonik/fibrin@801c613`, so these run by hand. From the repo root, with the Blood version pinned in `workspace.blood`:

```sh
blood check
blood test
blood lint
blood run conform.main -- tree tests/tree-construction
blood run conform.main -- tree tests/tree-construction -c
blood run conform.main -- tokenizer tests/tokenizer
blood run conform.main -- encoding tests/encoding
blood run conform.main -- fuzz 20000
blood run --release conform.main -- prescan
```

Results on 2026-12-27 at `801c613` with Blood 0.0.23:

| Check | Result |
| --- | --- |
| `blood check`, `blood lint` | ok, 0 findings |
| `blood test` | 23 passed |
| `tree`, and again with `-c` | 1967/1973, the same six failures both times |
| `tokenizer` | 7042/7042, 4 skipped |
| `encoding` | 82/82 |
| `fuzz 20000` | 0 mismatches |

`README.md`, "Conformance", names the six failures and explains the skips. Compare the names as well as the total: a new failure can hide behind a new pass.

After a change to a decoder, also run the `encoding_rs` comparison, which needs cargo (`bench/RESULTS.md`, "Decoders"). It was not run for this page.

Added 2026-12-28, read at `keonik/fibrin@7a9898d`:

- Half of that comparison's random cases draw only from `LIKELY` in `tools/encdiff/src/main.rs`: escapes, lead bytes and the bytes that follow them. Uniform random bytes rarely reach those decoder states.
- To compare one file with another decoder, `conform decode LABEL FILE` prints it decoded. `conform decode-chunked LABEL FILE` prints nothing: it exits 0 if the streaming parser, fed a few bytes at a time, builds the same document as a single parse, and 1 if not.

## For a change that should not alter behaviour

Build the benchmark driver before and after, and compare its output on real pages:

```sh
blood build mbench.main -o /tmp/after
/tmp/after dump PAGE 1      # the parsed page as HTML
/tmp/after counts PAGE 1    # matches for each of the 16 benchmark selectors
```

Both should be byte for byte the same as before. The last argument is required but unused in these two modes. `bench/fetch.sh` downloads the pages.

## What these don't cover

Read from `conform/main.blood` at `801c613`:

- **Parse errors.** The tree runner skips the `#errors` sections. aloha-html does not report parse errors.
- **New fuzz documents on a repeat run.** The random seed is fixed at 7, so the same count always gives the same documents. A larger count adds new ones.
- **Encoding sniffing under fuzz.** Every fuzz document starts with a UTF-8 byte order mark. Superseded
  2026-12-29: that left the prescan unfuzzed, and it trapped on a `<!--` at byte 1023 from 0.1.0 to
  0.3.0. `fuzz N` now also parses N documents with no mark, long enough to cross the 1,024-byte window,
  and `conform prescan` places each construct at every offset from 0 to 1100.
- **Encoding sniffing in the tree suite.** Added 2026-12-28, read at `keonik/fibrin@7a9898d`: the test data is already text, so the runner feeds a byte order mark first and nothing is sniffed.
- **Correct trees under fuzz.** It checks that chunked and one-shot parsing agree and that nothing traps. A mistake made both ways passes.
- **Selectors.** No outside suite covers them. They have the unit tests, and the match counts compared with other engines in `bench/RESULTS.md`, "Same work".
- **Speed.** See [Benchmarking](playbook-benchmarking.md), and [Quadratic input](problem-quadratic-input.md) for the time limits in `bounds_tests.blood`.

`conform` takes one flag at a time: `-v` prints input, expected and actual output for each failure, and `-c` feeds one byte at a time.
