# fibrin for JavaScript: prototype report, 27 December 2026

**Verdict.** It does not lose the select-and-read job. From a string, parse plus `a[href]` with text
and `href` for every match, over 22 real pages (39.9 MB):

| | fibrin (wasm) | htmlparser2 | cheerio | parse5 (hand-written loop) | node-html-parser |
|---|--:|--:|--:|--:|--:|
| Node 24 | **275 ms** | 701 | 1492 | 1119 | 706 |
| Bun 1.5 | **206 ms** | 283 | 643 | 588 | 538 |

That is 5.4 times faster than cheerio in Node and 3.1 times in Bun. Against htmlparser2, which does
not follow the HTML standard, it is 2.5 times in Node and only 1.4 times in Bun.

**Worth it?** Yes, as a read-only, spec-compliant, cheerio-shaped parser for scraping and
extraction. Not yet as a replacement for cheerio, parse5 or jsdom in general: documents cannot be
changed, and there is no parse5-style tree for jsdom to consume.

**Where JavaScript use loses:**

- Walking every node as an object in Bun: 331 ms against htmlparser2's 239.
- Memory for that walk on the 16 MB spec in Bun: 600 MiB against 264.
- The first call in Node on a small page: 15.0 ms against htmlparser2's 7.1 (import plus first call
  is still lower, 16.8 against 20.1).

## Route: WebAssembly

Build one `.wasm` with `--target wasm32-unknown-unknown --emit cdylib`. It has no imports at all, so
it needs no WASI and no glue beyond about 200 lines of JavaScript.

| | WebAssembly | Node-API addon |
|---|---|---|
| Install | 358 KB tarball, 1.3 MB unpacked, 1 package | about 1.06 MB per platform (measured on macOS arm64 only) |
| Platforms | one file for every OS and CPU with wasm SIMD | one build per platform. Blood documents macOS arm64, Linux x86-64-v3 (newer CPUs only), Linux arm64 (Armv8.2), Windows experimental; Intel Mac by cross-compiling |
| Maintenance | one build, one artifact | a C shim, a build matrix, per-platform packages |
| Select job, Node / Bun | 275 / 206 ms | 240 / 148 ms (13% and 28% faster) |
| Parse only, Node / Bun | 117 / 100 ms | 116 / 59 ms |
| Deep recursion on bad input | a JavaScript exception | **segfault, the whole process dies** (exit 139, reproduced) |

The addon in `native-experiment/` reuses the WebAssembly JavaScript and copies through a
JavaScript-owned buffer, so it does not show the best a native addon could do with a `Buffer`. It is
an experiment and does not check bounds.

A plain C-ABI library (`--emit cdylib`) was not tried: Bun can load one with `bun:ffi`, but Node 24
would need an FFI dependency, and Node-API covers both.

For comparison, installed size: parse5 0.9 MB (2 packages), htmlparser2 1.6 MB (6), node-html-parser
3.4 MB (10), cheerio 9.2 MB (21).

## How the speed survives

Nothing crosses the boundary per node or per match. `load` parses inside WebAssembly. A selector is
one call that returns all matching row numbers. The first time anything is read, the whole tree is
copied out once as flat arrays plus four strings (`table.blood`); `text`, `attr` and walking are
then ordinary JavaScript. Text is stored in document order, so the text of any element is one slice.

## Timings

Prototype numbers, not for publishing. Apple M4 Max, shared machine, each process started only when
the 1-minute load was under 6 (2.8 to 5.9). Warm: median of 7 runs (3 for large pages) after 2
warm-up runs, garbage collected between runs, so collection cost is mostly outside the timing.
Raw data: `bench/results.json`; all tables: `node bench/report.mjs`.

Whole corpus, one pass, ms. "parse" for fibrin leaves the tree inside WebAssembly; **"parse to
JS" is the fair comparison** with the others' parse.

| from a string | parse Node / Bun | parse to JS | select and read | walk (objects) | walk (flat table) |
|---|--:|--:|--:|--:|--:|
| fibrin | 117 / 100 | 175 / 164 | 275 / 206 | 507 / 331 | 193 / 163 |
| parse5 | 1037 / 522 | same as parse | 1119 / 588 | 1060 / 552 | |
| cheerio | 1209 / 608 | same as parse | 1492 / 643 | 1324 / 627 | |
| htmlparser2 | 565 / 243 | same as parse | 701 / 283 | 608 / 239 | |
| node-html-parser | 465 / 396 | same as parse | 706 / 538 | 556 / 437 | |

| from a Buffer | parse Node / Bun | parse to JS | select and read | walk (objects) | walk (flat table) |
|---|--:|--:|--:|--:|--:|
| fibrin | 62 / 96 | 123 / 158 | 235 / 196 | 439 / 331 | 146 / 163 |
| parse5 | 1056 / 520 | same as parse | 1112 / 581 | 1080 / 573 | |
| cheerio | 1276 / 588 | same as parse | 1590 / 688 | 1380 / 618 | |
| htmlparser2 | 582 / 251 | same as parse | 694 / 284 | 627 / 243 | |
| node-html-parser | 456 / 419 | same as parse | 749 / 576 | 542 / 484 | |

Select and read on single pages, from a string, ms (Node / Bun):

| | 0.10 MB (hn) | 0.23 MB (mdn) | 2.09 MB (wiki-ww2) | 16.1 MB (spec) |
|---|--:|--:|--:|--:|
| fibrin | 1.02 / 0.57 | 1.67 / 1.01 | 11 / 7.5 | 127 / 95 |
| htmlparser2 | 3.08 / 0.94 | 5.36 / 1.26 | 30 / 11 | 281 / 126 |
| cheerio | 11 / 1.99 | 16 / 3.50 | 67 / 26 | 597 / 293 |

