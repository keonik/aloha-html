# fibrin on npm: waiting for checked numbers (27 December 2026)

The owner chose to publish only once the measured figures are in. Nothing has been published or
reserved on npm, and `package.json` says `"private": true`, so a publish of this branch is refused.
The library fixes are out separately as `v0.2.1`.

## Release steps

First: I Bench's figures go where `packages/npm/README.md` says `NUMBERS:` (delete that comment),
and this branch is merged into `main` and pushed. `homepage` and `repository` point at
`packages/npm` on `main`. Then, on the Mac with Blood 0.0.23:

```sh
git clone https://github.com/keonik/fibrin fibrin-release-src && cd fibrin-release-src
grep -c 'NUMBERS:' packages/npm/README.md      # must print 0; if not, stop
sed -i '' '/"private": true,/d' packages/npm/package.json
git commit -am "packages/npm: release 0.1.0"
sh packages/npm/scripts/build.sh
(cd packages/npm && npm pack --pack-destination ~/Development/fibrin-release)
shasum -a 256 ~/Development/fibrin-release/fibrin-0.1.0.tgz
npm login
npm view fibrin version                        # E404 means the name is still free
npm publish ~/Development/fibrin-release/fibrin-0.1.0.tgz
git push
```

## The package file as it stands

`/Users/glazed/Development/fibrin-release/fibrin-0.1.0.tgz`, 12 files, 375 kB packed, 1.5 MB
unpacked, sha256 `ebd986df761b38e51445cb78aa16111f4779d81ffada3e60128524eabf077b47`. Packing twice
gives the same bytes. It is for checking and measuring: it has `private`, and no figures, so the
steps above replace it with a file that has a different checksum.

`LICENSE`, `NOTICE`, `README.md`, `package.json`, `parser.wasm`, `src/api.js`, `src/core.js`,
`src/index.d.ts`, `src/jquery.js`, `src/node.js`, `src/web.d.ts`, `src/web.js`.

## Proposed

- **Version:** `0.1.0`, the first release of the JavaScript API, versioned apart from the library.
- **Description:** "A read-only, cheerio-style HTML parser for scraping: the WHATWG HTML standard and
  CSS selectors, in one WebAssembly file with no dependencies."
- **engines:** Node `^20.19.0 || ^22.12.0 || ^24.0.0 || ^26.0.0`, Bun `>=1.5.0`.

## Environments, from that file

The check is 13 behaviours (selecting, the new methods, encodings, errors, 2,000 documents, 100,000
links, 100,000 nested elements).

| where | result |
|---|---|
| Node 24.24.0, 26.15.1, Bun 1.5.0, macOS arm64: `fibrin`, `fibrin/web`, `require()` | pass |
| Docker arm64: Node 20.19.0, 22.12.0, 24.24.0, 24.24.0 Alpine, Bun 1.5.0 | pass |
| Docker x86-64 (emulated): Node 22.24.0 | pass |
| Chrome 159 headless: import map; Vite 8.4.6 build; esbuild 0.28.2 with `--loader:.wasm=file` | 13/13 |
| wrangler 4.177.0, local workerd: loads and runs, not Cloudflare's limits | 13/13 |

Not repeated on this file; run on earlier builds of the same code:

- Node 20.20.2 and 22.12.0/22.24.0 on glibc arm64 beyond the row above; Deno 2.9.9 smoke run.
- The whole test suite on Node 20.19.0 and 22.12.0.
- The Vite dev server, TypeScript 7.1.2 strict types.
- The two setups that fail, which the README covers: esbuild's default (the `.wasm` is not copied)
  and a Node bundle with fibrin inlined.

## Against cheerio

- All 22 bench pages: 13,882 checks of the new methods and selectors, no differences.
- A hand-built page of awkward cases (form values, `data-*` types, positions before combinators):
  89 of 89 match.
- 64,000 random selector runs and 40,000 random inputs: no differences, no failures.
- Known differences are listed in the README.

## Selectors

- Sibling combinators took 11 to 12 s over 80,000 siblings. Fixed in `v0.2.1`, with the
  exponential descendant search.
- Over 4,096 characters is refused by the package.
- Still not safe from strangers, and the README says so: `:has()` with two or more parts and
  `:contains` can be quadratic.

## This branch against `main`

On top of `main` at `867ede7` (`v0.2.1`): the package, `compile_jquery` and `Document.table()` (both
under "Unreleased" in the changelog), and a more exact wording of one 0.2.1 changelog entry.

## Not checked

Real Cloudflare (128 MB memory limit; a large page may exceed it, since the parser only replaces its
instance past 256 MB), Firefox, Safari, Windows, Intel Macs, webpack, Rollup alone, Next.js,
TypeScript's old `node10` resolution, Bun before 1.5, a real `npm publish` and the release steps as
a whole, and speed with the current code beyond one A/B that showed no clear slowdown on a loaded
machine.
