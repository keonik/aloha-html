import gzip, hashlib, json, os, pathlib, subprocess, tempfile, time

here = pathlib.Path(__file__).resolve().parent
cc = here / "h/bench/cc"
run = {"__name__": "run", "__file__": str(cc / "run.py")}
exec(compile((cc / "run.py").read_text().removesuffix("main()\n"), "run.py", "exec"), run)

home = pathlib.Path.home()
B = here.parent / "bin"
NODE = run["NODE"]
run["ENGINES"].clear()
run["ENGINES"].update({
    "aloha": [str(B / "aloha-030")],
    "aloha-sniff": [str(B / "aloha-sniff")],
    "lexbor": [str(B / "lexbor-rel")],
    "lexbor-lto": [str(B / "lexbor-lto")],
    "lexbor-reuse": [str(B / "lexbor-reuse")],
    "scraper": [str(home / ".cache/fibrin-cc/bin/rust"), "scraper"],
    "html5ever": [str(home / ".cache/fibrin-cc/bin/rust"), "html5ever"],
    "parse5": [NODE, str(home / ".cache/fibrin-cc/build/node/driver.mjs"), "parse5"],
})


def wait_until_quiet(note):
    said = None
    while True:
        minute = time.localtime().tm_min
        why = "hourly window" if not 11 <= minute < 53 else "load not under 6" if said is None and not wait_until_quiet.started and os.getloadavg()[0] >= 6 else run["disturbance"]()
        if why is None:
            if said:
                note("resume", after=said)
            wait_until_quiet.started = True
            return
        if why != said:
            note("pause", why=why)
            said = why
            wait_until_quiet.started = False
        time.sleep(30)


wait_until_quiet.started = False


def sh(*cmd):
    return subprocess.run(cmd, capture_output=True, text=True, check=True).stdout.strip()


def main():
    ids = [json.loads(s)["id"] for s in (cc / "manifest.jsonl").read_text().splitlines()]
    pages = [home / ".cache/fibrin-cc/data/utf8" / f"{i}.html" for i in ids]
    sizes = {p.stem: p.stat().st_size for p in pages}
    assert len(pages) == 4000
    shard = run["SHARD"]
    shards = [pages[i:i + shard] for i in range(0, len(pages), shard)]
    dest = here / "out/race.json.gz"
    old = json.load(gzip.open(dest)) if dest.exists() else {}
    done = old.get("units", {})
    details = old.get("details") or {
        "aloha_commit": "37440517de6df5d74eae6cbcbcc756962e478ff4",
        "machine": sh("sysctl", "-n", "machdep.cpu.brand_string"), "os": sh("sw_vers", "-productVersion"),
        "versions": {"blood": sh("blood", "--version"), "rustc": sh("rustc", "+1.100.1", "--version"),
                     "node": sh(NODE, "--version"), "clang": sh("clang", "--version").splitlines()[0],
                     "lexbor": "3.0.1", "html5ever": "0.40.1", "scraper": "0.29.0", "parse5": "8.1.1"},
        "binaries": {e: hashlib.sha256(pathlib.Path(c[1] if c[0] == NODE else c[0]).read_bytes()).hexdigest() for e, c in run["ENGINES"].items()},
        "settings": {"rounds": run["ROUNDS"], "warm_passes": run["WARM"], "timed_passes": run["PASSES"], "shard": shard},
        "corpus_bytes": sum(sizes.values()), "sizes": sizes,
    }
    gate = run["Gate"](here / "out/events.jsonl")
    names = list(run["ENGINES"])
    for r in range(run["ROUNDS"]):
        for s, listed in enumerate(shards):
            k = (s + r) % len(names)
            for e in names[k:] + names[:k]:
                key = f"parse-r{r}-{s:02}-{e}"
                if key in done:
                    continue
                while True:
                    wait_until_quiet(gate.note)
                    watch = run["Watch"]()
                    watch.start()
                    load, began = os.getloadavg()[0], time.strftime("%F %T %Z")
                    with tempfile.TemporaryDirectory() as tmp:
                        data = run["passes"]("parse", e, listed, pathlib.Path(tmp))
                    why = watch.stop()
                    if not why:
                        break
                    gate.note("discard", unit=key, why=why)
                done[key] = {"started": began, "ended": time.strftime("%F %T %Z"), "load": [load, os.getloadavg()[0]], "data": data}
                with gzip.open(here / "out/race.part", "wt", compresslevel=1) as f:
                    json.dump({"details": details, "units": done}, f, separators=(",", ":"))
                os.replace(here / "out/race.part", dest)
                print(key, flush=True)
    gate.note("complete")


main()
