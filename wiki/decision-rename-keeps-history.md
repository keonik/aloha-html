---
type: decision
summary: "Renames: dated records and raw results still say Marrow or Fibrin, on purpose."
status: active
date: 2026-12-28
---

# Old records keep the old names

The project was `marrow` until 0.2.0 (`keonik/fibrin@14b51f3`), `fibrin` until 0.3.0, and is aloha-html since: repository and npm package `aloha-html`, Blood package, namespace and command `aloha`. Both renames left benchmark numbers, dated records and raw results as they were. Those describe what was measured or found under the old name, and they were not run again.

Don't sweep up the remaining mentions. They are:

- Raw results under `bench/` and `compat/results/`, whose engine names are `marrow` or `fibrin`. `bench/report.py` maps both to `aloha` when it reads a file, so it needs the words too.
- The written-up runs: `bench/RESULTS.md`, `bench/cc/`'s result and analysis pages, `compat/results/SUMMARY.md` and `docs/research/`.
- The migration notes in `CHANGELOG.md`.
- The tags up to `v0.2.1`, which hold the package `fibrin`, or `marrow` for `v0.1.x`.
- Links to pull requests and commits written before the rename. GitHub redirects them.

A path inside an old record can be out of date for the same reason: `bench/engines/marrow/` and `bench/engines/fibrin/` are now `bench/engines/aloha/`.

## Depending on it

A dependency on this repository needs `--name aloha`. Blood 0.0.23 names a fetched dependency after the repository and refuses a hyphen in it.
