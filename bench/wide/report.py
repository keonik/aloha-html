"""Markdown tables from a run and its conformance scores.

Usage: python3 -I bench/wide/report.py RUN.json.gz CONFORMANCE.json
"""
import gzip, json, math, pathlib, statistics as st, sys

r = json.loads(gzip.decompress(pathlib.Path(sys.argv[1]).read_bytes()))
conf = json.loads(pathlib.Path(sys.argv[2]).read_text())["engines"]
units, sizes = r["units"], r["bytes"]
big = max(sizes, key=sizes.get)
total = sum(sizes.values())

FULL = {
    "fibrin": ("**aloha-html**", "0.2.1 (867ede7), Blood 0.0.23", "its own parser, in Blood", "yes", "fibrin"),
    "lexbor": ("lexbor", "3.0.1", "C", "yes", "lexbor"),
    "selectolax": ("selectolax (Python)", "1.0.2, CPython 3.15.3", "lexbor f4cbbcd (C)", "yes", "selectolax"),
    "gumbo": ("Gumbo", "0.14.1 (Codeberg fork)", "C", "yes", "gumbo"),
    "nokogiri": ("Nokogiri HTML5 (Ruby)", "1.20.0, Ruby 4.0.10", "its vendored Gumbo (C)", "yes", "nokogiri"),
    "scraper": ("scraper (Rust)", "0.29.0", "html5ever", "yes", "html5ever"),
    "html5ever": ("html5ever + rcdom (Rust)", "0.40.1", "Rust", "yes", "html5ever"),
    "go": ("x/net/html (Go)", "0.65.0, Go 1.27.5", "Go", "yes", "go"),
    "jsoup": ("jsoup (Java)", "1.24.1, OpenJDK 27.0.1", "its own parser, in Java", "yes", "jsoup"),
    "parse5": ("parse5 (Node)", "8.1.1, Node 26.15.1", "JavaScript", "yes", "parse5"),
    "cheerio": ("cheerio (Node)", "1.2.0", "parse5 7.3.0", "yes", "cheerio"),
    "jsdom": ("jsdom (Node)", "31.3.0", "parse5 8.1.1", "yes", "jsdom"),
}
OTHER = {
    "tl": ("tl (Rust)", "0.7.8", "its own parser", "yes, borrowing the input", "tl"),
    "htmlparser2": ("htmlparser2 (Node)", "12.0.0", "its own parser", "yes (domhandler)", "htmlparser2"),
    "node-html-parser": ("node-html-parser (Node)", "9.0.23", "regular expressions", "yes, simplified", "node-html-parser"),
    "happy-dom": ("happy-dom (Node)", "21.0.4", "its own regex tokenizer", "yes", "happy-dom"),
    "lxml": ("lxml (Python)", "6.2.1", "libxml2 2.14.6 HTML parser (C)", "yes", "lxml"),
    "bs4-lxml": ("Beautiful Soup + lxml (Python)", "4.15.0", "lxml 6.2.1 / libxml2", "yes", "bs4-lxml"),
    "bs4-htmlparser": ("Beautiful Soup + html.parser (Python)", "4.15.0", "CPython html.parser", "yes", "bs4-htmlparser"),
}
NO_TREE = {
    "lol_html": ("lol_html, one `*` handler (Rust)", "3.0.3", "Rust", "no: streaming rewriter"),
    "html5gum": ("html5gum (Rust)", "0.9.2", "Rust", "no: tokens only"),
}


def name(e):
    return "aloha-html" if e == "fibrin" else e


def geo(xs):
    return math.exp(sum(map(math.log, xs)) / len(xs))


def rounds(e, page):
    return [units[k][e] for i in range(5) if (k := f"warm/{i}/{page}") in units]


def warm(e, page):
    """Per process: the mean of the timed iterations (so GC is in it). Across processes: the median."""
    return st.median(s["timed_mean"] for s in rounds(e, page)[:n_rounds])


n_rounds = min(len(rounds("fibrin", p)) for p in sizes)
if not n_rounds:
    sys.exit("no complete warm round yet")


def speed(e):
    """Corpus MB/s: from the per-page medians, then the slowest and fastest single round."""
    per = [total / sum(rounds(e, p)[i]["timed_mean"] for p in sizes) * 1e3 for i in range(n_rounds)]
    return total / sum(warm(e, p) for p in sizes) * 1e3, min(per), max(per)


def num(x):
    return f"{x:.0f}" if x >= 10 else f"{x:.1f}"


def rss(e):
    return st.median(units[f"rss/{big}"][e]) / 2**20


def cold(e, page, key):
    u = units.get(f"cold/{page}")
    return st.median(u[e][key]) / 1e6 if u else None


def score(e):
    c = conf[e]
    return f"{c['lenient_without_pi']}/{c['cases_without_pi']}"


FIBRIN = "aloha-html is measured at v0.2.1, commit 867ede7."


