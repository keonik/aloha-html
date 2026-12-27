"""Runs the whole Common Crawl benchmark as a list of short units, resuming where it stopped.

Usage: python3 -I bench/cc/run.py OUT_DIR [--window 00:15-01:50] [--anytime] [--limit N]

Build and prepare first (bench/cc/README.md). Before each unit the 1-minute load must be under 6 and
the local time inside the window; a unit is saved only when it finishes. Exit status 0 when every unit
is done, 3 when the window closed first. `--anytime` drops the window, for trying the harness out.
"""
import argparse, datetime, gzip, json, os, pathlib, platform, random, signal, subprocess, sys, tempfile, threading, time

here = pathlib.Path(__file__).resolve().parent
CC = pathlib.Path(os.environ.get("CC", pathlib.Path.home() / ".cache/fibrin-cc"))
NODE = "/opt/homebrew/opt/node/bin/node"
DRIVER = str(CC / "build/node/driver.mjs")
ENGINES = {
    "fibrin": [str(CC / "bin/fibrin")],
    "lexbor": [str(CC / "bin/lexbor")],
    "html5ever": [str(CC / "bin/rust"), "html5ever"],
    "scraper": [str(CC / "bin/rust"), "scraper"],
    "go": [str(CC / "bin/go")],
    "parse5": [NODE, DRIVER, "parse5"],
    "cheerio": [NODE, DRIVER, "cheerio"],
}
MAX_LOAD, ROUNDS, WARM, PASSES, SHARD, SUBSAMPLE, SUBSAMPLE_SEED = 6.0, 3, 1, 3, 250, 500, 20261227
WORKLOADS = ["links", "tables", "select"]


def rotated(k):
    names = list(ENGINES)
    k %= len(names)
    return names[k:] + names[:k]


def passes(mode, engine, pages, scratch):
    """Rows of one process over `pages`; a page that kills the process is recorded and left out."""
    pages, failed = list(pages), {}
    while True:
        listing = scratch / "list"
        listing.write_text("".join(f"{p}\n" for p in pages))
        out = scratch / "out"
        with out.open("wb") as f, (scratch / "err").open("wb") as e:
            try:
                status = subprocess.run([*ENGINES[engine], mode, str(listing), str(WARM), str(PASSES)],
                                        stdout=f, stderr=e, timeout=900).returncode
            except subprocess.TimeoutExpired:
                status = "timeout"
        lines = [s.split(" ", 2) for s in out.read_text().splitlines()]
        if status == 0:
            break
        # the page after the last one reported is the one that did it
        last = int(lines[-1][1]) if lines else -1
        bad = pages.pop((last + 1) % len(pages))
        failed[bad.stem] = f"{status}: {(scratch / 'err').read_text(errors='replace').strip()[:200]}"
        if len(failed) > 20:
            raise SystemExit(f"{engine} {mode}: too many crashes: {failed}")
    rows = {p.stem: {"w": [], "t": []} for p in pages}
    for tag, i, rest in lines:
        stem = pages[int(i)].stem
        if tag == "E":
            failed[stem] = rest
            rows.pop(stem, None)
        elif stem in rows:
            values = [int(v) for v in rest.split()]
            rows[stem][tag].append(values[0] if mode == "parse" else values[:4])
            if mode == "work":
                rows[stem]["check"] = values[4:]
    return {"pages": rows, "failed": failed}


def once(engine, page, what, scratch):
    """One new process: [parse ns, work ns, process ns, peak RSS bytes], or why it failed."""
    cmd = [*ENGINES[engine], "once", str(page), what]
    with (scratch / "out").open("wb") as out, (scratch / "err").open("wb") as err:
        start = time.perf_counter_ns()
        pid = os.posix_spawn(cmd[0], cmd, os.environ,
                             file_actions=[(os.POSIX_SPAWN_DUP2, out.fileno(), 1), (os.POSIX_SPAWN_DUP2, err.fileno(), 2)])
        killer = threading.Timer(120, os.kill, (pid, signal.SIGKILL))
        killer.start()
        _, status, usage = os.wait4(pid, 0)
        whole = time.perf_counter_ns() - start
        killer.cancel()
    if status:
        return {"failed": f"status {status}: {(scratch / 'err').read_text(errors='replace').strip()[:200]}"}
    fields = (scratch / "out").read_text().split()
    return [int(fields[2]), int(fields[3]), whole, usage.ru_maxrss]


