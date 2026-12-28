# aloha-html against other parsers' test suites

The same tests each library runs on itself, run against aloha-html v0.2.1 (`867ede7`), with the unmodified library as the baseline. Full tables, failure causes and versions:
[results/SUMMARY.md](results/SUMMARY.md); every failing test by name: `results/summary.json`.

## Rerun it

```sh
./compat/run.sh
```

Needs blood 0.0.23, Node 20+, Go 1.26+, Rust (cargo), CMake, clang, Python 3, git and network
access to GitHub, npm, crates.io and the Go module proxy. Only tried on macOS (Apple silicon).
Everything is downloaded and built under `compat/.work`; the commits are pinned in `versions.env`.
It runs at most 4 jobs at once and waits while the 1-minute load is over 8 (`ALOHA_MAX_LOAD`).

`run.sh` packs the npm package from the commit pinned in `versions.env` (needs a clang with the
wasm32 target and `wasm-ld`), or takes a tarball in `ALOHA_TGZ`.

The pins are the commit that renamed the project, because the bridge and the adapters now use the
new names. To reproduce the published tables, run `compat/run.sh` from a checkout of `28f1c7e`, the
last commit before the rename. Its npm rows used a tarball with sha256
`ebd986df761b38e51445cb78aa16111f4779d81ffada3e60128524eabf077b47`, built before the package was on
npm from commit `0105796`.

## What "with aloha-html" means

aloha-html has no C ABI and no API shaped like these libraries, so each suite runs on an adapter that
lives here and ships to nobody. The test files are not edited, with the two exceptions below.

| Library | What is replaced |
|---|---|
| parse5 | `Parser.parse` and `Parser.parseFragment`; parse5's tree adapters and serializer stay |
| cheerio | its `parse5` import; or, for the `load()` row, `load` and `loadBuffer` |
| html5ever | the tree builder behind `driver::parse_document` and `parse_fragment`; the tokenizer stays |
| scraper | runs on that html5ever |
| x/net/html | `ParseWithOptions` and `ParseFragmentWithOptions` |
| lexbor | the document and fragment parsing entry points, which then build a lexbor DOM |

- "Matched" runs set aloha-html's public options to the library's behaviour (`ALOHA_MATCH=1`); marker
  runs feed the parser `<x-poison></x-poison>` instead of the input (`ALOHA_POISON=1`).
- `bridge/` is a small Blood library that exports aloha-html's public API as a C library. The parser is
  exactly the pinned commit.
- The exceptions: cheerio's `load()` row reads the fixtures' `load([])` as `load("")`; lexbor's
  tree-construction test stops at the first mismatch, so it is patched, for original and aloha-html
  alike, to report every case.
- Swapping parse5's parser leaves its tokenizer, SAX and rewriting streams on parse5, and tests of
  those would pass with any parser. Hence the "parser-dependent" column: the tests that fail when
  the parser is handed a marker instead of the input. Quote that column.

## What the numbers support

- aloha-html passes all 7042 tokenizer cases of html5lib-tests (c5495c5); parse5, html5ever and lexbor
  pass 7014.
- On the current web-platform-tests tree construction (078ddfb) aloha-html passes 1967 of 1973, the
  other six needing JavaScript; parse5 1836, html5ever 1863, lexbor 1870, x/net/html 1864. On the
  older corpus parse5 pins (a9f4496) aloha-html passes 1743 of 1764 and parse5 passes all. Give both.
- With aloha-html in place of parse5, cheerio's own tests pass 775 of 777 (555 of 557
  parser-dependent); both failures ask for source locations.
- With aloha-html's tree builder, html5ever passes 17649 of 17663 rcdom tests (3545 of 3559
  parser-dependent), and scraper passes 32 of 32.
- x/net/html: 7710 of 7720 (1787 of 1797 parser-dependent).
- lexbor: 131 of 134 test executables; 3564 of 3572 tree-construction checks.

## What they do not support

- **"Drop-in replacement"**, for any of these. Nothing a user can install swaps aloha-html into them.
  The numbers show how compatible the parser's behaviour is, through adapters written for the test.
- **parse5**: 17361 of 19568 (5218 of 7425 parser-dependent). Most failures assert parse errors,
  which aloha-html does not report.
- **The npm package as a parse5 replacement**: 16905 of 19568 (4762 of 7425 parser-dependent).
- **The npm package as a cheerio replacement**: 231 of 777 through its `load()`. It is read-only.
  Its 773 of 777 as cheerio's parser uses an adapter that rebuilds cheerio's tree from the package's.
- **htmlparser2 and domhandler** (cheerio's parser for XML and the slim build; its default for HTML
  is parse5): not swapped. Their tests assert a SAX event stream, lenient non-standard HTML and XML.
- Anything about html5lib's serializer tests (run for no engine) or about speed.

## Fixes that would raise compatibility most

Proposals; none is applied here.

| Fix | Failures it addresses |
|---|---|
| Report parse errors (code and position) | parse5: 2046 with the C bridge, 1982 with the npm package |
| npm package: mutation | cheerio `load()`: 369 |
| npm package: the missing cheerio methods and statics | cheerio `load()`: 154 |
| npm package: fragment context for any element | parse5: 428; cheerio: 1 |
| npm package: doctype public and system ids, a scripting option, attribute namespaces | parse5: 77 and 33; cheerio: 1 |
| Source locations | parse5: 55; cheerio: 2; html5ever: 1 |
| npm package: the `processing_instructions` and depth options | parse5: 20 |
| Duplicate-attribute flag; an error past a depth limit; tree-builder events | html5ever: 3; x/net: 3; parse5: 2 |

Each count is of the failures with that cause; a fix that adds an API still needs an adapter, or a
compatibility layer, before a user benefits. Supporting these libraries for real also means shipping
that layer: a parse5-compatible npm entry point first, since it would serve cheerio too.

The customizable `<select>` failures (75 in parse5, 2 in html5ever) are not in the table: aloha-html
follows the newer standard there. Processing instructions are already a public option
(`processing_instructions: false`) wherever a suite expects comments.

htmlparser2 compatibility would need an event API, a lenient mode and an XML mode: in effect a
second parser. Not recommended.
