import ctypes, json, os, pathlib, subprocess, sys, time

here = pathlib.Path(__file__).resolve().parent
home = pathlib.Path.home()
B = here.parent / "bin"
NODE = "/opt/homebrew/opt/node/bin/node"
DRIVER = str(home / ".cache/fibrin-cc/build/node/driver.mjs")
RUST = str(home / ".cache/fibrin-cc/bin/rust")
ENGINES = {
    "aloha": [str(B / "aloha-030")],
    "lexbor-reuse": [str(B / "lexbor-reuse")],
    "scraper": [RUST, "scraper"],
    "html5ever": [RUST, "html5ever"],
    "parse5": [NODE, DRIVER, "parse5"],
    "cheerio": [NODE, DRIVER, "cheerio"],
}
lib = ctypes.CDLL("/usr/lib/libproc.dylib", use_errno=True)


class ThreadInfo(ctypes.Structure):
    _fields_ = [("user", ctypes.c_uint64), ("system", ctypes.c_uint64), ("rest", ctypes.c_int32 * 8),
                ("name", ctypes.c_char * 64)]


def threads(pid):
    handles = (ctypes.c_uint64 * 256)()
    n = lib.proc_pidinfo(pid, 6, ctypes.c_uint64(0), handles, ctypes.sizeof(handles)) // 8
    out = {}
    for h in handles[:max(n, 0)]:
        info = ThreadInfo()
        if lib.proc_pidinfo(pid, 5, ctypes.c_uint64(h), ctypes.byref(info), ctypes.sizeof(info)) == ctypes.sizeof(info):
            out[h] = ((info.user + info.system) / 1e9, info.name.decode(errors="replace"))
    return out


def measure(cmd, listing, pages):
    p = subprocess.Popen([*cmd, "parse", str(listing), "1", "3"], stdout=subprocess.PIPE)
    lines, most, start, end, parsed = 0, 0, None, None, []
    for raw in p.stdout:
        lines += 1
        tag, _, ns = raw.split()
        if tag == b"t":
            parsed.append(int(ns))
        if lines == pages or lines == 4 * pages - 20:
            snap = (time.perf_counter(), threads(p.pid))
            if lines == pages:
                start = snap
            else:
                end = snap
        if lines % 100 == 0:
            most = max(most, len(threads(p.pid)))
    assert p.wait() == 0 and lines == 4 * pages
    wall = end[0] - start[0]
    spent = {h: v[0] - start[1].get(h, (0, ""))[0] for h, v in end[1].items()}
    main = max(spent, key=spent.get)
    helpers = sum(v for h, v in spent.items() if h != main)
    return {"threads": most, "wall_s": wall, "main_cpu_s": spent[main], "other_cpu_s": helpers,
            "cpu_over_wall": (spent[main] + helpers) / wall, "timed_parse_s": sum(parsed) / 1e9,
            "busy_other_threads": sorted((round(v, 3), end[1][h][1]) for h, v in spent.items() if h != main and v > 0.001),
            "load": os.getloadavg()[0]}


def main():
    ids = [json.loads(s)["id"] for s in (here / "h/bench/cc/manifest.jsonl").read_text().splitlines()]
    chosen = [i for s in (0, 4, 8, 12) for i in ids[s * 250:(s + 1) * 250]]
    listing = here / "out/threads-list"
    listing.write_text("".join(f"{home}/.cache/fibrin-cc/data/utf8/{i}.html\n" for i in chosen))
    result = {}
    for r in range(3):
        for name, cmd in ENGINES.items():
            while True:
                while not (11 <= time.localtime().tm_min < 53 and os.getloadavg()[0] < 6):
                    time.sleep(30)
                before = os.getloadavg()[0]
                got = measure(cmd, listing, len(chosen))
                if max(before, got["load"]) <= 8:
                    break
                print("discarded", name, before, got["load"], flush=True)
            got["started_load"] = before
            result.setdefault(name, []).append(got)
            print(r, name, json.dumps(result[name][-1]), flush=True)
    (here / "out/threads.json").write_text(json.dumps(result))


main()
