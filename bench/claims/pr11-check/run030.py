import gzip, json, os, pathlib, random, re, subprocess, sys, tempfile, time

here = pathlib.Path(__file__).resolve().parent
src = here.parents[1] / "cc/run.py"
run = {"__name__": "run", "__file__": str(src)}
exec(compile(src.read_text().removesuffix("main()\n"), "run.py", "exec"), run)

home = pathlib.Path.home()
B = here / "bin"
SHIPPED = home / ".cache/fibrin-claims/bin"
PAGES = home / ".cache/fibrin-claims/pages"
QUEUE = home / ".cache/glazed-run.queue"
PLACE = "i-bench-pr11-check task_dc4d21a1ae5f"
ROUNDS = 5
run["OWNER"] = PLACE
run["ENGINES"].clear()
run["ENGINES"].update({
    "v030": [str(B / "aloha-030")],
    "v021": [str(SHIPPED / "fibrin-021")],
    "pre11": [str(B / "fibrin-base")],
    "pr11": [str(B / "fibrin-new")],
    "lexbor": [str(B / "lexbor-rel")],
    "lexbor-lto": [str(B / "lexbor-lto")],
    "lexbor-reuse": [str(B / "lexbor-reuse")],
    "scraper": [str(SHIPPED / "rust"), "scraper"],
})


def wait_until_quiet(note):
    said = None
    while True:
        minute = time.localtime().tm_min
        why = "hourly window" if not 11 <= minute < 53 else "load not under 6" if os.getloadavg()[0] >= 6 else run["disturbance"]()
        if why is None:
            return
        if why != said:
            note("pause", why=why)
            said = why
        time.sleep(30)


def rotated(names, k):
    return names[k % len(names):] + names[:k % len(names)]


def units():
    cc = sorted((home / ".cache/fibrin-cc/data/utf8").glob("*.html"))
    second = sorted((home / ".cache/fibrin-cc2/data/utf8").glob("*.html"))
    pages = sorted(PAGES.glob("*.html"))
    corpora = {"cc-second": second, "fetched-pages": pages, "whatwg-spec": [PAGES / "spec.html"]}
    assert len(cc) == 4000 and len(second) == 1000 and len(pages) == 22
    starts = random.Random(20261228).sample(cc, 200)
    for r in range(ROUNDS):
        for e in rotated(["v030", "scraper", "v021", "pre11", "pr11"], r):
            yield f"work/cc/r{r}/{e}", ("work", e, cc)
        for name, files in corpora.items():
            for e in rotated(["v030", "lexbor", "lexbor-lto", "lexbor-reuse", "v021"], r):
                yield f"parse/{name}/r{r}/{e}", ("parse", e, files)
        yield f"start/r{r}", ("start", r, starts)
    for r in range(7):
        yield f"mbench/r{r}", ("mbench", r, pages)


def mbench(r, pages, scratch):
    out = {}
    for k, page in enumerate(sorted(pages, key=lambda p: p.stat().st_size)):
        size = page.stat().st_size
        counts = {"parse": max(12, min(100, 60_000_000 // size)), "query": max(6, min(60, 20_000_000 // size))}
        for mode, n in counts.items():
            for name in rotated(["m-030", "m-021"], r + k):
                p = subprocess.run(["/usr/bin/time", "-l", str(B / name), mode, str(page), str(n)], capture_output=True, text=True, check=True)
                times = [int(x) for x in p.stdout.split("\n") if x.isdigit()]
                assert len(times) == n
                check = next((x for x in p.stdout.split("\n") if x.startswith("check ")), "")
                stat = {w: int(re.search(rf"(\d+)\s+{w}", p.stderr).group(1)) for w in ("cycles elapsed", "instructions retired")}
                out.setdefault(page.stem, {}).setdefault(mode, {})[name] = {"t": times, "check": check} | stat
    return out


def start(r, pages, scratch):
    names = ["v030", "v021", "lexbor", "lexbor-lto", "bempty", "cempty"]
    out = {n: {} for n in names}
    for i, page in enumerate(pages):
        for name in rotated(names, r + i):
            if name.endswith("empty"):
                t = time.perf_counter_ns()
                pid = os.posix_spawn(str(SHIPPED / name), [name], os.environ)
                _, status, usage = os.wait4(pid, 0)
                assert status == 0
                out[name][page.stem] = [0, 0, time.perf_counter_ns() - t, usage.ru_maxrss]
            else:
                out[name][page.stem] = run["once"](name, page, "none", scratch)
    return out


def main():
    dest = here / "rerun030.json.gz"
    done = json.load(gzip.open(dest))["units"] if dest.exists() else {}
    gate = run["Gate"](here / "rerun030.events")
    try:
        for key, job in units():
            if key in done:
                continue
            while True:
                wait_until_quiet(gate.note)
                watch = run["Watch"]()
                watch.start()
                load, began = os.getloadavg()[0], time.strftime("%F %T")
                with tempfile.TemporaryDirectory() as tmp:
                    if job[0] == "start":
                        data = start(job[1], job[2], pathlib.Path(tmp))
                    elif job[0] == "mbench":
                        data = mbench(job[1], job[2], pathlib.Path(tmp))
                    else:
                        data = run["passes"](job[0], job[1], job[2], pathlib.Path(tmp))
                why = watch.stop()
                if not why:
                    break
                gate.note("discard", unit=key, why=why)
            done[key] = {"started": began, "load": [load, os.getloadavg()[0]], "data": data}
            print(key, flush=True)
            with gzip.open(dest, "wt") as f:
                json.dump({"units": done}, f, separators=(",", ":"))
        gate.note("complete")
    finally:
        gate.note("end")


main()
