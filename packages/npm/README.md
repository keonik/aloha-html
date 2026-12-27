# fibrin

A WHATWG HTML5 parser with CSS selectors and a cheerio-style API. One WebAssembly file: no
dependencies, no install script, nothing to compile.

**Prototype. Not published.**

```js
import { load } from 'fibrin';

const $ = load(html); // a string, Buffer, Uint8Array or ArrayBuffer
for (const a of $('ul.nav > li a[href]')) {
  console.log($(a).text(), $(a).attr('href'));
}
$('article').first().html(); // inner HTML
$.html('article'); // outer HTML
```

Node 20.19 or later, or Bun. In a browser or an edge runtime:

```js
import { init, load } from 'fibrin/web';
await init(); // or init(module), where the platform hands you a WebAssembly.Module
```

Nothing needs freeing. A document is ordinary JavaScript memory plus its source; the parser keeps
at most two parsed trees and parses again when an older document is queried.

## What cheerio has and this does not

- **Changing the document.** No `attr(name, value)`, `text(value)`, `append`, `remove`,
  `addClass`, `wrap`, or `$('<p>')`. It is read-only.
- **jQuery selector extensions:** `:contains`, `:eq`, `:first`, `:last`, `:even`, `:odd`,
  `:header`, `:input`, `:selected`, `[name!=value]`. Also no `:checked`, `:disabled`, `:enabled`,
  pseudo-elements or namespace prefixes. These throw `SelectorError`.
- **Methods:** `add`, `addBack`, `contents`, `end`, `has`, `index`, `not`, `slice`, `siblings`,
  `parents`, `parentsUntil`, `nextAll`, `nextUntil`, `prevAll`, `prevUntil`, `data`, `val`, `prop`,
  `css`, `serialize`, `serializeArray`, `extract`.
- **Elsewhere:** `fromURL`, `stringStream`, `decodeStream`, XML mode, the htmlparser2 option, plugins
  (`$.fn`), source positions, and domutils functions on its nodes.

Three answers differ on purpose or by accident:

- `$('span:has(.a b)')` needs `.a` inside the span, as in a browser. cheerio lets it be the span.
- `find()` does not look inside a `<template>` under the element it starts from; `$()` does.
- Attribute values are serialized with `<` and `>` escaped, as the current standard says.

## Build

`npm run build` needs Blood 0.0.23, a clang with the `wasm32` target (Apple's has none) and
`wasm-ld`. People installing the package need none of them.
