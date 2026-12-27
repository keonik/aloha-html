"""Runs every engine over bench/corpus and saves raw samples. Build first: bench/engines/build.sh.

Usage: python3 -I bench/run.py OUT.json [RIVALS_DIR]
"""
import json, os, pathlib, re, subprocess, sys, time

here = pathlib.Path(__file__).resolve().parent
out_path = pathlib.Path(sys.argv[1])
R = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else "/tmp/bh-rivals")
B = R / "bin"
NODE = ["node", str(R / "node/bench.mjs")]
ROUNDS, COLD_RUNS, RSS_RUNS = 5, 7, 3


def cmd(engine, mode, page, n):
    tail = [str(page), str(n)]
    if engine in ("fibrin", "fibrin-pgo", "fibrin-scalar", "lexbor", "go"):
        return [str(B / engine), mode, *tail]
    if engine in ("html5ever", "scraper"):
        return [str(B / "rust"), engine, mode, *tail]
    return [*NODE, engine, mode, *tail]


PARSERS = ["fibrin", "fibrin-pgo", "fibrin-scalar", "lexbor", "html5ever", "scraper", "go", "parse5", "cheerio"]
QUERIERS = ["fibrin", "fibrin-pgo", "fibrin-scalar", "lexbor", "scraper", "go", "cheerio"]


def wait_for_quiet():
    while os.getloadavg()[1] > 6:
        print("load above 6, waiting", file=sys.stderr, flush=True)
        time.sleep(30)


def samples(engine, mode, page, n):
    p = subprocess.run(cmd(engine, mode, page, n), capture_output=True, text=True, timeout=600, check=True)
    lines = p.stdout.split("\n")
    times = [int(x) for x in lines if x.isdigit()]
    check = next((int(x.split()[1]) for x in lines if x.startswith("check ")), None)
    assert len(times) == n, (engine, mode, page, len(times))
    return times, check


def cold(engine, page):
    start = time.perf_counter_ns()
    subprocess.run(cmd(engine, "parse", page, 1), stdout=subprocess.DEVNULL, check=True, timeout=600)
    return time.perf_counter_ns() - start


def peak_rss(engine, page):
    p = subprocess.run(["/usr/bin/time", "-l", *cmd(engine, "parse", page, 1)], capture_output=True, text=True, check=True)
    return int(re.search(r"(\d+)\s+maximum resident set size", p.stderr).group(1))


empty = R / "empty.html"
empty.write_bytes(b"")
result = {"load_start": os.getloadavg(), "started": time.strftime("%F %T"), "pages": {}, "baseline_rss": {}}
for e in PARSERS:
    result["baseline_rss"][e] = [peak_rss(e, empty) for _ in range(RSS_RUNS)]
for page in sorted((here / "corpus").glob("*.html"), key=lambda p: p.stat().st_size):
    wait_for_quiet()
    size = page.stat().st_size
    n_parse = max(12, min(100, 60_000_000 // size))
    n_query = max(6, min(60, 20_000_000 // size))
    row = {"bytes": size, "load": os.getloadavg(), "parse_iterations": n_parse, "query_iterations": n_query,
           "parse": {e: [] for e in PARSERS}, "cold": {e: [] for e in PARSERS}, "rss": {e: [] for e in PARSERS},
           "query": {e: [] for e in QUERIERS}, "matches": {}}
    for _ in range(ROUNDS):
        for e in PARSERS:
            row["parse"][e].append(samples(e, "parse", page, n_parse)[0])
        for e in QUERIERS:
            times, check = samples(e, "query", page, n_query)
            row["query"][e].append(times)
            row["matches"][e] = check
    for _ in range(COLD_RUNS):
        for e in PARSERS:
            row["cold"][e].append(cold(e, page))
    for _ in range(RSS_RUNS):
        for e in PARSERS:
            row["rss"][e].append(peak_rss(e, page))
    result["pages"][page.stem] = row
    out_path.write_text(json.dumps(result))
    print(page.stem, "done", "load %.1f" % os.getloadavg()[1], file=sys.stderr, flush=True)
result["load_end"] = os.getloadavg()
out_path.write_text(json.dumps(result))
