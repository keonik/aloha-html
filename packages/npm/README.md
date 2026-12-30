# aloha-html

**Read the links and text out of many or large HTML pages, in Node or Bun.** That is the job aloha-html
suits: a crawler, a link checker or a text extractor that loads a page, picks things out of it and
throws it away. It has a cheerio-style API, parses HTML by the WHATWG standard, runs as one
WebAssembly file, and has no dependencies, no install script and nothing to compile. The npm package is `aloha-html`.

**It is read-only.** It cannot change a document.

```sh
npm install aloha-html
```

Save this as `links.mjs` and run `node links.mjs` or `bun links.mjs`:

```js
import { load } from 'aloha-html';

// Your pages: from fetch(), readFileSync() or a crawl.
const pages = [
  '<title>Docs</title><ul><li><a href="/a">First</a><li><a href="/b">Second</a></ul>',
  '<title>Blog</title><p>Read <a href="/post">the post</a>.</p>',
];

for (const html of pages) {
  const $ = load(html);
  console.log($('title').text());
  $('a[href]').each((_, a) => console.log(`  ${$(a).attr('href')}  ${$(a).text()}`));
}
```

It prints:

```
Docs
  /a  First
  /b  Second
Blog
  /post  the post
```

`load` takes a string, or a `Buffer`, `Uint8Array` or `ArrayBuffer`, whose encoding is then worked
out as a browser would (byte order mark, `<meta charset>`, and so on). Nothing needs freeing.
TypeScript types are included. It is ESM; on the Node versions supported, `require('aloha-html')` works
too.

## Stay with cheerio when

you change documents or build HTML, need XML, or use plugins or
[selectors it does not have](#what-is-missing-against-cheerio).

## Speed

On 22 real web pages (39.9 MB), parsing each page and reading the text and href of every link took
aloha-html 183 ms in Node 26.15.1 and 178 ms in Bun 1.5.0. cheerio 1.2.0 took 1,148 ms and 689 ms, and
htmlparser2 12.0.0 (with css-select) 524 ms and 269 ms. In Bun, grovedom 0.1.4 matched aloha-html at
178 ms. Medians of warm runs on a shared Apple M4 Max, 28 December 2026, package 0.1.0, pages passed as strings,
parsed with scripting off.

On that job, that is 6.3x faster than cheerio and 2.9x faster than htmlparser2 in Node, and 3.9x
and 1.5x in Bun.

aloha-html is not the best at everything. In these tests it used more memory than htmlparser2 on the
largest page (16 MB), visiting every node as an object was slower than htmlparser2 in Bun and used
about twice the memory, and a short-lived Node process could take about twice as long as with
htmlparser2, start to exit.

For a full tree walk, read the flat table from `$.table()`, which makes no object per node.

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

- `$('span:has(.a b)')` needs `.a` inside the span, as CSS says. cheerio lets it be the span.
- `find()` does not look inside a `<template>` under the element it starts from; `$()` does.
- `html()` escapes `<` and `>` in attribute values, as the current standard says.
- `attr()` with no name returns a copy.

## Stay with htmlparser2 when

you stream input too large to hold in memory, parse XML or feeds, visit every node of every page in
Bun, or want the input read as written rather than as a browser would repair it.

## Selectors from strangers are not safe

Do not run a selector that a user typed. Matching cost grows with the selector's length times the
size of the page, and `:has` and `:contains` can cost the square of the page. Selectors over 4,096
characters, or with more than 256 compounds in one chain, are refused. Selectors you wrote yourself are fine to run on pages from strangers, apart
from `:contains` and `:has()` with two or more parts on very large or deeply nested ones.

## Errors and memory

Bad HTML is repaired, never refused. If the parser itself fails, you get a `ParserError` and the
next call works. A document is freed by the garbage collector. WebAssembly memory does not shrink,
so after a very large page the parser replaces its instance on a later `load`.

## Browsers, bundlers and edge runtimes

Use `aloha-html/web` and call `init` once:

```js
import { init, load } from 'aloha-html/web';
await init();
```

- **Vite** (dev and build) needs nothing extra.
- **esbuild** does not copy the `.wasm` file. Ask it to, and pass the URL:

  ```js
  import { init, load } from 'aloha-html/web';
  import wasm from 'aloha-html/parser.wasm'; // esbuild --loader:.wasm=file
  await init(new URL(wasm, import.meta.url));
  ```

- **Bundling for Node:** leave `aloha-html` external (esbuild `--packages=external`). Inlined, it looks for
  `parser.wasm` next to your bundle.
- **Cloudflare Workers:** hand `init` the module, and call `load` inside a request handler.

  ```js
  import { init, load } from 'aloha-html/web';
  import wasm from 'aloha-html/parser.wasm';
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

`npm run build` needs Blood 0.0.27, a clang with the `wasm32` target (Apple's has none) and
`wasm-ld`. Installing needs none of them.
