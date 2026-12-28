"""Makes the benchmark's inputs from the fetched pages: a UTF-8 copy of each, and each HTTP charset.

Usage: python3 -I bench/cc/prepare.py
"""
import json, os, pathlib, re, subprocess

here = pathlib.Path(__file__).resolve().parent
lists = pathlib.Path(os.environ.get("LISTS", here))
CC = pathlib.Path(os.environ.get("FIBRIN_BENCH_DIR", pathlib.Path.home() / ".cache/fibrin-cc"))
rows = [json.loads(s) for s in (lists / "manifest.jsonl").read_text().splitlines()]
charsets = {}
for r in rows:
    m = re.search(r"""charset\s*=\s*["']?([A-Za-z0-9_:.+-]+)""", r["content_type"], re.I)
    charsets[r["id"]] = m.group(1) if m else ""
(CC / "data/charsets.json").write_text(json.dumps(charsets))
subprocess.run([str(CC / "bin/rust"), "prep", str(lists / "manifest.jsonl"), str(CC / "data/raw"),
                str(CC / "data/utf8"), str(lists / "encodings.jsonl")], check=True)
print(f"{len(rows)} pages prepared")