def units(shards, subsample):
    """(name, what to do). Ordered so that a run cut short is still a complete set of what it has."""
    for s in range(len(shards)):
        yield f"diff-{s:02}", ("diff", s)
    for s in range(len(shards)):
        yield f"cold-{s:02}", ("cold", s)

    def timed(mode, r):
        for s in range(len(shards)):
            for e in rotated(s + r):
                yield f"{mode}-r{r}-{s:02}-{e}", (mode, s, e)

    yield from timed("parse", 0)
    yield from timed("work", 0)
    for r in range(1, ROUNDS):
        yield from timed("parse", r)
        yield from timed("work", r)
    for s in range(0, len(subsample), SHARD // 2):
        yield f"workrss-{s // (SHARD // 2):02}", ("workrss", s)


def perform(job, shards, subsample, out, scratch):
    kind = job[0]
    if kind == "diff":
        target = scratch / "diff.json"
        listing = scratch / "list"
        listing.write_text("".join(f"{p}\n" for p in shards[job[1]]))
        subprocess.run([sys.executable, "-I", str(here / "diff.py"), str(listing), str(target)], check=True)
        return json.loads(target.read_text())
    if kind == "cold":
        rows = {}
        for i, page in enumerate(shards[job[1]]):
            rows[page.stem] = {e: once(e, page, "none", scratch) for e in rotated(i)}
        return rows
    if kind == "workrss":
        rows = {}
        for i, page in enumerate(subsample[job[1]: job[1] + SHARD // 2]):
            rows[page.stem] = {what: {e: once(e, page, what, scratch) for e in rotated(i)
                                      if not (what == "select" and e in ("html5ever", "parse5"))}
                               for what in ["none", *WORKLOADS]}
        return rows
    return passes(kind, job[2], shards[job[1]], scratch)


def sh(*cmd, cwd=here):
    return subprocess.run(cmd, capture_output=True, text=True, cwd=cwd, check=True).stdout.strip()


def details():
    lock = json.loads((here / "engines/node/package-lock.json").read_text())["packages"]
    return {
        "harness_commit": sh("git", "rev-parse", "HEAD"),
        "uncommitted": sh("git", "status", "--porcelain"),
        "fibrin": sh("git", "describe", "--tags", "--abbrev=0"),
        "fibrin_commit": sh("git", "rev-list", "-n1", sh("git", "describe", "--tags", "--abbrev=0")),
        "library_sources_changed_since_tag": sh("git", "diff", "--name-only", sh("git", "describe", "--tags", "--abbrev=0"), "--", ":/*.blood", ":(exclude,top)bench", ":(exclude,top)workspace.blood"),
        "versions": {
            "blood": sh("blood", "--version").removeprefix("blood "),
            "lexbor": "3.0.1",
            "rustc": sh("rustc", "+1.100.1", "--version").removeprefix("rustc "),
            "html5ever": "0.40.1", "markup5ever_rcdom": "0.40.1", "scraper": "0.29.0",
            "go": sh("go", "env", "GOVERSION").removeprefix("go"), "golang.org/x/net": "0.65.0", "cascadia": "1.3.5",
            "node": sh(NODE, "--version"),
            "parse5": lock["node_modules/parse5"]["version"], "cheerio": lock["node_modules/cheerio"]["version"],
            "clang": sh("clang", "--version").splitlines()[0],
        },
        "machine": sh("sysctl", "-n", "machdep.cpu.brand_string") + f", {os.cpu_count()} cores, "
                   + f"{int(sh('sysctl', '-n', 'hw.memsize')) >> 30} GiB",
        "os": f"macOS {platform.mac_ver()[0]} ({sh('sw_vers', '-buildVersion')})",
        "settings": {"rounds": ROUNDS, "warm_passes": WARM, "timed_passes": PASSES, "shard": SHARD,
                     "subsample": SUBSAMPLE, "subsample_seed": SUBSAMPLE_SEED},
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out", type=pathlib.Path)
    ap.add_argument("--window", default="00:15-01:50")
    ap.add_argument("--anytime", action="store_true")
    ap.add_argument("--limit", type=int, help="only the first N pages, for trying the harness out")
    a = ap.parse_args()
    opens, closes = a.window.split("-")
    a.out.mkdir(parents=True, exist_ok=True)
    ids = [json.loads(s)["id"] for s in (here / "manifest.jsonl").read_text().splitlines()]
    pages = [CC / "data/utf8" / f"{i}.html" for i in ids][:a.limit]
    shards = [pages[i:i + SHARD] for i in range(0, len(pages), SHARD)]
    subsample = sorted(random.Random(SUBSAMPLE_SEED).sample(pages, min(SUBSAMPLE, len(pages))))
    if not (a.out / "details.json").exists():
        (a.out / "details.json").write_text(json.dumps(details(), indent=1))

    def inside():
        return a.anytime or opens <= time.strftime("%H:%M") < closes

    while not a.anytime and time.strftime("%H:%M") < opens:
        time.sleep(20)
    todo = [(n, j) for n, j in units(shards, subsample) if not (a.out / f"{n}.json.gz").exists()]
    print(f"{len(todo)} units to do", flush=True)
    for name, job in todo:
        while inside() and os.getloadavg()[0] >= MAX_LOAD:
            print(f"{time.strftime('%T')} load {os.getloadavg()[0]:.1f}, paused", flush=True)
            time.sleep(30)
        if not inside():
            print("window closed; run again to resume", flush=True)
            raise SystemExit(3)
        began, load, clock = time.strftime("%F %T"), os.getloadavg()[0], time.monotonic()
        with tempfile.TemporaryDirectory() as scratch:
            data = perform(job, shards, subsample, a.out, pathlib.Path(scratch))
        record = {"started": began, "load_before": load, "load_after": os.getloadavg()[0],
                  "seconds": round(time.monotonic() - clock, 1), "data": data}
        part = a.out / f"{name}.part"
        with gzip.open(part, "wt") as f:
            json.dump(record, f, separators=(",", ":"))
        part.rename(a.out / f"{name}.json.gz")
        print(f"{name} {record['seconds']}s load {record['load_after']:.1f}", flush=True)
    print("complete")


main()
