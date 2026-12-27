"""Summarises a bench/run.py result as markdown tables. Usage: python3 -I bench/report.py RESULT.json"""
import json, math, pathlib, statistics as st, sys

# Results measured before the rename from Marrow name its engines "marrow", "marrow-pgo" and so on.
r = json.loads(pathlib.Path(sys.argv[1]).read_text().replace('"marrow', '"fibrin'))
pages = r["pages"]
parsers = list(next(iter(pages.values()))["parse"])
queriers = list(next(iter(pages.values()))["query"])
label = {"fibrin": "**fibrin** (Blood)", "fibrin-pgo": "fibrin + PGO", "fibrin-scalar": "fibrin, scalar scanner", "lexbor": "lexbor 3.0.0 (C)",
         "html5ever": "html5ever 0.40.1 + rcdom", "scraper": "scraper 0.29.0 (html5ever)",
         "go": "x/net/html 0.65.0 (Go)", "parse5": "parse5 8.1.1 (Node)", "cheerio": "cheerio 1.2.0 (Node)"}


def warm(rounds):
    """Per process: median after the first third as warm-up. Returns (median, low, high) in ns."""
    per = [st.median(t[len(t) // 3:]) for t in rounds]
    return st.median(per), min(per), max(per)


def geo(xs):
    return math.exp(sum(map(math.log, xs)) / len(xs))


total = sum(p["bytes"] for p in pages.values())
big = max(pages, key=lambda k: pages[k]["bytes"])
print(f"{len(pages)} pages, {total / 1e6:.1f} MB. Load at start {r['load_start'][1]:.1f}, at end {r['load_end'][1]:.1f}.\n")
print(f"| parser | corpus MB/s | range | time vs fibrin (geo-mean) | {big} ({pages[big]['bytes'] / 1e6:.1f} MB) MB/s | peak RSS on {big} | empty-input RSS |")
print("|---|--:|--:|--:|--:|--:|--:|")
for e in parsers:
    w = {k: warm(p["parse"][e]) for k, p in pages.items()}
    mbs = lambda i: total / sum(v[i] for v in w.values()) * 1e3
    ratio = geo([w[k][0] / warm(p["parse"]["fibrin"])[0] for k, p in pages.items()])
    rss = st.median(pages[big]["rss"][e]) / 2**20
    base = st.median(r["baseline_rss"][e]) / 2**20
    print(f"| {label[e]} | {mbs(0):.0f} | {mbs(2):.0f}–{mbs(1):.0f} | {ratio:.2f}x | {pages[big]['bytes'] / w[big][0] * 1e3:.0f} | {rss:.0f} MiB | {base:.0f} MiB |")

print("\n| parser | cold: one page, process start to exit (geo-mean) | cold: " + big + " | peak RSS (geo-mean) |")
print("|---|--:|--:|--:|")
for e in parsers:
    c = geo([st.median(p["cold"][e]) for p in pages.values()]) / 1e6
    m = geo([st.median(p["rss"][e]) for p in pages.values()]) / 2**20
    print(f"| {label[e]} | {c:.1f} ms | {st.median(pages[big]['cold'][e]) / 1e6:.0f} ms | {m:.1f} MiB |")

print("\n| selector engine | 16 selectors over every page | range | time vs fibrin (geo-mean) | " + big + " |")
print("|---|--:|--:|--:|--:|")
for e in queriers:
    w = {k: warm(p["query"][e]) for k, p in pages.items()}
    ratio = geo([w[k][0] / warm(p["query"]["fibrin"])[0] for k, p in pages.items()])
    s = lambda i: sum(v[i] for v in w.values()) / 1e6
    print(f"| {label[e]} | {s(0):.1f} ms | {s(1):.1f}–{s(2):.1f} | {ratio:.2f}x | {w[big][0] / 1e6:.1f} ms |")

print("\n| page | KB | " + " | ".join(parsers) + " |")
print("|---|--:|" + "--:|" * len(parsers))
for k, p in sorted(pages.items(), key=lambda kv: -kv[1]["bytes"]):
    print(f"| {k} | {p['bytes'] / 1000:.0f} | " + " | ".join(f"{warm(p['parse'][e])[0] / 1e6:.2f}" for e in parsers) + " |")

print("\nMatch counts that differ from fibrin's:")
for k, p in pages.items():
    d = {e: v for e, v in p["matches"].items() if v != p["matches"]["fibrin"]}
    if d:
        print(f"- {k}: fibrin {p['matches']['fibrin']}, " + ", ".join(f"{e} {v}" for e, v in d.items()))
