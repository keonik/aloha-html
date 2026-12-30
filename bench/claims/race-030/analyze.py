import gzip, json, pathlib, statistics as st, sys
med = st.median
d = json.load(gzip.open(sys.argv[1]))
u, det = d["units"], d["details"]
size = det["sizes"]; total = sum(size.values())
engines = ["aloha", "aloha-sniff", "lexbor", "lexbor-lto", "lexbor-reuse", "scraper", "html5ever", "parse5"]
samples = {e: {} for e in engines}; rounds = {e: [dict() for _ in range(3)] for e in engines}; failed = {e: {} for e in engines}
for k, v in u.items():
    _, r, s, e = k.split("-", 3)
    failed[e].update(v["data"]["failed"])
    for p, row in v["data"]["pages"].items():
        samples[e].setdefault(p, []).extend(row["t"])
        rounds[e][int(r[1:])][p] = med(row["t"])
for e in engines:
    assert all(len(x) == 9 for x in samples[e].values()) and (e == "aloha-sniff" or (len(samples[e]) == 4000 and not failed[e])), e
    if failed[e]: print("failed", e, failed[e])
per = {e: {p: med(x) for p, x in samples[e].items()} for e in engines}
common = [p for p in size if all(p in per[e] for e in engines)]
hint = sum(per["aloha-sniff"][p] for p in common) / sum(per["aloha"][p] for p in common)
print("sniffing / told UTF-8 on", len(common), "pages:", round(hint, 4))
engines.remove("aloha-sniff"); per.pop("aloha-sniff")
ms = {e: sum(per[e].values()) / 1e6 for e in engines}
rms = {e: [sum(x.values()) / 1e6 for x in rounds[e]] for e in engines}
times = sorted(v["started"] for v in u.values()); ends = sorted(v["ended"] for v in u.values()); load = [x for v in u.values() for x in v["load"]]
print(f"{len(u)} units, {times[0]} to {ends[-1]}, 1-minute load {min(load):.1f} to {max(load):.1f} (median {med(load):.1f}), corpus {total} bytes")
print(det["versions"], det["machine"], det["os"])
mbs = lambda t: total / t / 1e3
print("engine | total ms (round range) | MB/s (range) | aloha time saved % (per round) | multiple (per round) | geo-mean per-page multiple")
for e in engines:
    q = [a / b for a, b in zip(rms[e], rms["aloha"])]
    saved = [100 * (1 - 1 / x) for x in q]
    geo = st.geometric_mean(per[e][p] / per["aloha"][p] for p in size)
    print(f"{e:13} {ms[e]:8.1f} ({min(rms[e]):.1f}-{max(rms[e]):.1f}) | {mbs(ms[e]):6.0f} ({mbs(max(rms[e])):.0f}-{mbs(min(rms[e])):.0f}) | {100*(1-ms['aloha']/ms[e]):5.1f} ({min(saved):.1f}-{max(saved):.1f}) | {ms[e]/ms['aloha']:.2f}x ({min(q):.2f}-{max(q):.2f}) | {'n/a' if geo == 0 else f'{geo:.2f}x'}")
for e in engines[2:]:
    if e == "lexbor-reuse": continue
    r = [per[e][p] / per["aloha"][p] for p in size]
    print(e, "pages under 2x", sum(x < 2 for x in r), "pages aloha slower", sum(x < 1 for x in r), "min", round(min(r), 2))
