# Is Marrow (now aloha-html) and Bloodwork still worth announcing? (26 December 2026)

Research only, on Marrow v0.1.0. A snapshot: the fixes it asks of Marrow were made afterwards in
v0.1.1, whose numbers are in [bench/RESULTS.md](../../bench/RESULTS.md).

## Answer

| project | verdict | one line |
|---|---|---|
| Marrow | **partly overlapped, still worth announcing** | No longer the only Blood HTML parser, but the fastest of the five measured here and still ahead of the Rust and C parsers tried. |
| Bloodwork | **partly overlapped; fix two things before announcing** | Blood Browser and Hemoglobin took "browser from scratch in Blood"; no Blood *test runner* turned up. Its recording layer needs a new name. |

Fix before posting anything:

1. **Rename Bloodwork's recording layer.** Anomaly, Blood's authors, released a film studio under
   the same name on 25 December.
2. **Say which Blood version Marrow's 67 MiB holds on.** On 0.0.23, the current release, the same
   code peaks at 102 MiB.
3. Know that the names are shared: [needle-tools/bloodwork](https://github.com/needle-tools/bloodwork)
   (a Mac app in Blood, 23 December) and [MarrowMC/marrow](https://github.com/MarrowMC/marrow)
   (a Minecraft mod loader in Blood, 22 December).

## Recent releases that look closest

**The Playwright/Chromium replacement: almost certainly Blood Browser.**
[context-dot-dev/blood-browser](https://github.com/context-dot-dev/blood-browser), by Context.dev,
[v0.1.1 on 25 December](https://github.com/context-dot-dev/blood-browser/releases/tag/v0.1.1),
605 stars within hours. A 26 MB browser written from scratch in Blood that Playwright, Puppeteer,
Selenium and MCP clients connect to. Picked up by
[TLDR](https://tldr.tech/story/6b4ac876-4b29-4f17-bb00-2d24e74b401c),
[a Show HN](https://feedsoup.com/seek/382778/show-hn-i-built-a-browser-from-scratch-in-blood/) and
[Sulat](https://news.sulat.com/2026/12/26/blood-browser/).

**The HTML parser: not certain.** No single well-known parser release stood out. Candidates:

| release | date | what |
|---|---|---|
| Blood Browser's own `pkg/html` | 25 Dec | may be the same sighting as above |
| [adonm/blood-web](https://github.com/adonm/blood-web) `pkg/html` | 24 Dec | Blood; claims 100% html5lib tree tests at 125.6 MB/s |
| [djgrant/blood-html5](https://github.com/djgrant/blood-html5) v0.1.2 | 24 Dec | Blood; modelled on html5ever |
| [jamesward/blood-html](https://github.com/jamesward/blood-html) | 23 Dec | Blood; parser plus checked templates |
| [dallas-ng/bsoup](https://github.com/dallas-ng/bsoup) | 23 Dec | Blood; a Beautiful Soup port, not an HTML5 tree builder |
| [Parsec 0.4.0](https://github.com/parsec-html/parsec/releases/tag/v0.4.0) | 21 Dec (0.1.0: 20 Nov) | Rust; claims 1.5x lexbor |
| [olivetty/html5-parser](https://github.com/olivetty/html5-parser) | 20 Dec | Rattle; reports 1967/1973 and 7,046 tokenizer tests |

Blood itself did not ship a parser. [v0.0.23](https://github.com/anomalyco/blood/releases/tag/v0.0.23)
(25 December) changes `pkg/html` (CSS URLs, `noscript`), which is still escaping, entities and
templates. The draft parser [anomalyco/blood#1168](https://github.com/anomalyco/blood/pull/1168) is
still open. `apps/` has no browser or test driver. The Blood Discord is not searchable from outside
and was not checked.

Other browsers and drivers released or updated in the window:

| project | release | what |
|---|---|---|
| [Hemoglobin](https://github.com/G-man3207/Hemoglobin) | repo 24 Dec, no release | a browser from scratch in Blood, Playwright/Puppeteer over BiDi, MCP, Linux |
| [Lightpanda 1.0.11](https://github.com/lightpanda-io/browser/releases/tag/1.0.11) | 25 Dec | Zig; claims 9x faster, 16x less memory than Chrome |
| [Obscura v0.2.9](https://github.com/h4ckf0r0day/obscura/releases/tag/v0.2.9) | 10 Dec | Rust browser for agents, CDP |
| [Kitesurf](https://github.com/cloudflare/kitesurf) | [launched August](https://blog.cloudflare.com/kitesurf/), [open-sourced December](https://infoq.com/news/2026/12/cloudflare-kitesurf-open-source) | Cloudflare's agent browser |
| [agent-browser v0.45.1](https://github.com/vercel-labs/agent-browser/releases/tag/v0.45.1) | 15 Dec | Rust CLI and MCP; attaches to your Chrome, records |
| [Playwright 1.66.1](https://github.com/microsoft/playwright/releases/tag/v1.66.1) | 18 Dec | the baseline Bloodwork measures against |
| [clot](https://github.com/isthisben/clot) | repo 25 Dec | screen recorder and MCP server in Blood |

## Marrow

### Measured

Apple M4 Max, Marrow's 22-page, 39.9 MB corpus, warm, 5 rounds with engines taking turns, each page
started with the 5-minute load at 6 or under. Median; range is slowest to fastest round.

| parser | Blood/lang | corpus MB/s | range | spec MB/s | peak RSS on spec | time vs Marrow (geo-mean) | output equals Marrow's |
|---|---|--:|--:|--:|--:|--:|--:|
| **marrow v0.1.0** | Blood 0.0.22 | **686** | 673-696 | 589 | **67 MiB** | 1.00x | |
| **marrow v0.1.0** | Blood 0.0.23 | **732** | 722-741 | 631 | 102 MiB | 0.96x | not checked |
| Parsec 0.4.0 | Rust | 450 | 443-453 | 372 | 83 MiB | 1.40x | 20/22 |
| djgrant/blood-html5 `3902212` | Blood 0.0.23 | 327 | 322-334 | 277 | 168 MiB | 1.96x | 22/22 |
| lexbor 3.0.0 | C | 300 | 289-307 | 262 | 226 MiB | 2.49x | (22/22 in the v0.1.0 run) |
| Blood Browser `pkg/html` `7930f96` | Blood 0.0.23 | 287 | 285-292 | 233 | 363 MiB | 2.71x | 18/22 |
| adonm/blood-web `pkg/html` `aed57f6` | Blood 0.0.23 | 235 | 233-239 | 197 | 577 MiB | 3.07x | 4/22 |
| html5ever 0.40.1 + rcdom | Rust | 98 | 98-100 | 90 | 199 MiB | 7.65x | |
| jamesward/blood-html `f4854fd` | Blood 0.0.23 | 80 | 80-81 | 80 | 291 MiB | 9.74x | 0/22 |

How to read it:

- Marrow is 686 here against 714 published; lexbor is 300 against 317. The ratio is still 2.3x.
- The Blood rivals were decoded to `str` outside the timed loop (Blood Browser's takes bytes and was
  timed like Marrow). That favours them: Marrow's figure includes encoding sniffing.
- "Output equals" compares serialized HTML with scripting off. A difference can be a serializer or an
  option, not a parsing bug. None was diagnosed, so it says nothing about who is right.
- These parsers do different amounts of work (parse errors, positions, script pausing). Parsec and
  Blood Browser's do more than Marrow's.
- Blood Browser's was run with `max_nodes` raised past its default.
- Built once each with default release flags; nobody's was tuned or PGO-built.
- Not measured: Rattle's html5-parser (no Rattle toolchain here), PR #1168, Hemoglobin's engine, bsoup.
- Against the published claims: Parsec reports 362 MB/s against lexbor's 242 on its own 13 pages
  (M2 Max), 1.5x; here 450 against 300, also 1.5x. blood-html5 reports about 2.8x to 3.7x html5ever;
  here 3.3x. blood-web reports 125.6 MB/s on an unstated input; here 235.

Conformance, re-run on Blood 0.0.23: tree 1967/1973, tokenizer 7042/7042 (4 skipped), encoding
82/82. Unchanged. Conformance is **not** a differentiator: olivetty reports the same tree score,
blood-web and Parsec report full passes on their own selections (not re-run here).

### What is provable and what is not

- Say: fastest of the Blood parsers measured (five, listed above), 2.3x lexbor, ahead of Parsec on
  this corpus, 16 selectors in 111 ms (published run; rivals' selectors not re-run today), every
  WHATWG encoding with 0 differences from `encoding_rs`.
- Do not say: first or only HTML parser in Blood; "lowest memory" without "on 0.0.22" (Parsec's 83 MiB
  beats Marrow's 102 MiB on 0.0.23).
- Not investigated: why 0.0.23 uses 35 MiB more.

## Bloodwork

### Blood Browser against it, measured

`bwork` at `9f446a1` (built with 0.0.22), Bloodwork's own example site, Blood Browser 0.1.1's
released macOS binary (checksum verified), run sandboxed to localhost.

`bwork` drives Blood Browser unchanged, with `--browser /path/to/blood-browser`:

| suite of 50 tests (`bench/suite50.bwork`), 3 runs | Blood Browser | Google Chrome, headless |
|---|--:|--:|
| 1 worker | **1.85-1.90 s** | 5.45-6.47 s |
| 4 workers | **0.50-0.51 s** | 2.39-2.49 s |

`examples/smoke.bwork` passed 4/4, including screenshots and a download. `examples/core.bwork` failed
3/4 on its first, cold run (`RangePage memory limit exceeded` twice, one timeout), then passed 4/4
three times running. Cause unknown.

| server-rendered pages (`bench/static*.bwork`) | `bwork` built-in headless (Marrow) | `bwork` + Blood Browser |
|---|--:|--:|
| one test, new process (n=5) | **13 ms, 4 MB** | 70 ms, 47 MB |
| 50 tests (n=5) | **21 ms, 4 MB** | 603 ms, 247 MB |
| navigate and assert | **0.1 ms** | 0.7 ms |
| `examples/smoke.bwork` (needs JavaScript) | 1/4 pass | 4/4 pass |

The absolute times on the left are higher than the README's (3 ms) because these ran inside the
sandbox. Compare columns, not tables.

So the built-in engine is still several times lighter where no script runs, and useless where one
does. Blood Browser closes exactly the gap the README lists under v1 ("JavaScript in the headless
engine, if Blood gets an engine for it").

### Feature by feature

| claim | who else has it | still Bloodwork's |
|---|---|---|
| browser in Blood, no Chromium | Blood Browser, Hemoglobin, blood-web: far beyond it | no |
| faster, lighter than Chrome | Blood Browser, Lightpanda (their own numbers, different workloads) | only the no-script case |
| test runner as one 2 MB binary | none found in Blood ([awesome-blood](https://github.com/ExtraBinoss/awesome-blood) and GitHub search) | **yes, as far as searched** |
| faster than `@playwright/test` with the same browser and actionability | none found | **yes**: 26.8 s against 42.1 s (25 December, README; not re-run) |
| MCP and agent tools | Playwright MCP, agent-browser, Blood Browser, Hemoglobin, Lightpanda | only the measured small-model mode |
| drive your own Chrome | [Playwright MCP's extension](https://github.com/microsoft/playwright-mcp), agent-browser `--auto-connect` | per-site allow list, not a headline |
| record video with chapters | [playwright-cli](https://github.com/microsoft/playwright-cli) `video-start`, `video-chapter`; agent-browser `record`; clot | no |
| a test, a recorded step and a tool call are one line | not found elsewhere | yes, a design point rather than a proof |

### Pitch

Bloodwork has no announcement draft and no release. Lead with the runner, not the engine:

> Bloodwork: a browser test runner written in Blood. One 2 MB binary, no Node. The same 100 tests in
> the same Chrome: 26.8 s against Playwright's 42.1 s. It drives Blood Browser too: 50 tests in 0.5 s.

Before using the last sentence: put that run in `bench/`, pin the Blood Browser version, and tell
Context.dev. Before anything: rename the recording layer, and add Blood Browser and Hemoglobin to the README so
the built-in engine reads as the fast path for server-rendered pages, not as a browser.

If it were fully overtaken (a Blood runner appears with actionability and codegen), what would make it
worth sharing again: the small-model agent eval, or a measured Playwright-to-`.bwork` importer.

## How this was run

Scratch work is under `/tmp/novelty-1226/` (drivers in `drv/`, `run.py`, raw samples in
`result.json`). The raw samples are committed as
[`bench/results/2026-12-26-v0.1.0-first-comparison.json`](../../bench/results/2026-12-26-v0.1.0-first-comparison.json);
the scratch directory is not and will not survive a reboot. Parse drivers are copies of
`bench/engines/marrow/main.blood`'s parse loop against each package. Third-party binaries ran under
`sandbox-exec` (parsers: no network, no file writes). Blood 0.0.23 was installed beside 0.0.22; the
default is still 0.0.22. Star counts are as of 26 December.
