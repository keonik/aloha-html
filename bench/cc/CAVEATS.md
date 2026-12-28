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

## Claims not to make from this

- "Fibrin parses the web correctly" or "99.8% correct": the rate is agreement with another parser.
- "Identical to html5ever and parse5": 7 and 27 pages differ.
- "Fibrin's queries are the fastest": on a parsed document scraper beats it at tables and selectors.
  Its lead in the workloads comes from parsing.
- "Fibrin starts fastest": a new process takes a median 1.93 ms from start to exit, lexbor 1.68 ms.
- "1.5 GB/s" as a property of the parser: it is this corpus on this machine. The 22-page run gave 777 MB/s.
- "Uses far less memory than the native parsers": medians are 2.6 MiB against 3.1 to 5.7, much of it
  the process itself. The large gap is against Node.
- "Faster on every page", "a random sample of the web" (it is of one crawl's captures), or anything
  about x86, Linux, scripting on, legacy-encoding decode speed, or multithreaded use.
