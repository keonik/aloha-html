import gzip, json, statistics as st, sys
med = st.median
def load(path):
    d = json.load(gzip.open(path)); per = {}; rounds = {}
    for k, v in d["units"].items():
        _, r, s, e = k.split("-", 3)
        assert not v["data"]["failed"], k
        for p, row in v["data"]["pages"].items():
            per.setdefault(e, {}).setdefault(p, []).extend(row["t"])
            rounds.setdefault(e, [{}, {}, {}])[int(r[1:])][p] = med(row["t"])
    for e, x in per.items():
        assert len(x) == 4000 and all(len(t) == 9 for t in x.values()), e
    ms = {e: sum(map(med, x.values())) / 1e6 for e, x in per.items()}
    rms = {e: [sum(y.values()) / 1e6 for y in rounds[e]] for e in per}
    return d, ms, rms
old, oms, _ = load("out/race.json.gz") if False else (None, None, None)
o = json.load(gzip.open("out/race.json.gz"))
def totals(d, names):
    per = {}
    for k, v in d["units"].items():
        e = k.split("-", 3)[3]
        if e not in names: continue
        for p, row in v["data"]["pages"].items():
            per.setdefault(e, {}).setdefault(p, []).extend(row["t"])
    return {e: sum(map(med, x.values())) / 1e6 for e, x in per.items()}
oms = totals(o, {"aloha", "lexbor", "lexbor-lto", "lexbor-reuse", "scraper", "html5ever", "parse5"})
d, ms, rms = load("out/cheerio.json.gz")
total = d["details"]["corpus_bytes"]
assert total == o["details"]["corpus_bytes"]
u = d["units"].values(); loads = [x for v in u for x in v["load"]]
print(f"{len(d['units'])} units, {min(v['started'] for v in u)} to {max(v['ended'] for v in u)}, load {min(loads):.1f} to {max(loads):.1f}, median {med(loads):.1f}; units starting at 8 or more: {sum(v['load'][0] > 8 for v in u)}")
print("controls (new / 29 Dec)")
for e in ("aloha", "lexbor-reuse", "parse5"):
    print(f"  {e}: {ms[e]:.1f} ms (rounds {min(rms[e]):.1f}-{max(rms[e]):.1f}) vs {oms[e]:.1f}: {100*(ms[e]/oms[e]-1):+.2f}%")
print(f"  cheerio: {ms['cheerio']:.1f} ms (rounds {min(rms['cheerio']):.1f}-{max(rms['cheerio']):.1f}), {total/ms['cheerio']/1e3:.1f} MB/s, {ms['cheerio']/ms['parse5']:.3f}x parse5")
def table(label, m):
    print(label)
    for e, t in sorted(m.items(), key=lambda kv: kv[1]):
        line = f"  {e:13} {t:9.1f} ms {total/t/1e3:7.1f} MB/s"
        if t > m["lexbor-reuse"]: line += f"  {100*m['lexbor-reuse']/t:5.1f}% done when lexbor-reuse finishes"
        print(line)
table("new session", ms)
table("29 Dec + new cheerio", oms | {"cheerio": ms["cheerio"]})
T = json.load(open("out/threads.json"))
print("threads, 3 runs of 1,000 pages: threads | helper CPU / wall | process CPU / wall")
for e, r in T.items():
    print(f"  {e:13} {max(x['threads'] for x in r)} | {min(x['other_cpu_s']/x['wall_s'] for x in r):.3f}-{max(x['other_cpu_s']/x['wall_s'] for x in r):.3f} | {min(x['cpu_over_wall'] for x in r):.3f}-{max(x['cpu_over_wall'] for x in r):.3f}; load {min(x['started_load'] for x in r):.1f}-{max(x['load'] for x in r):.1f}")