def row(e, meta, follows):
    label, version, on, dom = meta[:4]
    mbs, lo, hi = speed(e)
    ratio = geo([warm(e, p) / warm("fibrin", p) for p in sizes])
    first = cold(e, big, "parse")
    walls = [cold(e, p, "wall") for p in sizes]
    print(f"| {label} | {version} | {num(mbs)} | {num(lo)}–{num(hi)} | {ratio:.2f}x | "
          f"{num(sizes[big] / warm(e, big) * 1e3)} | {'–' if first is None else f'{num(first)} ms'} | "
          f"{'–' if None in walls else f'{geo(walls):.1f} ms'} | {rss(e):.0f} MiB | {follows} | {dom} | {on} |")


HEAD = ("| parser | version | warm MB/s, 22 pages | range over rounds | time vs aloha-html (geo-mean of pages) | warm MB/s, spec | "
        "cold first parse, spec | cold process, one page (geo-mean) | peak RSS, spec | follows HTML5 (html5lib-tests) | full DOM | runs on |\n"
        "|---|---|--:|--:|--:|--:|--:|--:|--:|---|---|---|")


def table(title, group, follows):
    print(f"\n### {title}\n\n{FIBRIN}\n\n{HEAD}")
    for e in sorted(group, key=lambda e: -speed(e)[0]):
        row(e, group[e], follows(e, group[e]))


print(f"Warm rounds complete for every parser on every page: {n_rounds} of 5. {len(sizes)} pages, {total / 1e6:.1f} MB.")
print("\naloha-html v0.2.1, commit 867ede7 (<https://github.com/keonik/aloha-html>), formerly Fibrin.\n"
      "aloha-html is zero-copy: the document keeps the whole decoded input alive, and removed nodes and replaced strings are not reclaimed until it is dropped. tl borrows its input too.")
table("Full DOM, HTML5 tree construction", FULL, lambda e, m: f"yes ({score(m[4])})")
table("Builds a tree, but not by the HTML5 algorithm (not comparable with the table above)", OTHER,
      lambda e, m: f"{'partial' if e == 'happy-dom' else 'no'} ({score(m[4])})")
table("No tree: a different job (not comparable with either table above)", NO_TREE, lambda e, m: "no tree construction")

print("\nBaseline peak RSS on a 3-byte document (the runtime's own cost): " +
      ", ".join(f"{name(e)} {st.median(v) / 2**20:.0f} MiB" for e, v in units["rss/empty"].items()) + ".")
print(f"\n{FIBRIN}")
print("\n| parser | timed iterations per process: spec | median page | spec: last warm-up iteration / timed mean |")
print("|---|--:|--:|--:|")
for e in [*FULL, *OTHER, *NO_TREE]:
    its = lambda p: st.median(s["timed_n"] for s in rounds(e, p))
    drift = st.median(s["warm_last"][-1] / s["timed_mean"] for s in rounds(e, big))
    print(f"| {name(e)} | {its(big):.0f} | {st.median(its(p) for p in sizes):.0f} | {drift:.2f} |")

if all(f"cli/{p}" in units for p in sizes):
    print("\n### Command line tools: `select a[href]`, output written, process startup included\n")
    print(FIBRIN + " Its command is the one built from that tag, which was named `fibrin`.\n")
    print("| tool | version | MB/s, 22 pages | time per page (geo-mean) | spec | command |\n|---|---|--:|--:|--:|---|")
    for c, label, version, command in [
        ("fibrin", "**aloha-html CLI**", "0.2.1 (867ede7)", "`fibrin select 'a[href]' FILE`"),
        ("htmlq", "htmlq (Rust)", "0.4.0", "`htmlq -f FILE 'a[href]'`"),
        ("pup", "pup (Go)", "0.4.0", "`pup -f FILE 'a[href]'`")]:
        med = {p: st.median(units[f"cli/{p}"][c]) for p in sizes}
        print(f"| {label} | {version} | {total / sum(med.values()) * 1e3:.0f} | {geo(list(med.values())) / 1e6:.1f} ms | {med[big] / 1e6:.0f} ms | {command} |")

print(f"\nPer page, warm, ms. {FIBRIN}\n")
names = [*FULL, *OTHER, *NO_TREE]
print("| page | KB | " + " | ".join(map(name, names)) + " |\n|---|--:|" + "--:|" * len(names))
for p in sorted(sizes, key=lambda p: -sizes[p]):
    print(f"| {p} | {sizes[p] / 1000:.0f} | " + " | ".join(f"{warm(e, p) / 1e6:.3g}" for e in names) + " |")

print("\nPhases, each holding the machine's shared benchmark lock:\n")
for s in r["sessions"]:
    loads = [x[2] for x in s["engine_loads"]]
    seen = f", at engine starts {min(loads):.1f} to {max(loads):.1f}" if loads else ""
    print(f"- {s['started']} to {s.get('ended', '?')}, commit {s['commit']}, 1-min load {s['load_start'][0]:.1f} at start{seen}; "
          f"ended by: {s.get('stopped', 'completion')}")
if r.get("waits"):
    print("\nWaits:\n")
    for w in r["waits"]:
        print(f"- {w['from']} to {w['to']}: {w['why']}")
