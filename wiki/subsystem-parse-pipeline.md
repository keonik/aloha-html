---
type: subsystem
summary: How decoder, tokenizer, tree builder, DOM and selectors share one arena, and the rules a change must keep.
status: active
date: 2026-12-27
---

# From bytes to matches

Everything here was read from the code on 2026-12-27 at `keonik/fibrin@801c613`, unless it says otherwise.

## The path

1. **Decode** (`input.blood`, `decode.blood`). Bytes become UTF-8 with LF line endings, appended to `Document.src`. "Zero-copy" starts after this step: the input is copied into `src`, and text then points into `src`.
2. **Tokenize** (`tokenizer.blood`). `tk_next` returns the kind of the next token and leaves its contents in the `Tokenizer`, to be used before the next call.
3. **Build** (`parser.blood`, `modes.blood`, `foreign.blood`, `tree.blood`). `tb_run` hands each token to `tb_process`, which picks foreign content or one function per insertion mode. A mode function returns `true` to have the token processed again.
4. **Finish** (`tb_end`). Applies attributes from repeated `<html>` and `<body>` tags, then fills `<selectedcontent>`. Until then the tree is incomplete.
5. **Select** (`selector.blood` compiles, `match.blood` runs). A compiled `Selector` belongs to no document. Each run builds a `Query` with that document's name ids and its caches.

The tokenizer and builder affect each other. The builder sets `tok.state` for raw text elements, and `allow_cdata` after the tokens it processes, so the tokenizer can't run ahead of the builder.

Added 2026-12-28, read at `keonik/fibrin@7a9898d`:

- **Decoders mirror the standard.** Each legacy decoder in `decode.blood` follows the WHATWG handler step by step, so check one against the other. `DecodeState.restored` is the standard's "restore": bytes to read again before the next input byte.
- **The tokenizer is not a per-byte state machine.** It scans each construct (text run, tag, comment, doctype) in one pass over the source buffer, which is why a construct cut off by the end of the input has to be rewound.
- **Four references skip the table search.** `common_ref` tests for `&amp;`, `&lt;`, `&gt;` and `&quot;` first, because nearly all references in real pages are one of them.
- **`<selectedcontent>` departs from browsers.** They mirror the chosen `<option>` as parsing goes. aloha-html does it in one pass at the end, and only when the document used the element.

## Rules to keep

**Strings.** A `Str` is a 32-bit offset and length. The top bit of the offset (`AUX`) picks the side buffer `st.aux`, which holds text that differs from the source, such as decoded character references and anything set through the API. Read one with `dm_str_view`, never by indexing `src`.

- Bytes already in `src` must not move or change. `src` only grows: `set_inner_html` appends its markup to it.
- By reading, not tested: a document whose decoded source passes 2 GiB would set the top bit by accident, and nothing checks for it. (Superseded 2026-12-28: since `9c44da8` parsing stops with an assertion. Edits that grow the side buffer afterwards are still not checked.)

**Node ids.** An id is an index into `Document.nodes`. Nothing removes from that array, so ids are never reused and a removed node stays readable. Id 0 means "no node", and slot 0 holds a dummy; the document is id 1. Bloodwork relies on this (`README.md`, "What comes next"), so reclaiming nodes would need another way to keep ids stable.

**Rewinding.** When input runs out inside a token, `tk_next` returns `.More`, goes back to the token's start and truncates `aux` and `attrs` to where they were. Tokenizer code that writes anywhere else must cope with running twice for one token. Interned names are the existing case: interning the same name again gives the same id.

**Attributes.** An element's attributes are a range in `st.attrs`. Clones made by formatting reconstruction and the adoption agency share the range and set `shared`. Call `dm_own_attrs` before changing one, as `set_attribute` does.

Added 2026-12-28, read at `keonik/fibrin@d4d2790`: `dm_own_attrs` also leaves the range at the end of `st.attrs`. `set_attribute` appends to it and `remove_attribute` truncates it, so both need it there.

