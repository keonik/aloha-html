"""Runs every parser over bench/corpus and saves every sample. Build first: bench/wide/build.sh.

Usage: python3 -I bench/wide/run.py OUT.json.gz

The work is a list of units, each covering every engine: memory, then one warm round over all pages,
cold starts, the CLI tools, and warm rounds 2 to 5. So a run cut short after the third step is already a
complete set with one warm round. A unit is saved only when finished.

A phase holds a lock folder, so that two benchmarks on one machine do not overlap. It starts with
1-minute load under 6 and ends when load passes 8, when the machine is reported busy or when the clock
reaches :55 (nothing is timed from :55 to :10). The script then releases the lock, waits and resumes;
every wait is saved with the results. Set by environment:

  BENCH_LOCK   the lock folder (default ~/.cache/bench-run.lock)
  BENCH_QUEUE  optional file of waiters, one per line; the lock is taken only from its head
  BENCH_PLACE  this run's line in that file
  BENCH_BUSY   optional command that prints why nothing may be timed now, and nothing when it may
"""
import datetime, gzip, json, os, pathlib, re, signal, subprocess, sys, time

here = pathlib.Path(__file__).resolve().parent
bench = here.parent
W = pathlib.Path(os.environ.get("WIDE", pathlib.Path.home() / ".cache/fibrin-bench"))
B = W / "bin"
NODE = "/opt/homebrew/opt/node/bin/node"
JAVA = "/opt/homebrew/opt/openjdk/bin/java"
RUBY = "/opt/homebrew/opt/ruby/bin/ruby"
os.environ.update(GEM_HOME=str(W / "ruby"))


def rust(e):
    return [str(B / "rust"), e]


def node(e):
    return [NODE, str(W / "node/driver.mjs"), e]


def py(e):
    return [str(W / "py/venv/bin/python"), "-I", str(here / "driver.py"), e]


ENGINES = {
    "fibrin": [str(B / "fibrin-bench"), "timed"], "lexbor": [str(B / "lexbor")], "gumbo": [str(B / "gumbo")],
    "html5ever": rust("html5ever"), "scraper": rust("scraper"), "go": [str(B / "go")],
    "selectolax": py("selectolax"), "nokogiri": [RUBY, str(here / "driver.rb"), "nokogiri"],
    "jsoup": [JAVA, "-cp", f"{W}/java/jsoup-1.24.1.jar:{W}/java/classes", "Bench"],
    "parse5": node("parse5"), "cheerio": node("cheerio"), "jsdom": node("jsdom"),
    "htmlparser2": node("htmlparser2"), "node-html-parser": node("node-html-parser"), "happy-dom": node("happy-dom"),
    "lxml": py("lxml"), "bs4-htmlparser": py("bs4-htmlparser"), "bs4-lxml": py("bs4-lxml"),
    "tl": rust("tl"), "lol_html": rust("lol_html"), "html5gum": rust("html5gum"),
}
JIT = {"parse5", "cheerio", "jsdom", "htmlparser2", "node-html-parser", "happy-dom", "jsoup"}
ROUNDS, COLD_RUNS, RSS_RUNS, CLI_RUNS = 5, 5, 3, 10
START_LOAD, PAUSE_LOAD = 6.0, 8.0
MAX_WAIT, started = 5400, time.monotonic()
COLD = "0,1,0,0"


def spec(engine):
    warm_ms, warm_n = (1000, 3) if engine in JIT else (200, 2)
    return f"{warm_ms},{warm_n},300,3"


def cli_commands(page):
    """Parse one page and write the outer HTML of every a[href] to stdout."""
    return {
        "fibrin": [str(B / "fibrin"), "select", "a[href]", str(page)],
        "htmlq": [str(W / "htmlq/bin/htmlq"), "-f", str(page), "a[href]"],
        "pup": [str(B / "pup"), "-f", str(page), "a[href]"],
    }


class Stop(Exception):
    pass


CACHE = pathlib.Path.home() / ".cache"
LOCK = pathlib.Path(os.environ.get("BENCH_LOCK", CACHE / "bench-run.lock"))
QUEUE = pathlib.Path(os.environ["BENCH_QUEUE"]) if "BENCH_QUEUE" in os.environ else None
PLACE = os.environ.get("BENCH_PLACE", "aloha-html-wide")
NAME = "aloha-html parser benchmark"


