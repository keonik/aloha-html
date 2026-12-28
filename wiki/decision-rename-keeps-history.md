---
type: decision
summary: "Rename: dated records and raw results still say Marrow, on purpose."
status: active
date: 2026-12-27
---

# Old records keep the name Marrow

**2026-12-27.** `keonik/fibrin@14b51f3` renamed the package, the namespace and every public path from `marrow` to `fibrin`. It left benchmark numbers, dated records and raw results as they were. Those describe what was measured or found under the old name, and they were not run again.

Don't sweep up the remaining mentions. As of 2026-12-27 at `keonik/fibrin@801c613` they are:

- `bench/results/*.json`, whose engines are named `marrow`, `marrow-pgo` and so on. `bench/report.py` maps the old names to the new ones when it reads a file, so it needs the word too.
- `bench/RESULTS.md` and `docs/research/novelty-check-2026-12-26.md`. Each says near the top that the project is now Fibrin.
- The migration notes in `README.md` and `CHANGELOG.md`.
- The `v0.1.0` and `v0.1.1` tags, which still hold the package `marrow`.

[PR #1](https://github.com/keonik/fibrin/pull/1) followed the same rule: it added the new name to the novelty check's title and left the text alone.

A path inside an old record can be out of date for the same reason. The novelty check names `bench/engines/marrow/main.blood`, which is `bench/engines/fibrin/main.blood` since the rename.
