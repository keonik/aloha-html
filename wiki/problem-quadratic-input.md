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

The first row departs from the standard; `README.md`, "Hostile input", has the limits and how to turn them off. The last two are in `CHANGELOG.md` under 0.2.1.

## Still open

Measured 2026-12-27 at `keonik/fibrin@801c613`, Blood 0.0.23, with `fibrin count SELECTOR` on a page of N `<p></p>`. Instructions retired, one run each, parsing included:

| Selector | N = 10,000 | 20,000 | 40,000 | 80,000 |
| --- | --: | --: | --: | --: |
| `p:has(~ a b)` | 5.6 billion | 22.4 billion | 89.7 billion | not run |
| `p:last-of-type` | 0.93 billion | 3.6 billion | 14.5 billion | 57.7 billion |
| `p:last-child`, for scale | 0.02 billion | 0.03 billion | 0.06 billion | 0.10 billion |

- `:has()` with two or more parts after a sibling combinator is a known limit, stated in `f4f8ca3` and `CHANGELOG.md`.
- `:last-of-type` was not written down anywhere before this page. `qy_index_from_end` in `match.blood` walks all later siblings for each element when counting by type. By reading, `:only-of-type` can reach the same walk, and `:nth-last-of-type()` always does; neither was measured.

## Before adding a walk

- Ask what happens with 80,000 siblings, or with one attribute repeated on 40,000 tags. Depth is capped at 512 by default, but `max_depth: 0` removes the cap.
- Add a case to `bounds_tests.blood`. Its two-second limits are generous, so they catch quadratic growth and not a constant-factor slowdown.
- A remembered answer must not depend on something left out of its key. `match_earlier` keeps nothing under `:has()`, because there the answer depends on the anchor element.
