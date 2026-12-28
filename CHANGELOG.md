# Changelog

## Unreleased

- **`compile_jquery(css)`:** `compile` that also accepts jQuery's `:contains(text)`, which is not
  CSS. It matches an element whose `textContent` has the text in it. `compile` and
  `query_selector` refuse it as before.
- **`Document.table()`:** the whole tree as flat arrays in document order (`Table`, 7 words per node
  as `TABLE_STRIDE` says), for a host that reads memory instead of calling back for every node.
  The JavaScript package in `packages/npm`, `aloha-html` on npm, is built on it.

## 0.2.1 (2026-12-27)

Two ways a selector could hang a program on a large or hostile page. Matches are the same as before.

- **Fixed: some selectors took exponential time.** A chain of descendant or `~` combinators tried
  every subset of the ancestors or siblings when it failed. It was only slow when the page also had
  an element matching the first part of the selector: `section div div div div div` over 120 nested
  `<div>`s with a `<section>` in the page took 1.2 s, and it grew combinatorially with depth.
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
