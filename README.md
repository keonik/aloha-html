![fibrin: HTML goes in, the good stuff comes out](docs/fibrin.svg)

# fibrin

**HTML goes in, the good stuff comes out. A stupidly fast HTML parser. In Blood, obviously.**

A WHATWG HTML5 parser, arena DOM, CSS selector engine and serializer, written from scratch in
[Blood](https://github.com/anomalyco/blood). Nothing but `std`. No C. It reads the standard so you
don't have to, and recovers from your markup without comment.

**Fibrin was called Marrow until now.** To move: depend on `fibrin` instead of `marrow`, write
`fibrin.` where you wrote `marrow.`, and build the CLI as `fibrin` (was `bmarrow`). Details in the
[changelog](CHANGELOG.md). Fibrin is the protein that weaves threads into a mesh.

```sh
blood pkg add github:keonik/fibrin@v0.2.1
```

Built, tested and measured with Blood 0.0.23.

## Results

**Read this part first.** It is what stops the numbers being a lie.

- **Zero-copy.** Text and attribute values point into the decoded input, so a document keeps the
  whole source alive until it is dropped. Removed nodes and replaced strings stay in the arena too.
  Great for parse, query, drop. A long-lived document that is edited over and over only grows.
- **One machine.** Apple M4 Max, scanning 16 bytes at a time with SIMD. Other CPUs will differ. With
  Fibrin's own scanner swapped for a byte loop it parses at 654 MB/s instead of 777 (Blood 0.0.23).
- **Warm file cache.** "Cold" means a new process, not a cold disk.
- **Scripting is off** in every parser measured.
- **The corpus is 22 pages**, 39.9 MB, fetched on one day.
- **Fibrin here is v0.1.1 on Blood 0.0.23**, measured 26 December 2026, under the name Marrow.
- **PGO is its own row**, trained on 8 of those same pages. The headline does not use it.
- The machine was shared. Each page waited for a 5-minute load of 6 or less before starting.

| 22 real pages, 39.9 MB | parse MB/s | peak memory, 16 MB HTML spec | 16 selectors, every page |
|---|--:|--:|--:|
| **fibrin** (Blood 0.0.23) | **777** | **71 MiB** | **122 ms** |
| lexbor 3.0.0 (C) | 308 | 226 MiB | 686 ms |
| scraper 0.29.0 (Rust, on html5ever) | 115 | 165 MiB | 189 ms |
| x/net/html 0.65.0 (Go) | 110 | 144 MiB | 727 ms |
| html5ever 0.40.1 + rcdom (Rust) | 103 | 199 MiB | |
| parse5 8.1.1 (Node) | 47 | 458 MiB | |
| cheerio 1.2.0 (Node) | 37 | 723 MiB | 1986 ms |
| fibrin with PGO (Blood 0.0.23) | 926 | 71 MiB | 105 ms |
| fibrin, scalar scanner (Blood 0.0.23) | 654 | 71 MiB | 122 ms |

Other HTML parsers in Blood, and Parsec, are compared in
[bench/RESULTS.md](bench/RESULTS.md#against-the-other-new-parsers-blood-0023). Fibrin is not the only
one.

Cold start, spreads, per-page figures and settings: [bench/RESULTS.md](bench/RESULTS.md).

Reproduce the tables above in about an hour. It needs macOS with the Xcode command line tools, and
blood, cargo, go, node, npm, cmake and python3. Everything is built under `/tmp`. The comparison with
the other new parsers has [its own commands](bench/RESULTS.md#against-the-other-new-parsers-blood-0023).

```sh
bench/bench.sh
```

## API in one screen

```blood
let d = fibrin.parse(bytes)                       // sniffs the encoding; never fails
let d = fibrin.parse_with(bytes, fibrin.Options { encoding: fibrin.encoding_for_label("sjis") })
let p = fibrin.Parser.new()                       // or stream it
p.feed(chunk)
let d = p.finish()

let links = fibrin.compile("ul.nav > li a[href]")?  // compile once, reuse
for a in links.select_all(d, d.root()) {
    let href = d.attribute(a, "href")             // Option<str>
    let label = d.text_content(a)
}
d.query_selector("ul")?                           // Option<u32>
d.query_selector_all("li:has(> a)")?              // Vec<u32>

// nodes are u32 ids; 0 means none
d.kind(n)  d.name(n)  d.data(n)  d.namespace_of(n)
d.parent(n)  d.first_child(n)  d.last_child(n)  d.next_sibling(n)  d.prev_sibling(n)
d.template_contents(n)  d.document_element()  d.quirks()  d.encoding()

let li = d.create_element("li")                   // also create_text, create_comment
d.set_attribute(li, "class", "new")               // remove_attribute
d.set_text_content(li, "hi")
d.append_child(ul, li)                            // insert_before, remove
d.set_inner_html(li, "<b>bold</b>")
d.inner_html(n)  d.outer_html(n)  d.to_html()

fibrin.parse_fragment("<td>cell", "tr")
fibrin.decode(bytes, .EucKr)                      // just the decoder
```

`Options`: `encoding` (from your HTTP header), `scripting`, `processing_instructions`, `max_depth`
(512), `max_formatting` (32), `hash_seed`.

A few other type names are visible (`Tree`, `Tokenizer` and friends). Blood has no package-private
types. They have no public fields or functions; ignore them.

## The CLI

```sh
git clone https://github.com/keonik/fibrin && cd fibrin
blood build fibrin.cli.main -o fibrin

./fibrin select 'a[href]' page.html      # outerHTML of every match
./fibrin count 'img[alt]' page.html
curl -s https://example.com | ./fibrin text
./fibrin pretty page.html
./fibrin html page.html                  # parse and serialize, as a browser would
./fibrin text 'p' page.html              # text of every match; from stdin, `text 'p' -`
```

Exit status: 0 found, 1 nothing matched, 2 you broke it. Set `NO_COLOR` to drain the red. The binary
is 877 KiB (Blood 0.0.23), a good part of it Chinese, Japanese and Korean lookup tables.

## Conformance

Run on Blood 0.0.23.

| suite | result |
|---|---|
| tree construction (web-platform-tests, `078ddfb`) | **1967 / 1973**, same when fed one byte at a time |
| tokenizer (html5lib-tests, `c5495c5`) | **7042 / 7042**, 4 skipped |
| encoding sniffing (html5lib-tests, same commit) | **82 / 82** |
| decoders against `encoding_rs` 0.8.44 | 23590 cases, **0 differences** |

- The six tree failures all need a JavaScript engine to run a `<script>` that edits the document
  during parsing: `scripted_adoption01` #1, `scripted_ark` #1, `scripted_foster01` #1 and #2,
  `scripted_webkit01` #1 and #2.
- The 4 skipped tokenizer cases contain lone surrogates, which UTF-8 input cannot hold.
  `xmlViolation.test` tests an optional XML coercion Fibrin does not do.
- Where a sniffing test expects the windows-1252 default for a pure ASCII file, Fibrin's UTF-8 counts
  as a pass: the text is identical.

```sh
blood run conform.main -- tree tests/tree-construction        # -c feeds 1-byte chunks; exits 1 for the six
blood run conform.main -- tokenizer tests/tokenizer
blood run conform.main -- encoding tests/encoding
blood run conform.main -- fuzz 100000                         # chunked against one-shot
cargo run --release --manifest-path tools/encdiff/Cargo.toml > /tmp/cases.bin
blood run conform.main -- decoders /tmp/cases.bin
```

## Encodings

Every encoding in the WHATWG Encoding Standard, decode only: UTF-8, UTF-16, the single-byte family,
GBK, gb18030, Big5, EUC-JP, ISO-2022-JP, Shift_JIS, EUC-KR. A byte order mark wins, then
`Options.encoding`, then `<meta>` or `<?xml`, then UTF-8 if the bytes are valid UTF-8, else
windows-1252. A `<meta charset>` found late restarts `parse`; a streaming `Parser` cannot restart and
keeps its first guess.

## Hostile input

Somebody will send you 80,000 unclosed `<b>` tags. Fibrin parses them and moves on.

- Open elements are capped at 512, as in browsers.
- **A deliberate departure from the standard:** at most 32 formatting elements stay open since the
  last cell or similar boundary, and rebuilding them has a budget set by the input size. Without
  this, some markup costs quadratic time and memory. None of the conformance cases or corpus pages
  parses differently. `max_formatting: 0` turns both limits off.
- Names the standard does not know are hashed with SipHash. The key comes from the nanosecond clock
  unless you pass `hash_seed`; pass bytes from your operating system if an attacker can time you.
- The tests in `bounds_tests.blood` hold pathological inputs to a time limit.

This is not a security audit. Blood is pre-alpha and so is this.

## What it does not do

- **Selectors:** types, `*`, `#id`, `.class`, attributes (all operators, `i`/`s`), all four
  combinators, `:not :is :where :has :root :empty :scope`, and the child and of-type families. No
  form or interaction pseudo-classes (`:checked`, `:disabled`, `:hover`), no pseudo-elements, no
  namespace prefixes.
- **No encoders**, so no form submission or URL query encoding.
- **No scripting, layout or networking.** It is a parser.

## Writing it in Blood

Noted on Blood 0.0.22, where it was written, except where it says otherwise. It went well. The first full test run passed, type checking takes seconds, SIMD (`u8x16 == byte`)
just works, and default release flags beat lexbor without tuning. The rough edges:

- **The inliner is touchy.** Adding the legacy decoders, which UTF-8 never runs, cost 12% of parse
  speed, because the hot loop stopped being inlined. `@inline(always)` on the hot functions bought it
  back.
- **Privacy is per file for methods and types, per package only for free functions.** So the internals
  are free functions, and their types are public but hollow.
- **A dependency may only declare its own namespace**, so the CLI and test tools are separate
  workspace members.
- **No borrowed `str` from validated bytes.** Text accessors return `[u8]` or an owned `str`.
- **`std.json.Value` cannot list an object's keys.** The test runner re-encodes and reads the string.
- **On 0.0.23, growing a block over 2 MiB on macOS copies it**, so both copies are resident. Fibrin
  now reserves enough not to grow.
- **`??` binds looser than `==`**, so `env("X") ?? "" == ""` does not mean what it looks like.
- **`test` is a keyword**, so no field or parameter can have that name.
- **`std.bytes.find_byte3` was not inlined** and showed up at 11% of a profile; `scan.blood` replaces it.
- **`--lto thin` made an early version slower**, by up to 19%. PGO makes this one about 20% faster (measured on 0.0.23).

On duplication: Blood's `pkg/html` covers escaping and entity decoding. A draft,
[anomalyco/blood#1168](https://github.com/anomalyco/blood/pull/1168), proposes a partial parser there.

## What comes next

Fibrin is the parsing layer for Bloodwork, a headless browser driver being written in Blood. Things it
still needs from here:

- **To answer a DevTools-style protocol:** change notifications, the source position of a node, and
  parse errors. Node ids are already stable and never reused.
- **To run scripts:** a parser that pauses at `</script>` and accepts `document.write` (which also
  covers the six failing tests), mutation hooks, events, an id index, more of the DOM, and reclaiming
  removed nodes.

## Licence

MIT: see [LICENSE](LICENSE). The data taken from the WHATWG standards and the test suites keep their
own terms: see [NOTICE](NOTICE).
