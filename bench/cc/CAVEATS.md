## What these numbers do not show

- **Fibrin is zero-copy.** The document keeps the whole decoded input alive, and removed nodes and
  replaced strings are not reclaimed until it is dropped. That is part of its speed and memory figures.
- **One machine** (Apple Silicon, 16-byte SIMD). No x86 or Linux figures.
- **The web as Common Crawl saw it**: a sample of that crawl's captures, not weighted by traffic, with no
  JavaScript run. Pages a browser would build with script are their initial HTML here.
- **Scripting off** in every parser; a browser running scripts reads `<noscript>` differently.
- **The same tree as html5ever and parse5 is not correctness.** Both lag the standard in places, and a
  bug all three share does not show.
- Parse inputs are UTF-8 copies, so encoding detection and legacy decoding are not timed.
- No build used profile-guided optimisation, and none was tuned for this CPU beyond its defaults.
