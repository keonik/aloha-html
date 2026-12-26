"""Marrow against the other new HTML parsers, over bench/corpus. Parsing only.

Build first: bench/engines/build.sh and bench/blood-parsers/build.sh.
Usage: python3 -I bench/blood-parsers/run.py OUT.json [RIVALS_DIR] [OTHERS_DIR]

Third-party binaries run under sandbox-exec (macOS) with no network and no file writes.
"""
import json, math, os, pathlib, platform, re, statistics, subprocess, sys, time

here = pathlib.Path(__file__).resolve().parent
corpus = here.parent / "corpus"
out_path = pathlib.Path(sys.argv[1])
R = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else "/tmp/bh-rivals") / "bin"
O = pathlib.Path(sys.argv[3] if len(sys.argv) > 3 else "/tmp/bh-others") / "bin"
ROUNDS, TOOLCHAIN = 5, "0.0.23"
SANDBOX = '(version 1)(allow default)(deny network*)(deny file-write*)(allow file-write* (literal "/dev/null"))'
OTHERS = ["parsec", "blood-html5", "blood-browser", "blood-web", "whatwg"]
ENGINES = ["marrow", "lexbor", "html5ever", *OTHERS]
# Engines whose driver can print the parsed tree as HTML, for comparing with Marrow's.
DUMPERS = ["lexbor", *OTHERS]


def cmd(engine, mode, page, n):
    if engine in ("marrow", "lexbor"):
        return [str(R / engine), mode, str(page), str(n)]
    if engine == "html5ever":
        return [str(R / "rust"), engine, mode, str(page), str(n)]
    return ["sandbox-exec", "-p", SANDBOX, str(O / engine), mode, str(page), str(n)]


def wait_for_quiet():
    while os.getloadavg()[1] > 6:
        print("load above 6, waiting", file=sys.stderr, flush=True)
        time.sleep(30)


def peak_rss(engine, page):
    p = subprocess.run(["/usr/bin/time", "-l", *cmd(engine, "parse", page, 1)], capture_output=True, text=True, check=True)
    return int(re.search(r"(\d+)\s+maximum resident set size", p.stderr).group(1))


def dump(engine, page):
    return subprocess.run(cmd(engine, "dump", page, 1), capture_output=True, check=True, timeout=600).stdout


result = {"started": time.strftime("%F %T"), "load_start": os.getloadavg(), "toolchain": TOOLCHAIN,
          "machine": platform.platform(), "pages": {}}
for page in sorted(corpus.glob("*.html"), key=lambda p: p.stat().st_size):
    wait_for_quiet()
    size = page.stat().st_size
    n = max(8, min(100, 60_000_000 // size))
    row = {"bytes": size, "load": os.getloadavg(), "iterations": n, "parse": {e: [] for e in ENGINES},
           "rss": {e: [] for e in ENGINES}, "same_as_marrow": {}}
    for _ in range(ROUNDS):
        for e in ENGINES:
            p = subprocess.run(cmd(e, "parse", page, n), capture_output=True, text=True, timeout=600, check=True)
            times = [int(x) for x in p.stdout.split("\n") if x.isdigit()]
            assert len(times) == n, (e, page, len(times))
            row["parse"][e].append(times)
    for _ in range(3):
        for e in ENGINES:
            row["rss"][e].append(peak_rss(e, page))
    reference = dump("marrow", page)
    for e in DUMPERS:
        row["same_as_marrow"][e] = dump(e, page) == reference
    result["pages"][page.stem] = row
    out_path.write_text(json.dumps(result))
    print(page.stem, "done", "load %.1f" % os.getloadavg()[1], file=sys.stderr, flush=True)
result["load_end"] = os.getloadavg()
out_path.write_text(json.dumps(result))

pages = result["pages"].values()
total = sum(p["bytes"] for p in pages)
typical = lambda page, e: statistics.median(statistics.median(r) for r in page["parse"][e])
spec = result["pages"]["spec"]
print("| parser | corpus MB/s | range | spec MB/s | peak RSS on spec | time vs marrow (geo-mean) | same output as marrow |")
print("|---|--:|--:|--:|--:|--:|--:|")
for e in ENGINES:
    rounds = [total / sum(statistics.median(p["parse"][e][i]) for p in pages) * 1000 for i in range(ROUNDS)]
    speed = total / sum(typical(p, e) for p in pages) * 1000
    ratio = math.exp(statistics.mean(math.log(typical(p, e) / typical(p, "marrow")) for p in pages))
    same = f'{sum(p["same_as_marrow"][e] for p in pages)}/{len(pages)}' if e in DUMPERS else ""
    print(f'| {e} | {speed:.0f} | {min(rounds):.0f}–{max(rounds):.0f} | {spec["bytes"] / typical(spec, e) * 1000:.0f} '
          f'| {statistics.median(spec["rss"][e]) / 2**20:.0f} MiB | {ratio:.2f}x | {same} |')
