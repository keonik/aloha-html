Where the counts differ, the libraries did not do quite the same work. scraper, x/net/html and cheerio
also match inside `<template>` contents, which a DOM query (and Fibrin, lexbor, and the hand-written
walks) does not reach. `checkwork.py` reruns cheerio with template contents removed on every page where
it differs from Fibrin (142 for links, 6 for tables, 129 for selectors): all of them then agree, and
scraper differs on the same number of pages. x/net/html differs on 5 further table pages: four contain
a `<template>`, and one (page 0477) is not explained. Output is in `checkwork.json`.
