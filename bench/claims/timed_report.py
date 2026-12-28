"""Tables from bench/claims/timed.py's raw results.

Usage: python3 -I bench/claims/timed_report.py RESULTS.json.gz > bench/claims/timed.md
"""
import gzip, json, pathlib, statistics, sys

here = pathlib.Path(__file__).resolve().parent
units = json.loads(gzip.open(sys.argv[1], "rt").read().replace('fibrin', 'aloha'))["units"]
med = statistics.median


def table(head, rows):
    print("| " + " | ".join(head) + " |")
    print("|---" + "|--:" * (len(head) - 1) + "|")
    for row in rows:
        print("| " + " | ".join(row) + " |")
    print()



def of(kind, corpus, engine):
    return [units[f"{kind}/{corpus}/r{r}/{engine}"]["data"]["pages"] for r in range(3)]


print("# Timed results\n\nSource: `bench/claims/timed_report.py`. Ranges are over 3 rounds of separate processes.\n")

print("## Workloads on a parsed document, Common Crawl sample\n\nCorpus ms: the sum over pages of each page's "
      "median.\n")
engines = ["aloha-021", "aloha-base", "aloha-new", "lexbor", "scraper"]
rows = []
for column, name in enumerate(["parse", "links", "tables", "select"]):
    row = [name]
    for e in engines:
        runs = of("work", "cc", e)
        total = lambda samples: sum(med(t[column] for t in s) for s in samples) / 1e6
        pooled = total([[t for r in runs for t in r[p]["t"]] for p in runs[0]])
        each = [total([r[p]["t"] for p in r]) for r in runs]
        row.append(f"{pooled:.1f} ({min(each):.1f} to {max(each):.1f})")
    rows.append(row)
table(["ms", *engines], rows)
checks = {e: [r[p]["check"] for r in of("work", "cc", e)[:1] for p in sorted(r)] for e in engines}
for old in ["aloha-021", "aloha-base"]:
    print(f"Pages where aloha-new's results differ from {old}'s: "
          f"{sum(a != b for a, b in zip(checks[old], checks['aloha-new']))}.\n")

print("## Parse throughput on other pages, MB/s\n")
home = pathlib.Path.home()
folders = {"cc-second": home / ".cache/aloha-cc2/data/utf8", "fetched-pages": home / ".cache/aloha-claims/pages",
           "whatwg-spec": home / ".cache/aloha-claims/pages"}
engines = ["aloha-new", "lexbor", "html5ever", "scraper"]
rows = []
for corpus, folder in folders.items():
    runs = {e: of("parse", corpus, e) for e in engines}
    pages = sorted(runs["aloha-new"][0])
    total = sum((folder / f"{p}.html").stat().st_size for p in pages)
    row = [corpus, f"{len(pages):,}", f"{total / 1e6:.1f}"]
    for e in engines:
        speed = lambda t: total * 1000 / t
        pooled = speed(sum(med(x for r in runs[e] for x in r[p]["t"]) for p in pages))
        each = [speed(sum(med(r[p]["t"]) for p in pages)) for r in runs[e]]
        row.append(f"{pooled:,.0f} ({min(each):,.0f} to {max(each):,.0f})")
    rows.append(row)
table(["corpus", "pages", "MB", *engines], rows)

print("## Process start\n\nOne new process per page and program, 200 pages of the Common Crawl sample, 3 rounds. "
      "`bempty` is an empty Blood program, `cempty` an empty C program; neither reads the page.\n")
starts = [units[f"start/r{r}"]["data"] for r in range(3)]
rows = []
for name in starts[0]:
    each = [med(v[2] for v in s[name].values()) / 1e6 for s in starts]
    pooled = med(v[2] for s in starts for v in s[name].values()) / 1e6
    cold = med(v[0] for s in starts for v in s[name].values()) / 1e3
    rss = med(v[3] for s in starts for v in s[name].values()) / 2**20
    rows.append([name, f"{pooled:.2f} ({min(each):.2f} to {max(each):.2f})", "" if "empty" in name else f"{cold:.0f}",
                 f"{rss:.2f}"])
table(["program", "start to exit ms", "first parse µs", "peak RSS MiB"], rows)
loads = [x for u in units.values() for x in u["load"]]
print(f"Units started {min(u['started'] for u in units.values())} to {max(u['started'] for u in units.values())}; "
      f"1-minute load {min(loads):.1f} to {max(loads):.1f}.")
