---
type: decision
summary: "Why `compat/` is shaped as it is, and the traps its adapters work around."
status: active
date: 2026-12-28
---

# Compat adapters stay test-only

**2026-12-28.** `compat/` runs other parsers' test suites against aloha-html `867ede7` (v0.2.1). Its adapters are not a product: the numbers measure parser behaviour, and nothing here lets a user swap aloha-html into those libraries. See [compat/README.md](../compat/README.md).

- The bridge is built from a `git archive` of the pinned commit, so the parser measured is that commit and nothing from the working tree.
- The bridge adds no parsing behaviour. Its one inference is an attribute's namespace, which the public API does not expose and the standard fixes by name.

## Traps the adapters work around

- **Bridge handles belong to a thread.** `fb_parse` and `fb_take` must run on the same OS thread. Go moves goroutines between threads, so `zz_aloha.go` locks the thread; without it a different test failed on each run with "libaloha lost the result".
- **Go's cgo preamble is a comment**, which the ratchet refuses, so `suites-go.sh` writes it into the copy it builds.
- **lexbor applies a `<style>` when it is inserted**, so the adapter builds an element's children before inserting it.
- **lexbor lowercases SVG context names.** `foreignobject` must go to aloha-html as `foreignObject`, or the fragment is not an HTML integration point.
- **lexbor serializes a doctype's identifiers if they are set at all**, so a missing one stays unset.
- **libtest's per-test lines are unreliable for html5ever**, whose harnesses print over them. `report.mjs` reads the totals and the `failures:` lists, and `suites-rust.sh` runs one test thread.
