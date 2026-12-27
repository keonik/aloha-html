# fibrin

**A read-only HTML parser for Node and Bun with cheerio's API.** Use it in place of cheerio when you
load a page, pick things out of it and throw it away: scraping, extraction, link checking, tests.
It parses as browsers do (the WHATWG standard), runs as one WebAssembly file, and has no
dependencies, no install script and nothing to compile.

It cannot change a document. If you build or rewrite HTML, keep cheerio.

```sh
npm install fibrin
```

```js
import { load } from 'fibrin';

const $ = load('<h1>Docs</h1><ul><li><a href="/a">First</a><li><a href="/b">Second</a></ul>');
console.log($('h1').text()); // Docs
console.log($('li a').map((_, a) => $(a).attr('href')).get()); // [ '/a', '/b' ]
```

`load` takes a string, or a `Buffer`, `Uint8Array` or `ArrayBuffer`, whose encoding is then worked
out as a browser would (byte order mark, `<meta charset>`, and so on). Nothing needs freeing.
TypeScript types are included. It is ESM; on the Node versions supported, `require('fibrin')` works
too.

## Speed

<!-- NUMBERS: checked figures go here. Do not publish until they do, and delete this comment then. -->
Measured comparisons will follow.

Where it is slower: visiting every node as an object in Bun is slower than with htmlparser2, and
takes more than twice its memory on a very large page. For a full tree walk, read the flat table
from `$.table()`, which makes no object per node, or use htmlparser2.

## What you can use

- `load`, `$(selector, context)`, `$.root()`, `$.html()`, `$.text()`
- Reading: `text`, `attr`, `data`, `val`, `html`, `hasClass`, `index`, `toString`
- Moving: `find`, `parent`, `parents`, `parentsUntil`, `closest`, `children`, `contents`,
  `siblings`, `next`, `nextAll`, `prev`, `prevAll`
- Narrowing: `filter`, `not`, `has`, `is`, `eq`, `first`, `last`, `slice`, `add`, `end`
- Looping: `each`, `map`, `get`, `toArray`, `for...of`
- Selectors: CSS, including `:has`, `:not`, `:is` and the `nth` family, plus `:contains()`,
  `:first`, `:last` and `:eq()`
- Nodes have cheerio's read properties: `tagName`, `name`, `type`, `attribs`, `data`, `parent`,
  `children`, `firstChild`, `next`, `prev`, `nextSibling`, `previousSibling`

A call that would change the document throws `ReadOnlyError`. A selector it cannot read throws
`SelectorError`.

## What is missing against cheerio

- **Every change to the document:** setting with `attr`, `text`, `html`, `val` or `data`; `append`,
  `remove`, `addClass`, `wrap` and the rest; `$('<p>')`.
- **Methods:** `addBack`, `nextUntil`, `prevUntil`, `prop`, `css`, `serialize`, `serializeArray`,
  `extract`, and plugins (`$.fn`).
- **Selectors:** `:even`, `:odd`, `:gt`, `:lt`, `:header`, `:input`, `:checked`, `:selected`,
  `:disabled`, `:enabled`, `[name!=value]`, pseudo-elements and namespace prefixes. `:first`,
  `:last` and `:eq` cannot go inside `:not()` or `:has()`, or be followed by `+` or `~`.
- **Loading:** `fromURL`, streams, XML mode, the htmlparser2 option, source positions, and domutils
  functions on nodes.

Where an answer differs from cheerio's:

- `$('span:has(.a b)')` needs `.a` inside the span, as in a browser. cheerio lets it be the span.
- `find()` does not look inside a `<template>` under the element it starts from; `$()` does.
- `html()` escapes `<` and `>` in attribute values, as the current standard says.
- `attr()` with no name returns a copy.

## Stay with cheerio when

you change documents, need XML, or use plugins or selectors from the list above.

## Stay with htmlparser2 when

you stream input too large to hold in memory, parse XML or feeds, visit every node of every page in
Bun, or want the input read as written rather than as a browser would repair it.

## Selectors from strangers are not safe

Do not run a selector that a user typed. Matching cost grows with the selector's length times the
size of the page, and `:has` and `:contains` can cost the square of the page. Selectors over 4,096
characters are refused. Selectors you wrote yourself are fine to run on pages from strangers, apart
from `:contains` and `:has()` with two or more parts on very large or deeply nested ones.

## Errors and memory

Bad HTML is repaired, never refused. If the parser itself fails, you get a `ParserError` and the
next call works. A document is freed by the garbage collector. WebAssembly memory does not shrink,
so after a very large page the parser replaces its instance on a later `load`.

## Browsers, bundlers and edge runtimes

Use `fibrin/web` and call `init` once:

```js
import { init, load } from 'fibrin/web';
await init();
```

- **Vite** (dev and build) needs nothing extra.
- **esbuild** does not copy the `.wasm` file. Ask it to, and pass the URL:

  ```js
  import { init, load } from 'fibrin/web';
  import wasm from 'fibrin/parser.wasm'; // esbuild --loader:.wasm=file
  await init(new URL(wasm, import.meta.url));
  ```

- **Bundling for Node:** leave fibrin external (esbuild `--packages=external`). Inlined, it looks for
  `parser.wasm` next to your bundle.
- **Cloudflare Workers:** hand `init` the module, and call `load` inside a request handler.

  ```js
  import { init, load } from 'fibrin/web';
  import wasm from 'fibrin/parser.wasm';
  await init(wasm);
  ```

  Tried in local `workerd` only, which does not enforce Workers' memory and CPU limits.

A page with a Content Security Policy needs `'wasm-unsafe-eval'` in `script-src`.

## Supported

| | tested with |
|---|---|
| Node | 20.19 and 20.20, 22.12 and 22.24, 24.24, 26.15 |
| Bun | 1.5.0 |
| Systems | macOS arm64; Linux arm64 and x86-64 (glibc), arm64 (Alpine) |
| Browsers | Chrome 159 |
| Edge | local `workerd` 1.20261217 |

Not tested: Windows, Intel Macs, Firefox, Safari, Deno with this version, webpack and Rollup on its
own.

## Building it

`npm run build` needs Blood 0.0.23, a clang with the `wasm32` target (Apple's has none) and
`wasm-ld`. Installing needs none of them.
