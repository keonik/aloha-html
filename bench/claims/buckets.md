# Common Crawl results by page size

Sizes are of the UTF-8 copies, 1 KB = 1000 bytes. Source: `bench/claims/buckets.py` over the run's raw results.

## Parse throughput, MB/s

| page size | pages | fibrin | lexbor | html5ever | scraper | Fibrin / lexbor |
|---|--:|--:|--:|--:|--:|--:|
| 0 to 16 KB | 349 | 655 | 324 | 116 | 125 | 2.02x |
| 16 to 32 KB | 292 | 693 | 348 | 114 | 124 | 1.99x |
| 32 to 64 KB | 640 | 900 | 442 | 139 | 150 | 2.04x |
| 64 to 128 KB | 942 | 1,107 | 539 | 163 | 176 | 2.05x |
| 128 to 256 KB | 911 | 1,339 | 631 | 188 | 203 | 2.12x |
| 256 to 512 KB | 516 | 1,572 | 528 | 188 | 227 | 2.98x |
| 512 to 1024 KB | 269 | 1,967 | 838 | 246 | 265 | 2.35x |
| 1024 KB and up | 81 | 2,693 | 1,118 | 322 | 337 | 2.41x |
| all | 4,000 | 1,548 | 654 | 205 | 227 | 2.36x |

## Peak RSS of a whole process, median MiB

| page size | pages | fibrin | lexbor | html5ever | scraper | lexbor / Fibrin | pages Fibrin is under lexbor |
|---|--:|--:|--:|--:|--:|--:|--:|
| 0 to 16 KB | 349 | 2.25 | 2.36 | 2.59 | 2.58 | 1.05x | 100% |
| 16 to 32 KB | 292 | 2.36 | 2.58 | 2.88 | 2.88 | 1.09x | 100% |
| 32 to 64 KB | 640 | 2.45 | 2.73 | 3.06 | 3.05 | 1.11x | 100% |
| 64 to 128 KB | 942 | 2.58 | 3.00 | 3.33 | 3.30 | 1.16x | 100% |
| 128 to 256 KB | 911 | 2.78 | 3.42 | 3.73 | 3.67 | 1.23x | 100% |
| 256 to 512 KB | 516 | 3.17 | 4.16 | 4.41 | 4.31 | 1.31x | 100% |
| 512 to 1024 KB | 269 | 3.98 | 5.55 | 5.50 | 5.38 | 1.39x | 99% |
| 1024 KB and up | 81 | 5.55 | 8.02 | 7.45 | 7.45 | 1.45x | 99% |
| all | 4,000 | 2.61 | 3.08 | 3.41 | 3.36 | 1.18x | 100% |

## Process start to exit, median ms

| page size | pages | fibrin | lexbor | html5ever | scraper |
|---|--:|--:|--:|--:|--:|
| 0 to 16 KB | 349 | 1.81 | 1.44 | 1.66 | 1.57 |
| 16 to 32 KB | 292 | 1.84 | 1.49 | 1.80 | 1.75 |
| 32 to 64 KB | 640 | 1.87 | 1.54 | 1.95 | 1.88 |
| 64 to 128 KB | 942 | 1.92 | 1.62 | 2.18 | 2.08 |
| 128 to 256 KB | 911 | 1.98 | 1.77 | 2.52 | 2.42 |
| 256 to 512 KB | 516 | 2.09 | 1.97 | 3.16 | 3.03 |
| 512 to 1024 KB | 269 | 2.25 | 2.36 | 4.06 | 3.93 |
| 1024 KB and up | 81 | 2.51 | 2.87 | 5.35 | 5.32 |
| all | 4,000 | 1.93 | 1.68 | 2.23 | 2.15 |

