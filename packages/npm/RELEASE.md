# fibrin on npm: ready for a yes or no (27 December 2026)

Nothing has been pushed, published or reserved. `package.json` says `"private": true`, so
`npm publish` refuses until someone removes that line.

## Proposed

- **Version:** `0.1.0`. It is the first release of the JavaScript API, and versions separately from
  the Blood library.
- **Description:** "A fast, read-only, cheerio-style HTML parser for scraping: the WHATWG HTML
  standard and CSS selectors, in one WebAssembly file with no dependencies." "Fast" rests on the
  prototype numbers in REPORT.md until I Bench has checked it.
- **Keywords:** html, parser, html5, whatwg, css-selectors, cheerio, scraper, scraping,
  web-scraping, wasm, webassembly.
- **Repository:** `git+https://github.com/keonik/fibrin.git`, directory `packages/npm`, with
  `homepage` and `bugs` to match.
- **engines:** Node `^20.19.0 || ^22.12.0 || ^24.0.0 || ^26.0.0`, Bun `>=1.5.0`.

## What ships (`npm pack --dry-run`: 12 files, 375 kB packed, 1.5 MB unpacked)

`LICENSE`, `NOTICE`, `README.md`, `package.json`, `parser.wasm`, `src/api.js`, `src/core.js`,
`src/index.d.ts`, `src/jquery.js`, `src/node.js`, `src/web.d.ts`, `src/web.js`. No benchmark,
native experiment, tests or reports.

## Environments, from the packed file

The check is 13 behaviours (selecting, the new methods, encodings, errors, 2,000 documents, 100,000
links, 100,000 nested elements) through both `fibrin` and `fibrin/web`, plus `require()`.

| where | result | what it shows |
|---|---|---|
| Node 24.24.0, 26.15.1, Bun 1.5.0, macOS arm64 | pass | install and both entries |
| Docker: Node 20.19.0, 20.20.2, 22.12.0, 22.24.0, 24.24.0 (glibc arm64); 24.24.0 Alpine; 22.24.0 x86-64 (emulated); Bun 1.5.0 | pass | Linux, both engine floors, musl, x86-64 |
| Docker: Node 20.19.0 and 22.12.0 | 31 of 31 tests | the whole suite at the floors, on the built files |
| Chrome 159, headless, import map | 13/13 | `fibrin/web` in a real browser |
| Vite 8.4.6, build and dev, in Chrome | 13/13 | nothing to configure |
| esbuild 0.28.2, default, in Chrome | **fails** | the `.wasm` is not copied; the error now says so |
| esbuild, `--loader:.wasm=file`, in Chrome | 13/13 | the README's recipe |
| esbuild, Node target, inlined / external | **fails** / passes | the README says to leave it external |
| wrangler 4.177.0, workerd 1.20261217.1, local | 13/13 | loads and runs; not Cloudflare's limits |
| Deno 2.9.9 | pass | a smoke run only |

The container and Chrome runs came before the last README edits; the code was the same, except that
the fetch error message was added between the two Chrome rounds.

## Against cheerio

- All 22 bench pages: 13,882 checks of the new methods and selectors, no differences.
- A hand-built page of awkward cases (form values, `data-*` types, positions before combinators):
  89 of 89 match.
- 64,000 random selector runs and 40,000 random inputs: no differences, no failures.
- Known differences are listed in the README.

## Selectors

- Sibling combinators took 11 to 12 s over 80,000 siblings, including `h1 ~ span` and
  `p:has(~ div)`. Now a few milliseconds.
- Over 4,096 characters is refused by the package.
- Still not safe from strangers, and the README says so: `:has()` with two or more parts and
  `:contains` can be quadratic.

## Before publishing

1. Your yes, then remove `"private": true`.
2. Put I Bench's checked figures in the README's marked place, or delete that section.
3. Push the branch: `homepage` and `repository` point at `packages/npm` on `main`.
4. `npm run build` on the release commit, then `npm pack`, then publish. There is no CI for this.

## Branches

- `keonik/selector-backtracking-0.2.1` (`80ec914`, `3c0d756`): the exponential-selector fix, its
  test, changelog and version, off `main` at `bd6cb9e`. All suites pass: check, test, lint, tree
  construction (1967/1973, the six known script cases, also byte by byte), tokenizer, encoding,
  chunked fuzz and decoders.
- `keonik/npm-package-prototype` sits on top of that branch, so 0.2.1 goes out first and this
  follows without conflict. It also has two library changes that are **not** in 0.2.1: the sibling
  fix (`9fe51b7`) and `compile_jquery` for `:contains` (`c9756c0`, `418c20c`). Neither has a
  changelog entry yet.

## Not checked

Real Cloudflare (128 MB memory limit; a large page may exceed it, since the parser only replaces its
instance past 256 MB), Firefox, Safari, Windows, Intel Macs, webpack, Rollup alone, Next.js, TypeScript's
old `node10` resolution, Bun before 1.5, whether `npm install fibrin` will get this name on the day,
and speed with the new code beyond one A/B: select-and-read over the 22 pages was 267 to 283 ms in
Node before and 277 to 298 after, 202 to 213 in Bun before and 201 to 242 after, on a loaded machine.
The runs overlap, so that shows no clear slowdown and cannot rule out a few per cent.
