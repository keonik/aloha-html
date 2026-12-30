# Popularity

Checked on 2026-12-27. The three registries count different periods and different things (a download
is not a user, and CI dominates all of them), so they are never put on one axis.

## npm: downloads, 2026-12-19 to 2026-12-25

`https://api.npmjs.org/downloads/point/2026-12-19:2026-12-25/<package>`

| package | downloads |
|---|--:|
| parse5 | 249,966,097 |
| jsdom | 164,922,325 |
| htmlparser2 | 136,388,252 |
| happy-dom | 41,822,280 |
| cheerio | 32,904,085 |
| node-html-parser | 14,824,937 |

parse5 and htmlparser2 are dependencies of other packages here (jsdom and cheerio), so the rows overlap.

## PyPI: downloads, the week before 2026-12-27

`https://pypistats.org/api/packages/<package>/recent` (a rolling window: it will read differently later)

| package | downloads |
|---|--:|
| lxml | 105,964,100 |
| beautifulsoup4 | 81,322,847 |
| selectolax | 1,502,423 |

## crates.io: downloads, last 90 days

`https://crates.io/api/v1/crates/<crate>`, `recent_downloads`

| crate | downloads |
|---|--:|
| html5ever | 87,739,946 |
| scraper | 14,015,552 |
| tl | 850,811 |

## GitHub stars, on the day

| repository | stars |
|---|--:|
| cheeriojs/cheerio | 30,570 |
| jhy/jsoup | 11,436 |
| ericchiang/pup | 8,423 (last push 2024-05-02) |
| mgdm/htmlq | 7,600 |
| lexbor/lexbor | 2,165 |
