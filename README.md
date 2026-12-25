# marrow

**HTML goes in, the good stuff comes out. A stupidly fast HTML parser. In Blood, obviously.**

A WHATWG HTML5 parser, arena DOM, CSS selector engine and serializer, written from scratch in
[Blood](https://github.com/anomalyco/blood). No dependencies beyond `std`, no C, and a 456 KiB CLI.

| on 39.9 MB of real pages | marrow | lexbor (C) | html5ever (Rust) | x/net/html (Go) | parse5 (Node) |
|---|--:|--:|--:|--:|--:|
| parse, MB/s | **713** | 311 | 103–114 | 106 | 46 |
| peak memory, 16 MB HTML spec | **67 MiB** | 226 MiB | 165–199 MiB | 144 MiB | 461 MiB |
| 16 selectors over every page | **113 ms** | 673 ms | 188 ms (scraper) | 718 ms (cascadia) | 1913 ms (cheerio) |

With PGO, 876 MB/s. Method, cold-start numbers and caveats: [bench/RESULTS.md](bench/RESULTS.md).

## API in one screen

```blood
let d = marrow.parse(bytes)                       // sniffs the encoding; never fails
let p = marrow.Parser.new()                       // or stream it
p.feed(chunk)
let d = p.finish()

let links = marrow.compile("ul.nav > li a[href]")?  // compile once, reuse
for a in links.select_all(d, d.root()) {
    let href = d.attribute(a, "href")             // Option<str>
    let label = d.text_content(a)
}
d.query_selector("ul")?                           // Option<u32>
d.query_selector_all("li:has(> a)")?              // Vec<u32>

// nodes are u32 ids; 0 means none
d.kind(n)  d.name(n)  d.data(n)  d.namespace_of(n)
d.parent(n)  d.first_child(n)  d.last_child(n)  d.next_sibling(n)  d.prev_sibling(n)
d.template_contents(n)  d.document_element()  d.quirks()

let li = d.create_element("li")                   // also create_text, create_comment
d.set_attribute(li, "class", "new")               // remove_attribute
d.set_text_content(li, "hi")
d.append_child(ul, li)                            // insert_before, remove
d.set_inner_html(li, "<b>bold</b>")
d.inner_html(n)  d.outer_html(n)  d.to_html()

marrow.parse_fragment("<td>cell", "tr")
marrow.parse_with(bytes, marrow.Options { scripting: true })
```

Use it as a workspace member (`Dep { name: "marrow" }`). It is not published anywhere.

## CLI

```sh
blood build bmarrow.main -o bmarrow

bmarrow select 'a[href]' page.html     # outerHTML of every match
bmarrow count 'img[alt]' page.html
curl -s https://example.com | bmarrow text
bmarrow pretty page.html
bmarrow html page.html                 # parse and serialize, as a browser would
```

Exit status: 0 found, 1 nothing matched, 2 you broke it. Set `NO_COLOR` to drain the red.

## Conformance

| suite | result |
|---|---|
| tree construction (WPT `html/syntax/parsing`, `078ddfb`) | **1967 / 1973**, same when fed one byte at a time |
| tokenizer (html5lib-tests, `c5495c5`) | **7042 / 7042**, 4 skipped |

The six tree failures all need a JavaScript engine to run a `<script>` that edits the document during
parsing: `scripted_adoption01` #1, `scripted_ark` #1, `scripted_foster01` #1 and #2,
`scripted_webkit01` #1 and #2. Every case that does not execute script passes. The 4 skipped
tokenizer cases contain lone surrogates, which UTF-8 input cannot hold; `xmlViolation.test` tests an
optional XML coercion that Marrow does not do.

```sh
blood run conform.main -- tree tests/tree-construction        # -c feeds 1-byte chunks
blood run conform.main -- tokenizer tests/tokenizer
blood run conform.main -- fuzz 100000                         # chunked against one-shot
```

## What it does not do

- **Encodings:** UTF-8, UTF-16 and windows-1252. Shift_JIS, GBK and the other legacy encodings are not
  decoded.
- **Selectors:** types, `*`, `#id`, `.class`, attributes (all operators, `i`/`s`), all four
  combinators, `:not :is :where :has :root :empty :scope`, and the child and of-type families. No
  form or interaction pseudo-classes (`:checked`, `:disabled`, `:hover`), no pseudo-elements, no
  namespace prefixes.
- **Memory:** removed nodes and replaced strings stay in the arena until the document is dropped.
- **Hostile input:** open elements are capped at 512 and the fuzzer finds no traps, but two things are
  not defended. 80,000 unclosed `<b id=N>` tags (950 KB) take 6.7 s (lexbor: 18.5 s), because the
  standard's formatting-element list is quadratic there. The name table's hash is unseeded, so crafted
  tag or attribute names could collide on purpose.

## Writing it in Blood

It went well. The first full test run passed 11 of 11, type checking and tests take seconds, SIMD
(`u8x16 == byte`) just works, and default release flags beat lexbor without tuning. The rough edges:

- **Method privacy is per file, free functions are per package.** A `priv struct`'s methods cannot be
  dot-called from another file, even `pub` ones. The tree builder spans several files, so its internal
  types and methods are `pub`. They show up in the API (`Tree`, `Tokenizer`, `Names`) and should not be
  used. This is the worst of them.
- **No borrowed `str` from validated bytes.** Text accessors return `[u8]` or an owned `str`.
- **`std.json.Value` cannot list an object's keys.** The test runner re-encodes and reads the string.
- **`??` binds looser than `==`**, so `env("X") ?? "" == ""` does not mean what it looks like.
- **`test` is a keyword**, so no field or parameter can have that name.
- **`std.bytes.find_byte3` was not inlined** and was 11% of a profile; `scan.blood` replaces it.
- **`t.step(t.b.mode, k)` is refused** as an aliased argument; copy the field into a local first.
- **`--lto thin` made this program slower**, by up to 19%. PGO made it about 20% faster.
- **`blood lint` reports library API** that only tests call as "built and never wired in". Those
  warnings are expected here.

On duplication: Blood's `pkg/html` covers escaping and entity decoding. An open draft,
[anomalyco/blood#1168](https://github.com/anomalyco/blood/pull/1168), adds a partial parser there
without foster parenting or the adoption agency; see also issue #524.

## Next: Bloodhound

**Step 2, a DevTools driver.** Node ids are stable and never reused, so they can serve as protocol
node ids, and tree walking, `outer_html` and selectors are there. Missing: mutation notifications
(`DOM.childNodeInserted` and friends), mapping a node back to its source position, and reporting parse
errors. Layout, and so box models and screenshots, is out of this package's scope.

**Step 3, QuickJS and DOM bindings.** In rough order of difficulty:

1. A parser that stops at `</script>`, lets script run, and accepts `document.write` text at that
   point. This also covers the six failing tests.
2. Mutation hooks, for `MutationObserver`, live `NodeList`/`HTMLCollection` and custom elements.
3. An id index for `getElementById`, and events (targets, capture and bubble).
4. The rest of the DOM surface: `cloneNode`, fragments, `createElementNS`, `classList`, errors that say
   why an insert was refused instead of returning `false`.
5. Reclaiming removed nodes and strings, which a long-running page needs.
6. A public API with the builder internals hidden (see the privacy rough edge).

## Licences

`tests/` holds other projects' test data under their licences (`tests/LICENSE.*`).
