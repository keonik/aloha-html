# aloha-html on a random Common Crawl sample

## 29 December 2026: aloha-html 0.3.0, parse speed

4,000 random Common Crawl pages (782.3 MB as UTF-8), aloha-html 0.3.0 (`37440517`) on Blood 0.0.23,
one Apple M4 Max, macOS 27.3.1. Every parser is told the input is UTF-8. Parse and free; no parser
failed a page. 3 process rounds of 250-page shards, 1 warm-up and 3 timed passes; a page's time is the
median of its 9 samples, and MB/s is the corpus over the sum.

These figures are of 0.3.0. 0.3.1 parses at the same speed within noise: 446.8 ms before its change and 444.2 ms after, with no
encoding given, over 3,999 pages, median of 10 rounds ([#22](https://github.com/keonik/aloha-html/pull/22)).

| parser | total ms | MB/s | aloha-html's ratio | aloha-html takes less time by |
|---|--:|--:|--:|--:|
| **aloha-html 0.3.0** | **414.5** | **1,887** | | |
| lexbor 3.0.1 (C), LTO, one document reused | 995.9 | 786 | **2.4x** | 58% |
| lexbor 3.0.1 (C), LTO, new document per page | 1,023.0 | 765 | 2.5x | 59% |
| lexbor 3.0.1 (C), standard build: library without LTO, new document per page | 1,092.8 | 716 | 2.6x | 62% |
| scraper 0.29.0 (Rust, on html5ever) | 3,178.5 | 246 | 7.7x | 87% |
| html5ever 0.40.1 + rcdom (Rust) | 3,494.7 | 224 | 8.4x | 88% |
| parse5 8.1.1 (Node) | 10,806.9 | 72 | 26x | 96% |
| cheerio 1.2.0 (Node), measured 30 Dec | 15,055.4 | 52 | 36x | 97% |

- **The headline is against lexbor's fastest build here**, LTO with one reused document.
- **A total, not every page.** Against the LTO build with a new document per page, the geometric mean
  of the per-page ratios is 2.2x and 1,157 pages are under 2x. Per-page times with a reused document are
  not usable, because cleaning it is charged to the next page.
- **Encoding.** Letting aloha-html detect the encoding itself (`aloha.parse`) costs about 2%.
- **cheerio was timed a day later,** on 30 December 2026, with controls within 2% of 29 December
  ([how it was run](../claims/race-030/README.md), [raw samples](../claims/race-030/cheerio.json.gz)).
  aloha-html takes 97% less time than cheerio (414.5 ms against 15,055.4 ms).
- **Threads.** Every parse runs on one thread, but Node (parse5 and cheerio) runs V8 helper threads on
  other cores during timing, using 4% to 30% extra CPU for parse5 and about 79% for cheerio.
- Only parsing was run. x/net/html, memory and the query workloads were not.

### Trees at 0.3.0

The same tree as html5ever's on 3,993 of 4,000 pages (99.83%), and as parse5's on 3,973 (99.33%).

### Raw data and rerunning

Raw samples with versions, binary hashes and load: [`race.json.gz`](../claims/race-030/race.json.gz).
Per-page tree comparison: [`trees.json.gz`](../claims/race-030/trees.json.gz). Printed totals:
[`analysis.txt`](../claims/race-030/analysis.txt).

```sh
gunzip -k bench/claims/race-030/race.json.gz          # optional: read the samples
python3 -I bench/claims/race-030/analyze.py bench/claims/race-030/race.json.gz
```

That recomputes the tables from the raw data. To time it again, rebuild the pages as
[`bench/cc/README.md`](README.md) says, then use
[`run_race.py`](../claims/race-030/run_race.py) and [`trees.py`](../claims/race-030/trees.py). Their
paths are those of the machine's cache and need adjusting: `bench/cc` of v0.3.0 in `h/` beside the
script, and the drivers in `../bin`. The three lexbor drivers are the one `bench/cc/build.sh` makes;
library and driver both built `-O3 -flto=full`; and
[`lexbor_reuse.c`](../claims/pr11-check/lexbor_reuse.c) built the same way.

## 27 December 2026: aloha-html 0.2.1, lexbor 3.0.1 without LTO

<a name="fibrin-on-a-random-common-crawl-sample"></a>

lexbor here is its standard build: the library is a CMake Release without link-time optimisation, and
each page gets a new document.

The project is now called aloha-html. These were measured when it was called Fibrin.

Fibrin 0.2.1 (`867ede7`), harness `124e94c`. Raw results: `bench/cc/results/2026-12-27.json.gz`.

### In short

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

### Corpus

4,000 pages, seed 20261227, from CC-MAIN-2026-51: 4,912 draws over 958,928 index blocks. 782.3 MB as UTF-8; median page 109.2 KB, p90 458.0 KB. 5 were cut short by Common Crawl; all are kept. 90 were not UTF-8. Encoding came from: http 3672, meta 270, bom 38, valid-utf8 18, detected 2.

Machine: Apple M4 Max, 16 cores, 128 GiB, macOS 27.3.1 (26C91). Versions: blood 0.0.23 (#d1b78d0b, store vintage #ce5d0f30); lexbor 3.0.1; rustc 1.100.1 (20ddd0171 2026-11-25); html5ever 0.40.1; markup5ever_rcdom 0.40.1; scraper 0.29.0; go 1.27.5; golang.org/x/net 0.65.0; cascadia 1.3.5; node v26.15.1; parse5 8.1.1; cheerio 1.2.0; clang Apple clang version 21.0.0 (clang-2100.3.34.2).

### Same tree

Fibrin 0.2.1 (`867ede7`), harness `124e94c`. 4,000 of 4,000 pages compared; scripting off.

| comparison | same | different | match rate |
|---|--:|--:|--:|
| Fibrin = html5ever 0.40.1 | 3,993 | 7 | 99.83% |
| Fibrin = parse5 8.1.1 | 3,973 | 27 | 99.33% |
| html5ever = parse5 | 3,978 | 22 | 99.45% |

Fibrin differs from both references on 6 pages. Given the original bytes and the HTTP charset instead of the UTF-8 copy, Fibrin builds the same tree on 3,997 of 4,000.

#### Mismatches against html5ever

| kind | pages | other reference matches Fibrin |
|---|--:|--:|
| processing instructions (current standard) | 6 | 0 |
| text differs | 1 | 1 |

**processing instructions (current standard)**, examples:

- page 0265, <https://desguacesgomezalen.com/piezas-vehiculos/505-motor_elevalunas_delantero_derecho_8e1959802b_105841103_audi_a4_berlina_8e_04_2003_1_9_tdi_96kw_19_ltr_96_kw_tdi.html>
- page 1510, <https://egeteknik.dk/author/admin/>
- page 1523, <https://www.xnuisible.com/secteur/sainte-consorce/>

**text differs**, examples:

- page 3186, <https://wykop.pl/logowanie?redirect=%2Fdodaj-link%3Furl%3Dhttps%253A%252F%252Fwww.polskieradio.pl%252F398%252F7856%252FArtykul%252F2372470%252C%25D0%25A3%25D0%25BA%25D1%2580%25D0%25B0%25D1%2597%25D0%25BD%25D0%25B5%25D1%2586%25D1%258C-%25D0%25B2%25D1%2596%25D0%25B7-%25D1%2587%25D0%25B5%25D1%2580%25D0%25B5%25D0%25B7-%25D0%25BF%25D0%25BE%25D0%25BB%25D1%258C%25D1%2581%25D1%258C%25D0%25BA%25D0%25BE%25D1%2583%25D0%25BA%25D1%2580%25D0%25B0%25D1%2597%25D0%25BD%25D1%2581%25D1%258C%25D0%25BA%25D0%25B8%25D0%25B9-%25D0%25BA%25D0%25BE%25D1%2580%25D0%25B4%25D0%25BE%25D0%25BD-%25D0%25BA%25D0%25BE%25D0%25BD%25D1%2582%25D1%2580%25D0%25B0%25D0%25B1%25D0%25B0%25D0%25BD%25D0%25B4%25D1%2583-%25D0%25B5%25D0%25BA%25D0%25B7%25D0%25BE%25D1%2582%25D0%25B8%25D1%2587%25D0%25BD%25D0%25B8%25D1%2585-%25D1%2582%25D0%25B2%25D0%25B0%25D1%2580%25D0%25B8%25D0%25BD> line 70, inside `html > head > script`

  ````
  Fibrin:
  |       content="app.55d23107d6e87bdd2792"
  |       name="build.app"
  |     <script>
  |       "Function("ﾠ","ﾠ('‌‍‍‌‌‍‌‍​‍‍​​‍​‌‌‌‍﻿​‍‌﻿‌‍​‍‌‍﻿﻿‌﻿‌​​‍‌﻿​‍﻿​​‍​​​‍‌﻿‌﻿​﻿‌﻿​​‌‍‍‌‌‍‌​‌‍‌‌‌﻿
  |     <script>
  |       async=""
  html5ever:
  |       content="app.55d23107d6e87bdd2792"
  |       name="build.app"
  |     <script>
  |       "Function("ﾠ","ﾠ('‌‍‍‌‌‍‌‍​‍‍​​‍​‌‌‌‍﻿​‍‌﻿‌‍​‍‌‍﻿﻿‌﻿‌​​‍‌﻿​‍﻿​​‍​​​‍‌﻿‌﻿​﻿‌﻿​​‌‍‍‌‌‍‌​‌‍‌‌‌﻿
  |     <script>
  |       async=""
  ````


#### Mismatches against parse5

| kind | pages | other reference matches Fibrin |
|---|--:|--:|
| inside <select> | 18 | 18 |
| processing instructions (current standard) | 6 | 0 |
| element name or position | 1 | 1 |
| text differs | 1 | 1 |
| tree structure (doctype / element) | 1 | 1 |

**inside <select>**, examples:

- page 0223, <https://www.abc15.com/news/national/coronavirus/trump-fires-inspector-general-who-had-been-tasked-with-overseeing-implementation-of-stimulus-package> line 3232, inside `div > div > div > div > select > option`

  ````
  Fibrin:
  |                     class=""
  |                     value=""
  |                     "Quick Links + "
  |                     <i>
  |                       class="fa-solid fa-ellipsis-vertical"
  |                   "
  parse5:
  |                     class=""
  |                     value=""
  |                     "Quick Links + "
  |                   "
      
          "
  ````

- page 0529, <https://www.daltinaiportal.com/index.php?page1=649&action=college_profile_news&title=Courses&mode=program&min_qal=394&pagep1=pagep1&submit2=Search> line 6054, inside `div > div > div > div > form > select`

  ````
  Fibrin:
  
   
  
     "
  |                               <center>
  |                                 "    "
  parse5:
  
   
  
         "
  |                               <option>
  |                                 value="index.php?action=college_profile_news&country_id=&l_id=&cit
  ````

- page 0734, <https://shroomsnearme.net/product/majestic-lover/> line 559, inside `div > div > div > form > select > option`

  ````
  Fibrin:
  								"
  |                       <option>
  |                         value="alice-mushrooms"
  |                         "ALICE MUSHROOMS "
  |                         <span>
  |                           "(7)"
  parse5:
  								"
  |                       <option>
  |                         value="alice-mushrooms"
  |                         "ALICE MUSHROOMS (7)"
  |                       <option>
  |                         value="float-mushroom-hard-candy"
  ````


**processing instructions (current standard)**, examples:

- page 0265, <https://desguacesgomezalen.com/piezas-vehiculos/505-motor_elevalunas_delantero_derecho_8e1959802b_105841103_audi_a4_berlina_8e_04_2003_1_9_tdi_96kw_19_ltr_96_kw_tdi.html>
- page 1510, <https://egeteknik.dk/author/admin/>
- page 1523, <https://www.xnuisible.com/secteur/sainte-consorce/>

**element name or position**, examples:

- page 0436, <https://jobs.stafftodayinc.com/jb/Corrections-RN-Jobs-in-Wailuku-Hawaii/14411373> line 1363, inside `div > div > a > i > svg svg > svg filter`

  ````
  Fibrin:
  |                                 id="mainIconPathAttribute"
  |                               <svg filter>
  |                                 id="shadow"
  |                                 <svg feDropShadow>
  |                                   dx="0"
  |                                   dy="0"
  parse5:
  |                                 id="mainIconPathAttribute"
  |                               <svg filter>
  |                                 id="shadow"
  |                                 <svg fedropshadow>
  |                                   dx="0"
  |                                   dy="0"
  ````


**text differs**, examples:

- page 1830, <https://www.urvilag.hu/a_holdnal/20200901_lezeres_rekord> line 5, inside `html > body`

  ````
  Fibrin:
  |   class="no-js"
  |   <head>
  |   <body>
  |     "﻿﻿﻿﻿﻿﻿﻿﻿	
  	"
  |     <!-- [if lt IE 7]>      <html class="no-js lt-ie9 lt-ie8 lt-ie7"> <![endif] -->
  parse5:
  |   class="no-js"
  |   <head>
  |   <body>
  |     "﻿﻿﻿﻿﻿﻿﻿﻿﻿	
  	"
  |     <!-- [if lt IE 7]>      <html class="no-js lt-ie9 lt-ie8 lt-ie7"> <![endif] -->
  ````


**tree structure (doctype / element)**, examples:

- page 2401, <https://www.rakovnicko.cz/fotogalerie/kategorie/2/rakovnicko-historie-pamatky/> line 1, inside ``

  ````
  Fibrin:
  | <!DOCTYPE html "-//W3C//DTD XHTML 1.0 Strict//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-strict.d
  | <html>
  |   lang="en"
  parse5:
  | <html>
  |   lang="en"
  |   xml:lang="en"
  ````


#### Every mismatch, read by hand

Written after the comparison of 27 December 2026. The match rates above count all of these against
Fibrin, including the ones below that are not Fibrin's doing.

**Against parse5 (27 pages)**

| pages | cause |
|--:|---|
| 18 | Markup inside `<select>`. The current standard has no "in select" mode, so elements there are kept. Fibrin and html5ever keep them; parse5 8.1.1 drops them. |
| 6 | `<?...>`. The current standard makes a processing instruction of it, as Fibrin does; html5ever and parse5 make a comment. All six are also the six below. |
| 1 | Page 0436: the standard's SVG table renames `fedropshadow` to `feDropShadow`; parse5 does not. |
| 2 | Pages 1830 and 2401 start with several byte order marks. An artifact of this harness: a browser drops one, the UTF-8 copy has that one removed, and Fibrin's and html5ever's byte APIs then drop another, which parse5, given a string, does not. Fibrin given the original bytes keeps what it should. |

**Against html5ever (7 pages)**

| pages | cause |
|--:|---|
| 6 | The processing instructions above. |
| 1 | Page 3186: a script full of U+FEFF characters. html5ever's tree lacks some of them; Fibrin and parse5 agree. Probably html5ever treating one at the start of an input chunk as a byte order mark; not confirmed in its source. |

An example of the processing instruction case, page 0265:

````
Fibrin:                          html5ever and parse5:
|     <?php /**                  |     <!-- ?php
...                              /**
?>                               ? -->
````

**Original bytes (3 pages build a different tree from the UTF-8 copy):** 1830 and 2401, the byte
order marks above; 1704 declares no encoding and is not UTF-8, where Fibrin takes windows-1252 and the
harness's detector guessed windows-1251.

No page was affected by Fibrin's depth or formatting limits.

The standard was checked at <https://html.spec.whatwg.org/multipage/parsing.html> on 27 December
2026: the SVG table row and the missing "in select" mode were read verbatim; the processing
instruction tokenizer states only in summary.

### Parse speed

Fibrin 0.2.1 (`867ede7`), harness `124e94c`. 4,000 pages that every parser got through (782.3 MB); 3 process rounds, 3 timed passes each after 1 warm-up pass. A page's time is the median of its samples; throughput is the corpus bytes over the sum of those times. Parse and free. The warm-up pass is what warms Node's JIT (a process parses one shard of 250 pages before it is timed); garbage collection during timed passes is counted. A cold first parse is in the next section.

| parser | corpus MB/s | range over rounds | median ms/page | p90 ms/page | median page MB/s | time vs Fibrin (geo-mean) |
|---|--:|--:|--:|--:|--:|--:|
| **Fibrin** | 1548 | 1525 to 1672 | 0.087 | 0.260 | 1182 | 1.00x |
| lexbor | 654 | 639 to 703 | 0.181 | 0.578 | 583 | 2.14x |
| html5ever + rcdom | 205 | 201 to 223 | 0.590 | 1.987 | 173 | 6.82x |
| scraper | 227 | 223 to 245 | 0.550 | 1.853 | 185 | 6.36x |
| x/net/html | 217 | 214 to 232 | 0.574 | 1.987 | 185 | 6.50x |
| parse5 | 68 | 68 to 71 | 1.652 | 6.637 | 66 | 18.67x |
| cheerio | 50 | 47 to 50 | 1.862 | 9.916 | 56 | 23.00x |

### Memory and cold start

Fibrin 0.2.1 (`867ede7`), harness `124e94c`. One new process per page and parser, 4,000 pages every parser got through (0 left out because one failed). Peak RSS is the whole process, runtime included.

| parser | median peak RSS MiB | p90 peak RSS MiB | max MiB | cold first parse ms, median | p90 | process start to exit ms, median | p90 |
|---|--:|--:|--:|--:|--:|--:|--:|
| **Fibrin** | 2.6 | 3.5 | 12.3 | 0.13 | 0.32 | 1.93 | 2.22 |
| lexbor | 3.1 | 4.9 | 20.8 | 0.26 | 0.69 | 1.68 | 2.21 |
| html5ever + rcdom | 3.4 | 4.9 | 19.5 | 0.60 | 1.92 | 2.23 | 3.68 |
| scraper | 3.4 | 4.8 | 19.4 | 0.59 | 1.84 | 2.15 | 3.51 |
| x/net/html | 5.7 | 7.4 | 32.6 | 0.65 | 2.08 | 2.62 | 4.12 |
| parse5 | 76.0 | 80.8 | 122.2 | 10.16 | 18.19 | 102.14 | 112.54 |
| cheerio | 76.7 | 93.5 | 277.6 | 11.51 | 22.99 | 103.70 | 117.69 |

### Workloads

Fibrin 0.2.1 (`867ede7`), harness `124e94c`. 4,000 pages. A new parse for every sample; freeing the document is not timed. "Alone" is the workload on a parsed document, "with parse" adds that sample's parse. `PROTOCOL.md` defines the three.

#### links

| library | alone: corpus ms | median ms | p90 ms | with parse: corpus ms | median ms | p90 ms |
|---|--:|--:|--:|--:|--:|--:|
| **Fibrin** | 55.8 | 0.0101 | 0.0274 | 563.0 | 0.0974 | 0.2923 |
| lexbor | 68.8 | 0.0120 | 0.0340 | 1261.2 | 0.1930 | 0.6080 |
| html5ever + rcdom | 53.6 | 0.0099 | 0.0264 | 3683.3 | 0.5640 | 1.9064 |
| scraper | 53.5 | 0.0099 | 0.0267 | 3428.0 | 0.5457 | 1.8565 |
| x/net/html | 64.8 | 0.0115 | 0.0314 | 3697.4 | 0.5942 | 2.0374 |
| parse5 | 237.6 | 0.0359 | 0.1168 | 11866.5 | 1.7249 | 6.8338 |
| cheerio | 1173.5 | 0.1259 | 0.5499 | 17686.6 | 2.1119 | 10.7783 |

#### tables

| library | alone: corpus ms | median ms | p90 ms | with parse: corpus ms | median ms | p90 ms |
|---|--:|--:|--:|--:|--:|--:|
| **Fibrin** | 35.4 | 0.0059 | 0.0175 | 542.6 | 0.0932 | 0.2802 |
| lexbor | 47.6 | 0.0080 | 0.0240 | 1239.9 | 0.1890 | 0.5980 |
| html5ever + rcdom | 39.1 | 0.0065 | 0.0193 | 3668.8 | 0.5598 | 1.9010 |
| scraper | 28.3 | 0.0044 | 0.0141 | 3402.8 | 0.5406 | 1.8393 |
| x/net/html | 75.6 | 0.0125 | 0.0378 | 3708.1 | 0.5948 | 2.0427 |
| parse5 | 165.1 | 0.0261 | 0.0815 | 11791.5 | 1.7109 | 6.7915 |
| cheerio | 365.5 | 0.0540 | 0.1809 | 16759.1 | 2.0219 | 10.2672 |

#### select

| library | alone: corpus ms | median ms | p90 ms | with parse: corpus ms | median ms | p90 ms |
|---|--:|--:|--:|--:|--:|--:|
| **Fibrin** | 158.4 | 0.0276 | 0.0799 | 665.8 | 0.1154 | 0.3430 |
| lexbor | 227.9 | 0.0370 | 0.1210 | 1420.4 | 0.2200 | 0.6890 |
| html5ever + rcdom | no selector engine |  |  |  |  |  |
| scraper | 139.9 | 0.0248 | 0.0697 | 3514.3 | 0.5616 | 1.8903 |
| x/net/html | 271.8 | 0.0473 | 0.1341 | 3904.4 | 0.6297 | 2.1308 |
| parse5 | no selector engine |  |  |  |  |  |
| cheerio | 1619.2 | 0.2713 | 0.8217 | 18043.5 | 2.2590 | 11.0305 |

#### Did they do the same work?

Pages whose counts differ from the value most libraries reported (count and bytes of text kept).

| library | links | tables | select |
|---|--:|--:|--:|
| **Fibrin** | 0 | 0 | 129 |
| lexbor | 0 | 0 | 129 |
| html5ever + rcdom | 0 | 0 |  |
| scraper | 142 | 6 | 0 |
| x/net/html | 142 | 11 | 0 |
| parse5 | 0 | 0 |  |
| cheerio | 142 | 6 | 0 |

Where the counts differ, the libraries did not do quite the same work. scraper, x/net/html and cheerio
also match inside `<template>` contents, which a DOM query (and Fibrin, lexbor, and the hand-written
walks) does not reach. `checkwork.py` reruns cheerio with template contents removed on every page where
it differs from Fibrin (142 for links, 6 for tables, 129 for selectors): all of them then agree, and
scraper differs on the same number of pages. x/net/html differs on 5 further table pages: four contain
a `<template>`, and one (page 0477) is not explained. Output is in `checkwork.json`.

#### Peak memory by workload

Fibrin 0.2.1 (`867ede7`), harness `124e94c`. A random 500 of the pages, a new process each. Median / p90 peak RSS in MiB: parse alone (workload excluded), then parse and workload.

| library | parse only | links | tables | select |
|---|--:|--:|--:|--:|
| **Fibrin** | 2.6 / 3.5 | 2.6 / 3.5 | 2.6 / 3.5 | 2.6 / 3.5 |
| lexbor | 3.1 / 4.9 | 3.1 / 4.9 | 3.1 / 4.9 | 3.1 / 4.9 |
| html5ever + rcdom | 3.4 / 5.0 | 3.4 / 5.0 | 3.4 / 5.0 |  |
| scraper | 3.3 / 4.9 | 3.4 / 4.9 | 3.4 / 4.8 | 3.4 / 4.9 |
| x/net/html | 5.7 / 7.4 | 5.7 / 7.4 | 5.7 / 7.4 | 5.7 / 7.5 |
| parse5 | 76.2 / 81.2 | 76.3 / 81.8 | 76.3 / 82.1 |  |
| cheerio | 77.1 / 93.5 | 77.4 / 97.9 | 77.1 / 95.1 | 77.4 / 96.1 |

### Run

Fibrin 0.2.1 (`867ede7`), harness `124e94c`. Started 2026-12-27 18:25:36 at load 5.87, ended 2026-12-27 21:45:27 (local, ET), in daytime on a shared machine under the rules in `run.py`. 1-minute load before each of 708 units: median 2.7, max 5.0.

Waited: lock held 110 min, hourly job 18 min, load not under 6 10 min, live AI request 5 min, CI job 3 min, load over 8 0 min. Timed units discarded and rerun: live AI request 7, CI job 1, load over 8 1. Every event is in the raw results.

### What these numbers do not show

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

### Claims not to make from this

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