**Bloom bits.** `Node.bloom` summarises tag, id and classes, and the matcher rejects a node on it without looking further. After changing an element's attributes, call `dm_refresh_bloom`, or selectors will miss it silently. In quirks mode ids and classes ignore case, so `prepare` leaves them out of the filter.

Added 2026-12-28, read at `keonik/fibrin@d4d2790`: matching runs right to left. Two filters reject most candidates before any walk. `Query.own` holds the bits an element itself must have. `Query.above` holds the bits its ancestors must have between them, and is compared with `chain` in `Selector.walk`, the bits of every ancestor of the element being visited. `Query.atoms` holds the document's id for each name in the selector, or 0 when the document never uses it, which can match nothing.

**The stack of open elements.** `open_p` counts the `<p>` elements on it so that a common check can skip the walk. Use `tb_push_open`, `tb_pop` and `tb_stack_remove`, which keep the count right. The adoption agency writes to the stack directly, but only for formatting elements, which are never `<p>`.

**Names.** Names in the standard have fixed ids from a generated perfect hash. Others are interned per document, in a SipHash table with a small cache in front (`26babc4`). A name id means nothing in another document.

Added 2026-12-28, read at `keonik/fibrin@7a9898d`:

- The tokenizer hashes a name while it scans it (`hash_step`, FNV-1a) and passes the hash on, so a lookup does not read the name a second time to hash it. `key` in `tools/gen.py` is the same function and builds the table of known names from it: change both or neither.
- The cache keeps the last id seen in each of 64 buckets, so a repeated `data-` name skips SipHash. A page's author can craft collisions there, but that only empties the cache: a miss falls through to the keyed table.
- 0 is never a name id. `tb_merge_attrs` relies on it: name 0 in `merged_names` marks an element whose own names are already in the set.

**Templates.** A `<template>`'s children hang from a separate fragment node, found through `template_contents`. Builder code that adds children goes through `tb_inside`. A search that starts outside the fragment does not enter it.

**Node fields.** Added 2026-12-28, read at `keonik/fibrin@d4d2790`. Three fields of `Node` depend on its kind; [issue 9](https://github.com/keonik/fibrin/issues/9) is about naming them.

| Kind | `a` | `b` | `extra` |
| --- | --- | --- | --- |
| Element | start of its range in `st.attrs` | number of attributes | a template's contents fragment, else 0 |
| Text, comment, processing instruction | text offset | text length | unused |
| Doctype | unused | unused | index into `doctypes` |
| Fragment | unused | unused | the template it belongs to |

**Linking.** Added 2026-12-28, read at `keonik/fibrin@d4d2790`. `dm_link` checks nothing: the child must already be detached, and `before` must be a child of `parent`, or 0 to append. `insert_before` is the checked way in.

**Memory.** Added 2026-12-28, read at `keonik/fibrin@d4d2790`. `tb_reserve` makes room up front so that nothing grows while parsing: on macOS, Blood 0.0.23 grows a block over 2 MiB by copying it, so both copies are resident at once. The densest page in the benchmark corpus has a node every 18 bytes, and one node is reserved for every 16. Reserving too much is cheap, because capacity that is never written costs address space only.

## Privacy

Blood 0.0.22 had package privacy only for free functions; methods and types were private per file (`README.md`, "Writing it in Blood"). So since `7313ecc` the internals are free functions with a prefix per area: `tk_` tokenizer, `tb_` tree builder, `dm_` DOM, `nm_` names, `dc_` decoder, `qy_` query, `sx_` selector syntax. Internal types are public with private fields. Making one of these functions `pub`, or turning it into a public method, adds it to the API.

## Options stop at the first parse

`set_inner_html` builds a new `Builder` with defaults. A document parsed with `scripting: true` or `max_formatting: 0` therefore gets the default for both when its content is replaced.

Superseded 2026-12-28: since `fe830a3` the document keeps the options it was parsed with, and `set_inner_html` uses them. Only the hash seed is not kept, because it has been used up by then.

See also [Lost inlining](problem-lost-inlining.md) and [Quadratic input](problem-quadratic-input.md).
