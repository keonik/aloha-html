---
type: problem
summary: Parse speed drops when the compiler stops inlining the hot loop, even after a change to code that never runs or to names only.
status: active
date: 2026-12-28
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

## A rename can do it

Added 2026-12-28, Blood 0.0.23 on Apple silicon. Renaming the package and namespace (`aae941f`) changed names only, and changed what Blood and LLVM inlined. Against the build before it (`74ea595`), per-page parse cycles rose by 3% to 9% on the HTML spec, gutenberg, wiki-countries and wiki-ja pages, instructions by 2% to 4%, and the `__text` section grew from 521 KB to 566 KB. Against v0.2.1 those four pages went from level or faster to 3% to 6% slower.

The part that was traced: `same_bytes`, marked `@inline`, had become a call inside the parse loop, where it compares names that are not built in. `@inline(always)` on it won back about half the loss on those pages. `@inline(always)` on `known_atom`, `bytes_eq_str` and `known_slot` added nothing measurable. The rest of the loss was not traced.

So a rename needs the same before-and-after check as a code change. The ten names below do not include `same_bytes`, so also compare the calls the parse loop makes, from `llvm-objdump -d` on both builds.

## Too much inlining does it too

Added 2026-12-30, Apple M4 Max. Moving the pin from Blood 0.0.23 to 0.0.27 made table and selector queries on 4,000 pages about 10% slower, with 3% fewer instructions retired, so the instruction count alone did not show it. Parsing was unchanged. `@inline(never)` on `Selector.hit` in `match.blood` removed the gap; 0.0.28 behaves as 0.0.27 does.

- **It is the other way round on 0.0.23,** where the same line makes queries take 28% to 42% longer (4,000 pages, alternating runs, 30 December 2026).
- **Where it shows:** on performance cores, at normal priority, querying each freshly parsed page once (`ccbench work`). Under `taskpolicy -b` it did not show.
- **What did not fix it:** `@inline` or no annotation on `hit`, or `@inline(never)` on `walk`, `prepare` or `match_from`.

The WebAssembly build showed it as size. On 0.0.27 `tb_in_caption`, which falls through to the in-body rules, was inlined into four callers and `parser.wasm` grew by 18%. `@inline(never)` on it gave a file smaller than 0.0.23 built, and left the native code the same size.

**Measure both annotations again each time the pin moves.** `@inline(never)` on `Selector.hit` and on `tb_in_caption` work around choices one compiler made, and the first is a large loss on 0.0.23. Run `ccbench work` with and without the line on `hit`, on performance cores, and compare the size of `parser.wasm` with and without the line on `tb_in_caption`.

## How to notice it

Checked 2026-12-27 at `keonik/fibrin@801c613` with Blood 0.0.23 on Apple silicon, by building a copy with every `@inline(always)` weakened to `@inline`.

Look for the hot functions in the symbol table. If one has a symbol of its own, at least one call to it was not inlined:

```sh
blood build --symbols mbench.main -o /tmp/mb
nm /tmp/mb | grep -v '\.cold\.' |
    grep -E 'aloha\.(tb_process|tk_next|tk_tag|tk_text_run|tb_body_start|tb_body_end|tb_insert_node|tb_insert_text|dm_new_element|dm_link)'
```

- The real build printed nothing. The weakened one had a symbol for all ten.
- On a generated 4 MB page of short paragraphs, lists and tables, the weakened build took 31% more instructions and 52% more cycles (medians of 5 alternating runs). Its output was the same.
- The weakened binary was smaller, 965 KB against 1158 KB. A binary that shrinks for no clear reason is a hint.

So compare instructions and cycles after any sizeable change, including one outside the parser. [Benchmarking](playbook-benchmarking.md) has the steps.

## What it costs

Forced inlining is part of why the binaries are large. It was applied to functions on the hot path, not everywhere: a new helper needs it only if it runs for every token, node or selector candidate and the check above shows it was left out.
