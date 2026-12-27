# Changelog

## 0.2.0 (not yet tagged)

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
  `blood pkg add github:keonik/fibrin@<tag or commit SHA>`.
- The CLI's help and error messages say `fibrin`. Its commands, options and exit statuses are the same.
- The `v0.1.0` and `v0.1.1` tags stay as they were, with the package and namespace `marrow`.
- The published benchmarks were measured under the old name and have not been run again.
