---
type: problem
summary: Parse speed drops when the compiler stops inlining the hot loop, even after a change to code that never runs.
status: active
date: 2026-12-27
---

# Lost inlining

The parser is fast only while the tokenizer and tree-building functions are inlined into one loop. `@inline` is a hint. Adding code elsewhere can change what the compiler does with it, so a change can slow parsing without touching the parser.

## Occurrences

All on 2026-12-25 with Blood 0.0.22, on the way to v0.1.0:

- **The scanner.** `std.bytes.find_byte3` was not inlined and took 11% of a profile (`README.md`, "Writing it in Blood"). `9f51980` replaced it with `scan3` in `scan.blood`.
- **Legacy encodings, `7575328`.** Parsing got 12% slower, although UTF-8 input never runs those decoders (`bench/RESULTS.md`, "What v0.1.0's hardening cost").
- **Methods turned into free functions, `7313ecc`.** Together with the encodings, 9% under the starting build (same table).

Added 2026-12-28: the scanners in `scan.blood` must stay inlined because most runs they search are only a few bytes long, so a call costs more than the search.

The fix for the last two was `@inline(always)`, first on the parse loop in `7313ecc` and then on the tree-building and selector functions in `5cc7eaf`. Uses in `.blood` files went from 4 to 12 to 41, and were still 41 at `keonik/fibrin@801c613`.

## How to notice it

Checked 2026-12-27 at `keonik/fibrin@801c613` with Blood 0.0.23 on Apple silicon, by building a copy with every `@inline(always)` weakened to `@inline`.

Look for the hot functions in the symbol table. If one has a symbol of its own, at least one call to it was not inlined:

```sh
blood build --symbols mbench.main -o /tmp/mb
nm /tmp/mb | grep -v '\.cold\.' |
    grep -E 'fibrin\.(tb_process|tk_next|tk_tag|tk_text_run|tb_body_start|tb_body_end|tb_insert_node|tb_insert_text|dm_new_element|dm_link)'
```

- The real build printed nothing. The weakened one had a symbol for all ten.
- On a generated 4 MB page of short paragraphs, lists and tables, the weakened build took 31% more instructions and 52% more cycles (medians of 5 alternating runs). Its output was the same.
- The weakened binary was smaller, 965 KB against 1158 KB. A binary that shrinks for no clear reason is a hint.

So compare instructions and cycles after any sizeable change, including one outside the parser. [Benchmarking](playbook-benchmarking.md) has the steps.

## What it costs

Forced inlining is part of why the binaries are large. It was applied to functions on the hot path, not everywhere: a new helper needs it only if it runs for every token, node or selector candidate and the check above shows it was left out.
