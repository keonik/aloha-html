# Timed results

Source: `bench/claims/timed_report.py`. Ranges are over 3 rounds of separate processes.

## Workloads on a parsed document, Common Crawl sample

Corpus ms: the sum over pages of each page's median.

| ms | fibrin-021 | fibrin-base | fibrin-new | lexbor | scraper |
|---|--:|--:|--:|--:|--:|
| parse | 469.6 (455.2 to 483.9) | 433.6 (410.3 to 463.7) | 423.0 (404.8 to 476.4) | 1154.7 (1101.1 to 1267.9) | 3288.5 (3091.4 to 3498.8) |
| links | 51.1 (49.8 to 53.0) | 53.3 (50.2 to 57.5) | 48.4 (46.3 to 56.1) | 65.6 (61.3 to 81.3) | 51.3 (48.4 to 55.4) |
| tables | 32.5 (31.8 to 33.7) | 33.7 (31.8 to 36.1) | 29.9 (28.7 to 33.3) | 45.9 (43.1 to 52.1) | 27.1 (25.7 to 28.9) |
| select | 145.4 (141.9 to 150.8) | 151.7 (143.2 to 162.3) | 128.0 (122.8 to 142.5) | 218.2 (205.9 to 245.0) | 135.2 (127.0 to 143.6) |

Pages where fibrin-new's results differ from fibrin-021's: 0.

Pages where fibrin-new's results differ from fibrin-base's: 0.

## Parse throughput on other pages, MB/s

| corpus | pages | MB | fibrin-new | lexbor | html5ever | scraper |
|---|--:|--:|--:|--:|--:|--:|
| cc-second | 1,000 | 179.2 | 1,872 (1,726 to 1,970) | 782 (763 to 804) | 229 (202 to 240) | 246 (233 to 256) |
| fetched-pages | 22 | 39.9 | 899 (869 to 940) | 327 (323 to 339) | 111 (110 to 116) | 124 (123 to 131) |
| whatwg-spec | 1 | 16.1 | 762 (713 to 783) | 315 (288 to 321) | 100 (90 to 103) | 116 (108 to 121) |

## Process start

One new process per page and program, 200 pages of the Common Crawl sample, 3 rounds. `bempty` is an empty Blood program, `cempty` an empty C program; neither reads the page.

| program | start to exit ms | first parse µs | peak RSS MiB |
|---|--:|--:|--:|
| fibrin-021 | 1.54 (1.35 to 1.74) | 130 | 2.62 |
| fibrin-new | 1.52 (1.33 to 1.74) | 119 | 2.61 |
| lexbor | 1.52 (1.35 to 1.71) | 266 | 3.08 |
| html5ever | 2.21 (1.97 to 2.45) | 647 | 3.44 |
| scraper | 2.17 (1.91 to 2.46) | 629 | 3.39 |
| bempty | 1.26 (1.11 to 1.46) |  | 1.56 |
| cempty | 1.05 (0.94 to 1.19) |  | 1.48 |

Units started 2026-12-28 08:11:06 to 2026-12-28 14:52:38; 1-minute load 4.3 to 7.8.
