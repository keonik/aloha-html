# Driver protocol

`DRIVER [ENGINE] MODE ...`. A library that returns an error for a page prints `E INDEX reason` in place of its times. Input files are the UTF-8 copies of the corpus pages; scripting is off.

- `dump FILE`: the parsed tree in the html5lib tree-construction format (aloha-html, html5ever, parse5).
- `parse LIST WARM PASSES`: LIST names one page per line. All pages are read into memory first. Each
  pass goes over every page: decode where the library wants a string, parse, drop. One line per page
  and pass, `w|t INDEX NANOSECONDS` (`w` for the warm-up passes).
- `work LIST WARM PASSES`: the same passes; per page `w|t INDEX PARSE LINKS TABLES SELECT` in
  nanoseconds, then `LINKS LINKBYTES CELLS CELLBYTES HITS HITBYTES`, the check values (-1 where the
  library has no selector engine). Freeing the document is outside all four timers.
- `once FILE none|links|tables|select`: a new process, one parse and at most one workload, timed
  inside: `t 0 PARSE WORK`. The runner takes the process's life and peak RSS from outside.

## Workloads

- links: every `a[href]`, collected as a list of href strings.
- tables: every `table tr`, each row a list of the text of its `td` and `th` children.
- select: the five selectors below, and from each match the value a scraper would keep.

| selector | value kept |
|---|---|
| `title` | text |
| `meta[property^="og:"]` | `content` |
| `h1, h2, h3` | text |
| `img[src]` | `src` |
| `script[type="application/ld+json"]` | text |

html5ever and parse5 have no selector engine: links and tables are a hand-written tree walk, and they
are left out of `select`.

## Why these five

They are the usual jobs of a scraper: the page title, link-preview metadata (Open Graph), the heading
outline, images, and structured data (JSON-LD). Links and tables are workloads of their own. Between
them the five cover a type selector, a selector list, attribute presence, attribute equality and an
attribute prefix.

Rough support, from GitHub code search on 2026-12-27 (files matching both terms; the search ignores
punctuation, so these are term co-occurrences and not counts of exact selectors):

| selector terms | with `cheerio` | with `scraper::Selector` |
|---|--:|--:|
| `meta[property` | 22,912 | |
| `og:title` | 14,688 | 135 |
| `application/ld+json` | 11,501 | 123 |
| `$("title")` / `title` | 8,224 | 2,240 |
| `h1, h2, h3` | 7,904 | 116 |

## Notes on the drivers

- aloha-html is told the input is UTF-8: a `<meta charset>` left from the original bytes must not decode it
  again.
- `dump` in aloha-html's driver also takes a variant used only to explain mismatches: `nolimits`, `nopi`,
  `nolimits-nopi` or `raw:CHARSET`.
- scraper's `Html::parse_document` turns scripting on, so its tree is built through its sink instead.
- The dumps and walks are iterative, because nesting depth is the page's choice. Template contents are
  not part of the walked tree.
- x/net/html returns an error for a page nested past its limit of 512 open elements.
- `prep` (in the Rust driver: `prep MANIFEST RAW_DIR OUT_DIR ENCODINGS_OUT`) writes the UTF-8 copies.
  It chooses the encoding as a browser does, using none of the parsers under test: byte order mark,
  HTTP charset, `<meta>` prescan of the first 1024 bytes, then UTF-8 if valid, else `chardetng`.
