# Intervals on the Common Crawl figures

## Same tree

| figure | pages | count | share | 95% interval |
|---|--:|--:|--:|---|
| Fibrin = html5ever | 4,000 | 3,993 | 99.83% | 99.64% to 99.92% |
| Fibrin = parse5 | 4,000 | 3,973 | 99.33% | 99.02% to 99.54% |

## Parse throughput, 4,000 pages

| figure | 95% interval | half width |
|---|---|--:|
| Fibrin parse MB/s | 1,502.70 to 1,595.14 | 3.0% |
| Fibrin / lexbor, throughput | 2.19 to 2.62 | 9.2% |
| Fibrin / scraper, throughput | 6.78 to 6.88 | 0.8% |

## By sample size

Half widths, scaled from the 4,000 pages as 1 over the square root of the count. The last column is the upper 95% bound on the share of pages with a fault when none is seen.

| pages | Fibrin parse MB/s | Fibrin / lexbor, throughput | Fibrin / scraper, throughput | zero faults seen |
|---|--:|--:|--:|--:|
| 500 | ±8.5% | ±25.9% | ±2.2% | 0.597% |
| 1,000 | ±6.0% | ±18.3% | ±1.5% | 0.299% |
| 2,000 | ±4.2% | ±12.9% | ±1.1% | 0.150% |
| 4,000 | ±3.0% | ±9.2% | ±0.8% | 0.075% |
| 8,000 | ±2.1% | ±6.5% | ±0.5% | 0.037% |
| 16,000 | ±1.5% | ±4.6% | ±0.4% | 0.019% |
