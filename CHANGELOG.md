# Changelog

## 0.2.1 (not yet tagged)

Two ways a selector could hang a program on a large or hostile page. Matches are the same as before.

- **Fixed: some selectors took exponential time.** A chain of descendant or `~` combinators tried
  every subset of the ancestors or siblings when it failed. `section div div div div div` over 120
  nested `<div>`s took 1.2 s, and it grew combinatorially with depth.
- **Fixed: sibling selectors took quadratic time on long rows of siblings.** `div ~ p` and
  `p:has(~ div)` took 12 s over 80,000 siblings. `:has()` with two or more parts, such as
  `:has(~ a b)`, can still be quadratic.

## 0.2.0 (2026-12-27)

**Marrow is now called Fibrin.** This breaks every user of the library and the CLI. Parsing,
selectors, serialization and the API are otherwise the same as 0.1.1.

What to change:

| was | now |
|---|---|
| `Dep { name: "marrow" }` | `Dep { name: "fibrin" }` |
| `github:keonik/marrow` | `github:keonik/fibrin` |
| `marrow.parse`, `marrow.Document` and every other `marrow.` name | `fibrin.parse`, `fibrin.Document`, ... |
| `blood build bmarrow.main -o bmarrow` | `blood build fibrin.cli.main -o fibrin` |

- For a Git dependency: `blood pkg remove marrow`, then
  `blood pkg add github:keonik/fibrin@v0.2.0`.
- The CLI's help and error messages say `fibrin`. Its commands, options and exit statuses are the same.
- The `v0.1.0` and `v0.1.1` tags stay as they were, with the package and namespace `marrow`.
- The published benchmarks were measured under the old name and have not been run again.
