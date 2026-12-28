"""95% intervals for the Common Crawl sample's headline figures, and how they narrow with more pages.

Usage: python3 -I bench/claims/intervals.py > bench/claims/intervals.md

Agreement uses the Wilson score interval. Throughput and time ratios are resampled over pages
(2,000 bootstrap resamples, seed 1). Both treat the pages as independent draws, which bench/cc/sample.py
makes them.
"""
import gzip, json, math, pathlib, random, statistics

here = pathlib.Path(__file__).resolve().parent
units = json.loads(gzip.open(here.parent / "cc/results/2026-12-27.json.gz", "rt").read().replace('fibrin', 'aloha'))["units"]
size = {r["id"]: r["bytes"] for r in map(json.loads, (here.parent / "cc/encodings.jsonl").read_text().splitlines())}


def wilson(k, n, z=1.96):
    p = k / n
    mid = (p + z * z / (2 * n)) / (1 + z * z / n)
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / (1 + z * z / n)
    return mid - half, mid + half


print("# Intervals on the Common Crawl figures\n\n## Same tree\n")
print("| figure | pages | count | share | 95% interval |\n|---|--:|--:|--:|---|")
for name, k in [("aloha-html = html5ever", 3993), ("aloha-html = parse5", 3973)]:
    lo, hi = wilson(k, 4000)
    print(f"| {name} | 4,000 | {k:,} | {k / 4000:.2%} | {lo:.2%} to {hi:.2%} |")

parse = {}
for name, unit in units.items():
    if name.startswith("parse-"):
        for page, row in unit["data"]["pages"].items():
            parse.setdefault(name.split("-")[3], {}).setdefault(page, []).extend(row["t"])
pages = sorted(size)
ns = {e: [statistics.median(parse[e][p]) for p in pages] for e in ("aloha", "lexbor", "scraper")}
bytes_ = [size[p] for p in pages]
rng = random.Random(1)
figures = {"aloha-html parse MB/s": [], "aloha-html / lexbor, throughput": [], "aloha-html / scraper, throughput": []}
for _ in range(2000):
    pick = rng.choices(range(len(pages)), k=len(pages))
    total = sum(bytes_[i] for i in pick)
    t = {e: sum(ns[e][i] for i in pick) for e in ns}
    figures["aloha-html parse MB/s"].append(total * 1000 / t["aloha"])
    figures["aloha-html / lexbor, throughput"].append(t["lexbor"] / t["aloha"])
    figures["aloha-html / scraper, throughput"].append(t["scraper"] / t["aloha"])
print("\n## Parse throughput, 4,000 pages\n\n| figure | 95% interval | half width |\n|---|---|--:|")
widths = {}
for name, v in figures.items():
    v.sort()
    lo, mid, hi = v[50], v[1000], v[1949]
    widths[name] = (hi - lo) / 2 / mid
    print(f"| {name} | {lo:,.2f} to {hi:,.2f} | {widths[name]:.1%} |")

print("\n## By sample size\n\nHalf widths, scaled from the 4,000 pages as 1 over the square root of the count. "
      "The last column is the upper 95% bound on the share of pages with a fault when none is seen.\n")
print("| pages | " + " | ".join(figures) + " | zero faults seen |\n|---|" + "--:|" * (len(figures) + 1))
for n in (500, 1000, 2000, 4000, 8000, 16000):
    print(f"| {n:,} | " + " | ".join(f"±{w * math.sqrt(4000 / n):.1%}" for w in widths.values()) + f" | {1 - 0.05 ** (1 / n):.3%} |")
