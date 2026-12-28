---
type: problem
summary: "Markup or selectors that take quadratic time or worse: what was fixed, how, and what is still open."
status: active
date: 2026-12-27
---

# Quadratic input

A page's author controls how deep, how wide and how repetitive it is. Any walk over ancestors, siblings, attributes or open elements that is repeated for each node can stall the program. This has come up in both the tree builder and the selector engine.

## Fixed

| Date | Commit | Input | Fix |
| --- | --- | --- | --- |
| 2026-12-25 | `089b7f0` | Tens of thousands of unclosed formatting tags | A cap on open formatting elements, and a budget for rebuilding them |
| 2026-12-25 | `089b7f0` | `<body>` or `<html>` repeated with new attributes | New attributes are collected and applied once at the end |
| 2026-12-25 | `089b7f0` | Text moved out of a table again and again | Moved text gets as much spare room again, so appends stay linear overall |
| 2026-12-27 | `80ec914` | A long chain of descendant or `~` combinators that fails | Each failure says how far back a retry could help (`Found` in `match.blood`) |
| 2026-12-27 | `f4f8ca3` | `div ~ p` and `p:has(~ div)` over 80,000 siblings | Long sibling walks are remembered; a one-part `:has(~ x)` looks once per parent |
| 2026-12-28 | `57054fa` | `:last-of-type` and the other of-type selectors over long rows | Positions from both ends are counted once per parent |
| 2026-12-28 | `caf2ac5` | `:has()` with several parts, and costly ancestor tests | `:has()` matches forwards from its anchor, and answers are remembered once a query has done a set amount of work |
| 2026-12-28 | `47d2028` | A literal `&` over and over | The entity search is bounded |
| 2026-12-28 | `1f52972` | NULs in CDATA sections | One scan looks for both the NUL and the end |
| 2026-12-28 | `8ee0de4` | Long scripts, comments or values fed in small chunks | An unfinished token is scanned again only once the waiting input has doubled |

The first row departs from the standard; `README.md`, "Hostile input", has the limits and how to turn them off. The two of 2026-12-27 are in `CHANGELOG.md` under 0.2.1, the ones of 2026-12-28 under Unreleased.

Added 2026-12-28, about the code at `keonik/fibrin@7a9898d`:

- **The rebuilding budget.** `bounds_tests.blood` parses 8,000 unclosed `<i>` tags and then 40,000 paragraphs. Without the budget each paragraph reopens every tag, which makes 320 million nodes.
- **Repeated `<body>` and `<html>`.** `tb_apply_merged` goes through every collected attribute once per element that received any. That stays linear because only `<html>` and `<body>` ever receive them.
- **Very wide tags.** `tk_duplicate` compares a new attribute with the earlier ones, and switches to a set at 32 attributes.

## Still open

**Superseded 2026-12-28:** `57054fa` and `caf2ac5` fixed both selectors in this table. What was still open that day is listed after it.

Measured 2026-12-27 at `keonik/fibrin@801c613`, Blood 0.0.23, with `fibrin count SELECTOR` on a page of N `<p></p>`. Instructions retired, one run each, parsing included:

| Selector | N = 10,000 | 20,000 | 40,000 | 80,000 |
| --- | --: | --: | --: | --: |
| `p:has(~ a b)` | 5.6 billion | 22.4 billion | 89.7 billion | not run |
| `p:last-of-type` | 0.93 billion | 3.6 billion | 14.5 billion | 57.7 billion |
| `p:last-child`, for scale | 0.02 billion | 0.03 billion | 0.06 billion | 0.10 billion |

- `:has()` with two or more parts after a sibling combinator is a known limit, stated in `f4f8ca3` and `CHANGELOG.md`.
- `:last-of-type` was not written down anywhere before this page. `qy_index_from_end` in `match.blood` walks all later siblings for each element when counting by type. By reading, `:only-of-type` can reach the same walk, and `:nth-last-of-type()` always does; neither was measured.

Open as of 2026-12-28 at `keonik/fibrin@f2a5752`, all found in review:

- After one tag with a huge number of attributes, each later tag with more than 32 attributes clears the same huge table (`tk_duplicate` in `tokenizer.blood`). Two fixes were tried and each cost 1 to 3% more cycles on ordinary pages.
- `[a*=b]` costs the value's length times the needle's, and a selector list costs its length times the number of nodes.

## Before adding a walk

- Ask what happens with 80,000 siblings, or with one attribute repeated on 40,000 tags. Depth is capped at 512 by default, but `max_depth: 0` removes the cap.
- Add a case to `bounds_tests.blood`. Its two-second limits are generous, so they catch quadratic growth and not a constant-factor slowdown.
- A remembered answer must not depend on something left out of its key. `match_earlier` keeps nothing under `:has()`, because there the answer depends on the anchor element. (Superseded 2026-12-28: since `caf2ac5`, `:has()` no longer goes through `match_earlier`.)

## Limits and remembered answers

Added 2026-12-28, read at `keonik/fibrin@d4d2790`:

- **Formatting elements** (`tree.blood`). Past the rebuilding budget, `tb_reconstruct` forgets the elements back to the last marker instead of rebuilding them, because each rebuild costs a node per open element. A third limit goes with the two in `README.md`: `MAX_LIST` holds the whole list, markers included, to 512 entries, so that the lookups that walk it stay constant. `max_formatting: 0` removes all three.
- **Moved text** (`tree.blood`). `Document.grown` records, for each text node moved to the side buffer, where its spare room ends.
- **How a match ended** (`match.blood`). Without `Found`, a failing chain of descendant combinators tries every subset of the ancestors. `Here`: another sibling or ancestor in place of this one might match. `Deeper`: only a different element further down and to the right might. `Never`: the ancestors ran out, so nothing will. No test fails if the descendant loop ignores `Never` (tried 2026-12-28), probably because answers are now remembered once a query has done enough work.
- **Sibling walks** (`match.blood`). `Query.earlier` keeps what a walk found, by compound and element, so that the next sibling does not walk it again. Walks of up to 8 steps (`SHORT_WALK`) are not worth remembering.
