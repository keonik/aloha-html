"""Fetches the page bodies, from the draw (to write the manifest) or from the manifest (to rebuild).

Usage: python3 -I bench/cc/fetch.py DATA_DIR

With bench/cc/manifest.jsonl present, every page is read from the WARC range it names and checked
against its sha256. Without it, DATA_DIR/draw.jsonl (sample.py) is fetched and the manifest written.
A body is the HTTP payload exactly as Common Crawl stored it (it undoes transfer and content
encodings), headers removed. Pages go to DATA_DIR/raw/NNNN.html.
"""
import concurrent.futures, gzip, hashlib, json, os, pathlib, sys, time, urllib.request

here = pathlib.Path(__file__).resolve().parent
lists = pathlib.Path(os.environ.get("LISTS", here))
BASE = "https://data.commoncrawl.org/"


def get(url, at, length):
    headers = {"User-Agent": "bench-fetch/1.0", "Range": f"bytes={at}-{at + length - 1}"}
    for attempt in range(20):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=90) as r:
                body = r.read()
            if len(body) == length:
                return body
        except OSError as e:
            print(f"retry {attempt}: {e}", file=sys.stderr, flush=True)
        time.sleep(min(60, 2**attempt))
    raise SystemExit(f"giving up on {url}; run again later")


def record(row):
    """(HTTP headers, body, WARC-Truncated) of one response record."""
    raw = gzip.decompress(get(BASE + row["warc"], row["offset"], row["length"]))
    warc, _, rest = raw.partition(b"\r\n\r\n")
    fields = dict(line.split(b": ", 1) for line in warc.split(b"\r\n")[1:])
    block = rest[: int(fields[b"Content-Length"])]
    http, _, body = block.partition(b"\r\n\r\n")
    truncated = fields.get(b"WARC-Truncated", b"").decode()
    return http, body, truncated


def main():
    data = pathlib.Path(sys.argv[1])
    (data / "raw").mkdir(parents=True, exist_ok=True)
    manifest = lists / "manifest.jsonl"
    rebuild = manifest.exists()
    if rebuild:
        rows = [json.loads(s) for s in manifest.read_text().splitlines()]
    else:
        rows = [
            {"id": f"{i:04}", "url": r["url"], "warc": r["filename"], "offset": int(r["offset"]), "length": int(r["length"])}
            for i, r in enumerate(map(json.loads, (data / "draw.jsonl").read_text().splitlines()))
        ]

    def one(row):
        path = data / "raw" / f"{row['id']}.html"
        side = data / "raw" / f"{row['id']}.json"
        if path.exists() and side.exists():
            return row | json.loads(side.read_text())
        http, body, truncated = record(row)
        types = [s.split(b":", 1)[1].strip() for s in http.split(b"\r\n") if s.lower().startswith(b"content-type:")]
        extra = {
            "sha256": hashlib.sha256(body).hexdigest(),
            "bytes": len(body),
            "content_type": types[-1].decode("latin-1") if types else "",
            "truncated": truncated,
        }
        path.write_bytes(body)
        side.write_text(json.dumps(extra))
        return row | extra

    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        out = []
        for n, row in enumerate(pool.map(one, rows), 1):
            out.append(row)
            if n % 250 == 0:
                print(f"{n}/{len(rows)}", flush=True)
    if rebuild:
        bad = [r["id"] for r, want in zip(out, rows) if hashlib.sha256((data / "raw" / f"{r['id']}.html").read_bytes()).hexdigest() != want["sha256"]]
        if bad:
            raise SystemExit(f"sha256 differs for {bad}")
    else:
        manifest.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in out))
    print(f"{len(out)} pages, {sum(r['bytes'] for r in out) / 1e6:.1f} MB")


main()
