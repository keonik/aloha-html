"""Throughput, peak memory and process time by page size, from the Common Crawl run's raw results.

Usage: python3 -I bench/claims/buckets.py [RESULTS.json.gz] > bench/claims/buckets.md

Nothing is timed here: it regroups the samples bench/cc/run.py recorded.
"""
import gzip, json, pathlib, statistics, sys

here = pathlib.Path(__file__).resolve().parent
src = sys.argv[1] if len(sys.argv) > 1 else here.parent / "cc/results/2026-12-27.json.gz"
units = json.loads(gzip.open(src, "rt").read().replace('fibrin', 'aloha'))["units"]
size = {r["id"]: r["bytes"] for r in map(json.loads, (here.parent / "cc/encodings.jsonl").read_text().splitlines())}
ENGINES = ["aloha", "lexbor", "html5ever", "scraper"]
EDGES = [0, 16, 32, 64, 128, 256, 512, 1024, 1 << 30]

parse, cold = {}, {}
for name, unit in units.items():
    kind = name.split("-")[0]
    if kind == "parse":
        engine = name.split("-")[3]
        for page, row in unit["data"]["pages"].items():
            parse.setdefault(engine, {}).setdefault(page, []).extend(row["t"])
    elif kind == "cold":
        for page, row in unit["data"].items():
            cold[page] = row


def label(lo, hi):
    return f"{lo} KB and up" if hi == 1 << 30 else f"{lo} to {hi} KB"


buckets = [(label(lo, hi), [p for p in sorted(size) if lo * 1000 <= size[p] < hi * 1000]) for lo, hi in zip(EDGES, EDGES[1:])]
buckets.append(("all", sorted(size)))


def table(title, head, row):
    print(f"## {title}\n\n| page size | pages | " + " | ".join(head) + " |")
    print("|---|" + "--:|" * (len(head) + 1))
    for name, pages in buckets:
        if pages:
            print(f"| {name} | {len(pages):,} | " + " | ".join(row(pages)) + " |")
    print()


print("# Common Crawl results by page size\n\nSizes are of the UTF-8 copies, 1 KB = 1000 bytes. "
      "Source: `bench/claims/buckets.py` over the run's raw results.\n")


def speed(pages):
    total = sum(size[p] for p in pages)
    rate = {e: total * 1000 / sum(statistics.median(parse[e][p]) for p in pages) for e in ENGINES}
    return [f"{rate[e]:,.0f}" for e in ENGINES] + [f"{rate['aloha'] / rate['lexbor']:.2f}x"]


table("Parse throughput, MB/s", [*ENGINES, "aloha-html / lexbor"], speed)


def memory(pages):
    rss = {e: statistics.median(cold[p][e][3] for p in pages) / 2**20 for e in ENGINES}
    return [f"{rss[e]:.2f}" for e in ENGINES] + [f"{rss['lexbor'] / rss['aloha']:.2f}x",
                                                 f"{sum(cold[p]['aloha'][3] < cold[p]['lexbor'][3] for p in pages) / len(pages):.0%}"]


table("Peak RSS of a whole process, median MiB", [*ENGINES, "lexbor / aloha-html", "pages aloha-html is under lexbor"], memory)


def life(pages):
    ms = {e: statistics.median(cold[p][e][2] for p in pages) / 1e6 for e in ENGINES}
    return [f"{ms[e]:.2f}" for e in ENGINES]


table("Process start to exit, median ms", ENGINES, life)
