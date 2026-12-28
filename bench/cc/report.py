"""Turns a finished (or partial) run into the tables, and the units into one raw results file.

Usage: python3 -I bench/cc/report.py OUT_DIR RAW.json.gz > bench/cc/RESULTS.md
"""
import collections, datetime, gzip, json, math, pathlib, statistics, sys

here = pathlib.Path(__file__).resolve().parent
NAMES = {"fibrin": "**Fibrin**", "lexbor": "lexbor", "html5ever": "html5ever + rcdom", "scraper": "scraper",
         "go": "x/net/html", "parse5": "parse5", "cheerio": "cheerio"}
WORKLOADS = ["links", "tables", "select"]
REFS = ["html5ever", "parse5"]


def p90(xs):
    xs = sorted(xs)
    return xs[max(0, math.ceil(0.9 * len(xs)) - 1)]


def med(xs):
    return statistics.median(xs)


def geo(xs):
    return math.exp(sum(map(math.log, xs)) / len(xs))


def table(head, rows):
    print("| " + " | ".join(head) + " |")
    print("|---" + "|--:" * (len(head) - 1) + "|")
    for row in rows:
        print("| " + " | ".join(row) + " |")
    print()


def main():
    src, raw = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
    units = {p.name.removesuffix(".json.gz"): json.load(gzip.open(p, "rt")) for p in sorted(src.glob("*.json.gz"))}
    details = json.loads((src / "details.json").read_text())
    events = [json.loads(s) for s in (src / "events.jsonl").read_text().splitlines()]
    with gzip.open(raw, "wt") as f:
        json.dump({"details": details, "events": events, "units": units}, f, separators=(",", ":"))
    manifest = {r["id"]: r for r in map(json.loads, (here / "manifest.jsonl").read_text().splitlines())}
    encodings = {r["id"]: r for r in map(json.loads, (here / "encodings.jsonl").read_text().splitlines())}
    sample = json.loads((here / "sample.json").read_text())
    size = {i: r["bytes"] for i, r in encodings.items()}
    versions = details["versions"]
    label = f"Fibrin {details['fibrin'].lstrip('v')} (`{details['fibrin_commit'][:7]}`), harness `{details['harness_commit'][:7]}`"
    raw_name = f"bench/cc/results/{raw.name}"

    print(f"# Fibrin on a random Common Crawl sample\n\n{label}. Raw results: `{raw_name}`.\n")
    print((here / "SUMMARY.md").read_text())
    truncated = sum(bool(r["truncated"]) for r in manifest.values())
    sources = collections.Counter(r["source"] for r in encodings.values())
    other = sum(r["encoding"] != "UTF-8" for r in encodings.values())
    print(f"## Corpus\n\n{sample['n']:,} pages, seed {sample['seed']}, from {sample['crawl']}: {sample['draws']:,} draws "
          f"over {sample['blocks']:,} index blocks. {sum(size.values()) / 1e6:.1f} MB as UTF-8; median page "
          f"{med(size.values()) / 1e3:.1f} KB, p90 {p90(size.values()) / 1e3:.1f} KB. {truncated} were cut short by "
          f"Common Crawl; all are kept. {other} were not UTF-8. Encoding came from: "
          + ", ".join(f"{k} {v}" for k, v in sources.most_common()) + ".\n")
    print(f"Machine: {details['machine']}, {details['os']}. Versions: "
          + "; ".join(f"{k} {v}" for k, v in versions.items()) + ".\n")

    # ---- same tree ----
    trees = [r for n, u in units.items() if n.startswith("diff-") for r in u["data"]]
    if trees:
        n = len(trees)
        print(f"## Same tree\n\n{label}. {n:,} of {sample['n']:,} pages compared; scripting off.\n")
        rows = []
        for ref in REFS:
            same = sum(r["against"][ref]["match"] for r in trees)
            rows.append([f"Fibrin = {ref} {versions[ref]}", f"{same:,}", f"{n - same:,}", f"{100 * same / n:.2f}%"])
        agree = sum(r["references_agree"] for r in trees)
        rows.append(["html5ever = parse5", f"{agree:,}", f"{n - agree:,}", f"{100 * agree / n:.2f}%"])
        both = sum(not r["against"]["html5ever"]["match"] and not r["against"]["parse5"]["match"] for r in trees)
        table(["comparison", "same", "different", "match rate"], rows)
        raw_same = sum(r["raw_bytes_same_tree"] for r in trees)
        print(f"Fibrin differs from both references on {both} pages. Given the original bytes and the HTTP charset "
              f"instead of the UTF-8 copy, Fibrin builds the same tree on {raw_same:,} of {n:,}.\n")
        for ref in REFS:
            kinds = collections.defaultdict(list)
            for r in trees:
                if not r["against"][ref]["match"]:
                    kinds[r["against"][ref]["kind"]].append(r)
            print(f"### Mismatches against {ref}\n")
            table(["kind", "pages", "other reference matches Fibrin"],
                  [[k, str(len(v)), str(sum(r["against"][REFS[1 - REFS.index(ref)]]["match"] for r in v))]
                   for k, v in sorted(kinds.items(), key=lambda kv: -len(kv[1]))])
            for kind, v in sorted(kinds.items(), key=lambda kv: -len(kv[1])):
                print(f"**{kind}**, examples:\n")
                for r in v[:3]:
                    m = manifest[r["id"]]
                    ex = r["against"][ref].get("example")
                    where = f" line {ex['line']}, inside `{' > '.join(ex['in'])}`" if ex else ""
                    print(f"- page {r['id']}, <{m['url']}>{where}")
                    if ex:
                        fence = "````"
                        print(f"\n  {fence}\n  Fibrin:\n" + "\n".join("  " + s for s in ex["fibrin"].split("\n"))
                              + f"\n  {ref}:\n" + "\n".join("  " + s for s in ex["reference"].split("\n")) + f"\n  {fence}\n")
                print()

    print((here / "ANALYSIS.md").read_text())

    # ---- speed ----
    def collect(mode):
        """engine -> page -> samples; engine -> pages it failed on."""
        samples = collections.defaultdict(lambda: collections.defaultdict(list))
        failed, checks = collections.defaultdict(dict), collections.defaultdict(dict)
        for name, u in units.items():
            parts = name.split("-")
            if parts[0] == mode:
                e = parts[3]
                failed[e].update(u["data"]["failed"])
                for page, row in u["data"]["pages"].items():
                    samples[e][page] += row["t"]
                    if "check" in row:
                        checks[e][page] = row["check"]
        return samples, failed, checks

    def common(samples):
        pages = set(size)
        for e in samples:
            pages &= set(samples[e])
        return sorted(pages)

    parse, failed, _ = collect("parse")
    if parse:
        pages = common(parse)
        total = sum(size[p] for p in pages)
        per = {e: {p: med(parse[e][p]) for p in pages} for e in parse}
        engines = [e for e in NAMES if e in per]

        def round_speed(e, r):
            """Corpus MB/s from one process round alone."""
            times = {}
            for name, u in units.items():
                if name.startswith(f"parse-r{r}-") and name.endswith(f"-{e}"):
                    times.update({p: med(row["t"]) for p, row in u["data"]["pages"].items()})
            got = [p for p in pages if p in times]
            return sum(size[p] for p in got) / sum(times[p] for p in got) * 1e3 if len(got) == len(pages) else None

        def spread(e):
            xs = [x for x in (round_speed(e, r) for r in range(rounds)) if x]
            return f"{min(xs):.0f} to {max(xs):.0f}" if xs else ""

        rounds = 1 + max(int(n.split("-")[1][1:]) for n in units if n.startswith("parse-"))
        print(f"## Parse speed\n\n{label}. {len(pages):,} pages that every parser got through ({total / 1e6:.1f} MB); "
              f"{rounds} process rounds, {details['settings']['timed_passes']} timed passes each after "
              f"{details['settings']['warm_passes']} warm-up pass. A page's time is the median of its samples; "
              "throughput is the corpus bytes over the sum of those times. Parse and free. The warm-up pass is what warms Node's "
              "JIT (a process parses one shard of " f"{details['settings']['shard']} pages before it is timed); garbage "
              "collection during timed passes is counted. A cold first parse is in the next section.\n")
        table(["parser", "corpus MB/s", "range over rounds", "median ms/page", "p90 ms/page", "median page MB/s", "time vs Fibrin (geo-mean)"],
              [[NAMES[e], f"{total / sum(per[e].values()) * 1e3:.0f}", spread(e), f"{med(per[e].values()) / 1e6:.3f}",
                f"{p90(per[e].values()) / 1e6:.3f}", f"{med([size[p] / per[e][p] * 1e3 for p in pages]):.0f}",
                f"{geo([per[e][p] / per['fibrin'][p] for p in pages]):.2f}x"] for e in engines])
        for e in engines:
            if failed[e]:
                why = collections.Counter(failed[e].values()).most_common(3)
                print(f"{e} failed on {len(failed[e])} pages: " + "; ".join(f"{k} ({v})" for k, v in why) + ".\n")

    cold = {p: row for n, u in units.items() if n.startswith("cold-") for p, row in u["data"].items()}
    if cold:
        ok = [p for p, row in cold.items() if all(isinstance(v, list) for v in row.values())]
        print(f"## Memory and cold start\n\n{label}. One new process per page and parser, {len(ok):,} pages every "
              f"parser got through ({len(cold) - len(ok)} left out because one failed). Peak RSS is the whole process, runtime included.\n")
        table(["parser", "median peak RSS MiB", "p90 peak RSS MiB", "max MiB", "cold first parse ms, median", "p90",
               "process start to exit ms, median", "p90"],
              [[NAMES[e]] + [f"{f([cold[p][e][3] for p in ok]) / 2**20:.1f}" for f in (med, p90, max)]
               + [f"{f([cold[p][e][k] for p in ok]) / 1e6:.2f}" for k in (0, 2) for f in (med, p90)]
               for e in NAMES if e in cold[ok[0]]])

    # ---- workloads ----
    work, failed, checks = collect("work")
    if work:
        pages = common(work)
        engines = [e for e in NAMES if e in work]
        for e in engines:
            if failed[e]:
                print(f"{e} failed on {len(failed[e])} pages in the workloads.\n")
        print(f"## Workloads\n\n{label}. {len(pages):,} pages. A new parse for every sample; freeing the document is "
              "not timed. \"Alone\" is the workload on a parsed document, \"with parse\" adds that sample's parse. "
              "`PROTOCOL.md` defines the three.\n")
        for k, what in enumerate(WORKLOADS):
            rows = []
            for e in engines:
                if what == "select" and e in ("html5ever", "parse5"):
                    rows.append([NAMES[e]] + ["no selector engine"] + [""] * 5)
                    continue
                alone = [med([s[k + 1] for s in work[e][p]]) for p in pages]
                with_parse = [med([s[0] + s[k + 1] for s in work[e][p]]) for p in pages]
                rows.append([NAMES[e]] + [x for xs in (alone, with_parse) for x in
                                          (f"{sum(xs) / 1e6:.1f}", f"{med(xs) / 1e6:.4f}", f"{p90(xs) / 1e6:.4f}")])
            print(f"### {what}\n")
            table(["library", "alone: corpus ms", "median ms", "p90 ms", "with parse: corpus ms", "median ms", "p90 ms"], rows)
        print("### Did they do the same work?\n\nPages whose counts differ from the value most libraries reported "
              "(count and bytes of text kept).\n")
        rows = []
        for e in engines:
            row = [NAMES[e]]
            for k in range(3):
                if checks[e][pages[0]][2 * k] == -1:
                    row.append("")
                    continue
                differ = 0
                for p in pages:
                    votes = collections.Counter(tuple(checks[x][p][2 * k: 2 * k + 2]) for x in engines
                                                if checks[x][p][2 * k] != -1)
                    differ += tuple(checks[e][p][2 * k: 2 * k + 2]) != votes.most_common(1)[0][0]
                row.append(str(differ))
            rows.append(row)
        table(["library", *WORKLOADS], rows)
        print((here / "WORKDIFF.md").read_text())

    rss = {p: row for n, u in units.items() if n.startswith("workrss-") for p, row in u["data"].items()}
    if rss:
        print(f"### Peak memory by workload\n\n{label}. A random {len(rss)} of the pages, a new process each. "
              "Median / p90 peak RSS in MiB: parse alone (workload excluded), then parse and workload.\n")
        rows = []
        for e in NAMES:
            row = [NAMES[e]]
            for what in ["none", *WORKLOADS]:
                xs = [r[what][e][3] / 2**20 for r in rss.values() if e in r[what] and isinstance(r[what][e], list)]
                row.append(f"{med(xs):.1f} / {p90(xs):.1f}" if xs else "")
            rows.append(row)
        table(["library", "parse only", *WORKLOADS], rows)

    loads = [u["load_before"] for u in units.values()]
    starts = [e for e in events if e["event"] == "start"]
    print(f"## Run\n\n{label}. Started {starts[0]['at']} at load {starts[0]['load']}, ended {events[-1]['at']} (local, ET), "
          f"in daytime on a shared machine under the rules in `run.py`. 1-minute load before each of {len(units)} units: "
          f"median {med(loads):.1f}, max {max(loads):.1f}.\n")
    # a wait runs from its event to the next one, and counts under the reason it gave
    paused, why, since = collections.Counter(), None, None
    for e in events:
        at = datetime.datetime.strptime(e["at"], "%Y-%m-%d %H:%M:%S")
        if why:
            paused[why] += (at - since).total_seconds()
        if e["event"] == "pause":
            why, since = e["why"], at
        elif e["event"] == "lock released while waiting":
            since = at
        elif e["event"] != "discard":
            why = None
    discards = [e for e in events if e["event"] == "discard"]
    print("Waited: " + (", ".join(f"{k} {v / 60:.0f} min" for k, v in paused.most_common()) or "never")
          + ". Timed units discarded and rerun: "
          + (", ".join(f"{k} {v}" for k, v in collections.Counter(e["why"] for e in discards).items()) or "none")
          + ". Every event is in the raw results.\n")
    print((here / "CAVEATS.md").read_text())


main()
