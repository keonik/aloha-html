---
type: decision
summary: "Unclosed selectors such as `[title=b` are accepted, as in browsers, and `Selector.unclosed` flags them."
status: active
date: 2026-12-28
---

# Unclosed selectors are accepted and flagged

Decided 2026-12-28. Up to then `compile` refused `[title=b` and `p:not(.x`.

CSS Syntax closes whatever is open at the end of the text, and Chromium does so. Other libraries disagree, tested 2026-12-28:

| Selector | scraper 0.29.0 | lexbor 3.0.0 | cheerio 1.2.0 | cascadia 1.3.5 |
| --- | --- | --- | --- | --- |
| `[title=b` | accepts | refuses | refuses | refuses |
| `p:not(.x` | accepts | accepts, and logs it | refuses | refuses |

- **Accepting alone was not enough.** In a program an unclosed bracket is usually a typo or a selector cut short, and it can match more than was meant.
- **The flag names the innermost opener.** In `p:not([title="b])` the quote is the mistake, not the bracket before it.
- **The one-call lookups cannot pass it on.** `query_selector` and `query_selector_all` return matches only, so a caller who cares uses `compile`.
- **A missing part is still an error:** `[title=` and `p:not(` fail.
