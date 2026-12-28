## In short

Fibrin 0.2.1 (`867ede7`), 4,000 random Common Crawl pages (782.3 MB). The tables below are the source.

- **Same tree:** as html5ever's on 3,993 pages (99.83%), as parse5's on 3,973 (99.33%). The two
  references agree with each other on 3,978.
- **Parse throughput:** 1,548 MB/s. Over the whole corpus that is 2.4x lexbor (654), 6.8x scraper (227),
  7.1x x/net/html (217), 7.6x html5ever with rcdom (205), 23x parse5 (68) and 31x cheerio (50). The
  geometric mean of the per-page ratios is lower: 2.1x, 6.4x, 6.5x, 6.8x, 19x and 23x.
- **Memory:** median peak RSS of a whole process 2.6 MiB, against 3.1 for lexbor.
- **Workloads:** with the parse included Fibrin is first in all three; lexbor, second, takes about 2.1x
  to 2.3x as long. On an already parsed document it is not first: scraper is quicker at tables and
  selectors, and scraper and the html5ever walk slightly quicker at links.