def output(*argv):
    return subprocess.run(argv, capture_output=True, text=True, timeout=60).stdout.strip()


def busy():
    command = os.environ.get("BENCH_BUSY")
    why = output("/bin/sh", "-c", command) if command else ""
    return [why] if why else []


seen = [0.0, []]


def reasons(starting=False):
    """Why nothing may be timed now; empty when it may."""
    why = []
    load = os.getloadavg()[0]
    if load >= START_LOAD if starting else load > PAUSE_LOAD:
        why.append("1-minute load %.1f" % load)
    if not 10 <= datetime.datetime.now().minute < 55:
        why.append("hourly blackout, :55 to :10")
    if int(output("sysctl", "-n", "kern.memorystatus_vm_pressure_level")) >= 2:
        why.append("memory pressure")
    if starting or time.monotonic() - seen[0] > 20:
        try:
            seen[1] = busy()
        except (OSError, ValueError, subprocess.TimeoutExpired) as error:
            seen[1] = [f"cannot check whether the machine is busy: {error}"]
        seen[0] = time.monotonic()
    return why + seen[1]


def gate():
    why = reasons()
    if why:
        raise Stop("; ".join(why))


def call(argv, rss=False, ok=(0,)):
    """Returns (stdout, wall ns, peak RSS bytes or None)."""
    start = time.perf_counter_ns()
    p = subprocess.run((["/usr/bin/time", "-l"] if rss else []) + argv, capture_output=True, timeout=900)
    wall = time.perf_counter_ns() - start
    if p.returncode not in ok:
        raise RuntimeError(f"{argv}: exit {p.returncode}: {p.stderr[-2000:]}")
    peak = int(re.search(rb"(\d+)\s+maximum resident set size", p.stderr).group(1)) if rss else None
    return p.stdout, wall, peak


KEEP = 500


def samples(out):
    """A tiny page runs tens of thousands of iterations: keep the first KEEP timed ones and the ends of
    the warm-up, with the count and mean of all of them."""
    warm, timed = [], []
    for line in out.split(b"\n"):
        if line:
            tag, ns = line.split()
            (warm if tag == b"w" else timed).append(int(ns))
    return {"warm_n": len(warm), "warm_first": warm[:20], "warm_last": warm[-5:], "timed_n": len(timed),
            "timed_mean": sum(timed) / len(timed) if timed else None, "timed": timed[:KEEP]}


def units(pages):
    """(key, kind, page, round) in the order they run."""
    big = pages[0]
    yield "rss/empty", "rss", None, 0
    for page in pages:
        yield f"rss/{page.stem}", "rss", page, RSS_RUNS if page == big else 1
    for page in pages:
        yield f"warm/0/{page.stem}", "warm", page, 0
    for page in pages:
        yield f"cold/{page.stem}", "cold", page, 0
    for page in pages:
        yield f"cli/{page.stem}", "cli", page, 0
    for i in range(1, ROUNDS):
        for page in pages:
            yield f"warm/{i}/{page.stem}", "warm", page, i


def run_unit(kind, page, i, log):
    names = list(ENGINES)
    if kind == "warm":
        row = {}
        for e in names[i * 4 % len(names):] + names[:i * 4 % len(names)]:
            gate()
            log.append([f"warm/{i}/{page.stem}", e, os.getloadavg()[0]])
            row[e] = samples(call([*ENGINES[e], str(page), spec(e)])[0])
        return row
    if kind == "rss":
        if page is None:
            page = W / "tiny.html"
            page.write_bytes(b"<p>")
            i = RSS_RUNS
        row = {e: [] for e in names}
        for _ in range(i):
            for e in names:
                gate()
                row[e].append(call([*ENGINES[e], str(page), COLD], rss=True)[2])
        return row
    if kind == "cold":
        row = {e: {"parse": [], "wall": []} for e in names}
        for _ in range(COLD_RUNS):
            for e in names:
                gate()
                out, wall, _ = call([*ENGINES[e], str(page), COLD])
                row[e]["parse"].append(samples(out)["warm_first"][0])
                row[e]["wall"].append(wall)
        return row
    row = {c: [] for c in cli_commands(page)}
    for _ in range(CLI_RUNS):
        for c, argv in cli_commands(page).items():
            gate()
            row[c].append(call(argv, ok=(0, 1) if c == "fibrin" else (0,))[1])
    return row