First call in a new process, select job, ms (import + first call):

| | hn Node | hn Bun | wiki-rust (1.08 MB) Node | wiki-rust Bun |
|---|--:|--:|--:|--:|
| fibrin | 1.8 + 15.0 | 3.4 + 5.0 | 1.8 + 25.7 | 3.2 + 11.9 |
| htmlparser2 | 13.0 + 7.1 | 6.4 + 4.8 | 12.5 + 25.4 | 6.6 + 18.1 |
| cheerio | 70.2 + 14.5 | 17.3 + 11.4 | 68.3 + 49.9 | 17.7 + 34.0 |
| parse5 | 7.5 + 11.5 | 3.8 + 8.1 | 7.9 + 38.4 | 3.9 + 28.1 |

Peak resident memory on the 16 MB spec from a Buffer, MiB, one job per process, runtime included
(about 59 in Node and 30 in Bun before the library is imported), Node / Bun:

| | parse | parse to JS | select and read | walk (objects) |
|---|--:|--:|--:|--:|
| fibrin | 306 / 172 | 408 / 263 | 445 / 292 | 560 / 600 |
| htmlparser2 | 357 / 264 | same | 365 / 278 | 352 / 264 |
| parse5 | 434 / 468 | same | 450 / 444 | 447 / 434 |
| cheerio | 743 / 808 | same | 770 / 823 | 743 / 815 |

The engines do not all find the same things. fibrin, parse5 and cheerio agree on 134,671 links;
htmlparser2 finds 134,650 and node-html-parser 131,170.

## Correctness

- On all 22 pages: same match counts as cheerio for 20 selectors, same text, `href` and `class` for
  every match (all but `*`), same document text, and serialization identical to parse5 8.1.1.
- 160,000 random combinator and `:has` selector runs against cheerio's engine: no differences.
- cheerio 1.2.0 bundles parse5 7.3.0, whose tree can differ from parse5 8.1.1 on nested `<b>`.
  fibrin matches 8.1.1.

## The API

`load`, `$(selector, context)`, `text`, `attr`, `html`, `$.html`, `find`, `filter`, `is`,
`closest`, `children`, `parent`, `next`, `prev`, `eq`, `first`, `last`, `each`, `map`, `get`,
`toArray`, `hasClass`, and read-only nodes with cheerio's property names. TypeScript types included.
No install script, no build tools. The missing cheerio features are listed in [README.md](README.md);
the big one is that nothing can be changed.

## Memory safety for the caller

- **What frees a document:** the garbage collector. There is no `free()` to forget. A document is
  its source plus the table, both in JavaScript memory. WebAssembly holds at most 2 parsed trees and
  parses again if an older document is selected from, so alternating between three or more documents
  costs a parse each time.
- **WebAssembly memory never shrinks.** Past 256 MiB, the next `load` replaces the instance.
- **Found and fixed:** returned strings were slices of a document-wide string, so keeping one `href`
  from each of 200 pages held 250 MiB. Strings are now copied out; the Node test guards it. A kept
  node or selection still keeps its whole document, as in cheerio.
- **Bad input:** the cases in `bounds_tests.blood` and more run through JavaScript within their time
  limits, and 100,000 random inputs through every read call caused no failure. A trap or stack
  overflow becomes `ParserError`, the instance is replaced, and earlier documents still work.
- **Found and fixed in the parser itself:** a chain of descendant combinators took exponential time
  (`section div div div div div` over 120 nested divs: 1.2 s; cheerio 0.5 ms). It is a separate
  commit and also affects the Blood library and CLI on `main`, which should get it.
- **Still open:** long sibling chains are quadratic (200,000 elements with a 200,000-part `+`
  selector took 77 s). Do not run selectors written by strangers.

## What is weak

- Read-only.
- Node is much slower from a string than from a Buffer (117 against 62 ms to parse). The extra UTF-8
  encoding step is the likely cause; not profiled.
- The object walk and its memory, above.
- Rests on Blood, which is pre-alpha and pinned to 0.0.23. Building needs a non-Apple clang and
  `wasm-ld`.
- `Document.table` had to go into the root Blood package to be fast.
- Lone surrogates in a string become U+FFFD.

## Not checked

A real browser, Cloudflare Workers or another edge runtime (the `./web` entry was run only under
Node and Bun); any bundler; Node 20 or 22 (`engines` says 20.19, untested); Linux, Windows, Intel;
linkedom, happy-dom, Bun's `HTMLRewriter`, or lexbor-based npm packages; inputs near the 4 GB wasm
limit; shrinking the `.wasm`; a forged document handle; publishing.

## Versions

Blood 0.0.23 (`d1b78d0b`), clang 22.1.8 (Homebrew), wasm-ld 23.1.5 (from rustup), Node 24.24.0,
Bun 1.5.0, cheerio 1.2.0, parse5 8.1.1, htmlparser2 12.0.0, css-select 7.0.0, domutils 4.1.2,
node-html-parser 9.0.23, TypeScript 7.1.2, macOS 27.3.1.

Installed from `npm pack` into empty folders: Node 24.24.0 and Bun 1.5.0, plus a quick run on Node
26.15.1 and Deno 2.9.9. Timings were taken before the rebase onto 0.2.0, which renamed the Blood
namespace; the rebuilt package passes the same tests.

## Reproducing

```sh
cd packages/npm
npm run build && npm test
(cd bench && npm ci) && sh ../../bench/fetch.sh
node bench/run.mjs && node bench/report.mjs      # needs native-experiment/build.sh first
node test/fuzz-selectors.js && node test/fuzz-input.js
```
