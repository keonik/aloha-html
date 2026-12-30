import concurrent.futures, json, os, pathlib, subprocess, sys

here = pathlib.Path(__file__).resolve().parent
cc = here / "h/bench/cc"
data = pathlib.Path.home() / ".cache/fibrin-cc/data/utf8"
ids = [json.loads(s)["id"] for s in (cc / "manifest.jsonl").read_text().splitlines()]


def shard(s):
    listing, out = here / f"out/list-{s:02}", here / f"out/diff-{s:02}.json"
    listing.write_text("".join(f"{data / i}.html\n" for i in ids[s * 250:(s + 1) * 250]))
    subprocess.run([sys.executable, "-I", str(cc / "diff.py"), str(listing), str(out)], check=True,
                   env=os.environ | {"ALOHA_BENCH_DIR": str(here / "cc")})
    return json.loads(out.read_text())


with concurrent.futures.ThreadPoolExecutor(4) as pool:
    rows = [r for part in pool.map(shard, range(16)) for r in part]
(here / "out/trees.json").write_text(json.dumps(rows))
for ref in ["html5ever", "parse5"]:
    same = sum(r["against"][ref]["match"] for r in rows)
    print(ref, same, len(rows), f"{100 * same / len(rows):.3f}%", [(r["id"], r["against"][ref]["kind"]) for r in rows if not r["against"][ref]["match"]])
print("references agree", sum(r["references_agree"] for r in rows), "errors", [(r["id"], r["errors"]) for r in rows if r["errors"]][:10])
print("raw bytes same tree", sum(r["raw_bytes_same_tree"] for r in rows))