def load(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def waiting_line():
    """Joins the back of the queue if absent, as after a pause, and returns the queue."""
    if not QUEUE:
        return [PLACE]
    lines = QUEUE.read_text().splitlines() if QUEUE.exists() else []
    if PLACE not in lines:
        with QUEUE.open("a") as f:
            f.write(PLACE + "\n")
        lines.append(PLACE)
    return [line for line in lines if line.strip()]


def leave_queue():
    if not QUEUE:
        return
    lines = QUEUE.read_text().splitlines(keepends=True)
    part = QUEUE.with_name(QUEUE.name + ".part")
    part.write_text("".join(line for line in lines if line.rstrip("\n") != PLACE))
    part.replace(QUEUE)


def drop_stale_lock():
    """Frees the lock if a run of this script that was killed still holds it."""
    owner = LOCK / "owner"
    head = owner.read_text().split("\n") if owner.exists() else []
    if head[:1] == [NAME]:
        try:
            os.kill(int(head[2].split()[1]), 0)
        except ProcessLookupError:
            owner.unlink()
            LOCK.rmdir()


def take_lock():
    drop_stale_lock()
    try:
        LOCK.mkdir()
    except FileExistsError:
        return False
    (LOCK / "owner").write_text(f"{NAME}\nstarted {time.strftime('%F %T %Z')}\npid {os.getpid()}\n")
    return True


def drop_lock():
    owner = LOCK / "owner"
    head = owner.read_text().split("\n") if owner.exists() else []
    if head[:1] == [NAME] and f"pid {os.getpid()}" in head:
        owner.unlink()
        LOCK.rmdir()


def stamp():
    return time.strftime("%F %T %Z")


def main():
    out_path = pathlib.Path(sys.argv[1])
    only = os.environ.get("PAGES")
    pages = sorted((bench / "corpus").glob("*.html"), key=lambda p: -p.stat().st_size)
    pages = [p for p in pages if not only or p.stem in only.split(",")]
    r = load(out_path) if out_path.exists() else {"sessions": [], "waits": [], "bytes": {}, "units": {}}
    r["bytes"] = {p.stem: p.stat().st_size for p in pages}
    r["specs"] = {e: spec(e) for e in ENGINES}
    commit = output("git", "-C", str(bench), "rev-parse", "--short", "HEAD")

    def save():
        part = out_path.with_name(out_path.name + ".part")
        part.write_bytes(gzip.compress(json.dumps(r).encode(), 6))
        part.replace(out_path)

    def wait(why, seconds):
        kind = re.sub(r"[\d.]+$", "", why)
        if not r["waits"] or r["waits"][-1]["kind"] != kind:
            r["waits"].append({"kind": kind, "why": why, "from": stamp()})
            print(stamp(), "waiting:", why, flush=True)
        r["waits"][-1]["to"] = stamp()
        save()
        time.sleep(seconds)

    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    while any(key not in r["units"] for key, *_ in units(pages)):
        if time.monotonic() - started > MAX_WAIT:
            sys.exit("waited 90 minutes: start again")
        ahead = waiting_line()
        ahead = ahead[:ahead.index(PLACE)]
        if ahead:
            wait("queued for the lock behind " + ahead[0], 60)
            continue
        why = reasons(starting=True)
        if why:
            wait("; ".join(why), 60)
            continue
        if not take_lock():
            owner = LOCK / "owner"
            wait("lock held by " + (owner.read_text().split("\n")[0] if owner.exists() else "unknown"), 60)
            continue
        leave_queue()
        session = {"started": stamp(), "commit": commit, "load_start": os.getloadavg(), "engine_loads": []}
        r["sessions"].append(session)
        print(stamp(), "lock taken, load %.1f" % session["load_start"][0], flush=True)
        try:
            for key, kind, page, i in units(pages):
                if key in r["units"]:
                    continue
                r["units"][key] = run_unit(kind, page, i, session["engine_loads"])
                session.update(ended=stamp(), load_end=os.getloadavg())
                save()
                print(key, "done, load %.1f" % os.getloadavg()[0], time.strftime("%T"), flush=True)
        except Stop as why:
            session["stopped"] = str(why)
            print(stamp(), "paused:", why, flush=True)
        finally:
            session.update(ended=stamp(), load_end=os.getloadavg())
            drop_lock()
            save()
    print("complete")


if __name__ == "__main__":
    main()
