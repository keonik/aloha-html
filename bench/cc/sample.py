"""Draws the corpus: N captures, uniformly at random, from one Common Crawl crawl.

Usage: python3 -I bench/cc/sample.py DATA_DIR

Population: every record of the crawl's URL index (successful fetches) with status 200 and HTTP
Content-Type text/html. The index is a list of gzip blocks of 3000 lines, listed in cluster.idx. A
draw picks a block and a line number, both uniformly, and is rejected if the line is missing (short
last block), not status 200 or not text/html. So every eligible capture is equally likely. Draws are
with replacement; a capture drawn twice is taken once. The draw order depends only on the seed and on
cluster.idx.

Writes DATA_DIR/draw.jsonl: the first N accepted captures in draw order.
"""
import concurrent.futures, gzip, json, os, pathlib, random, sys, time, urllib.request

CRAWL, SEED, N = os.environ.get("CRAWL", "CC-MAIN-2026-51"), int(os.environ.get("SEED", 20261227)), int(os.environ.get("N", 4000))
BLOCK_LINES = 3000
BASE = "https://data.commoncrawl.org/"
INDEX = f"{BASE}cc-index/collections/{CRAWL}/indexes/"


def get(url, at=None, length=None):
    headers = {"User-Agent": "bench-fetch/1.0"}
    if at is not None:
        headers["Range"] = f"bytes={at}-{at + length - 1}"
    for attempt in range(20):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=90) as r:
                body = r.read()
            if length is None or len(body) == length:
                return body
        except OSError as e:
            print(f"retry {attempt}: {e}", file=sys.stderr, flush=True)
        time.sleep(min(60, 2**attempt))
    raise SystemExit(f"giving up on {url}: every draw is needed, so run again later")


def main():
    data = pathlib.Path(sys.argv[1])
    data.mkdir(parents=True, exist_ok=True)
    idx = data / "cluster.idx"
    if not idx.exists():
        (data / "cluster.tmp").write_bytes(get(INDEX + "cluster.idx"))
        (data / "cluster.tmp").rename(idx)
    blocks = idx.read_text().splitlines()
    rng = random.Random(SEED)

    def draw(i_block_line):
        i, block, line = i_block_line
        _, name, offset, length, _ = blocks[block].split("\t")
        lines = gzip.decompress(get(INDEX + name, int(offset), int(length))).decode().splitlines()
        if line >= len(lines):
            return i, block, line, None
        rec = json.loads(lines[line].split(" ", 2)[2])
        ok = rec.get("status") == "200" and rec.get("mime") == "text/html"
        return i, block, line, rec if ok else None

    cache = data / "draws-cache.jsonl"
    done = {}
    if cache.exists():
        for row in map(json.loads, cache.read_text().splitlines()):
            done[row[0]] = row
    drawn, accepted, seen, i = [], [], set(), 0
    with concurrent.futures.ThreadPoolExecutor(2) as pool, cache.open("a") as log:
        while len(accepted) < N:
            batch = [(j, rng.randrange(len(blocks)), rng.randrange(BLOCK_LINES)) for j in range(i, i + 200)]
            for row in pool.map(draw, [b for b in batch if b[0] not in done]):
                done[row[0]] = list(row)
                log.write(json.dumps(row) + "\n")
            log.flush()
            for j, block, line in batch:
                assert done[j][1:3] == [block, line], "cache is from another seed or index"
                rec = done[j][3]
                if rec and (block, line) not in seen and len(accepted) < N:
                    seen.add((block, line))
                    accepted.append(rec | {"draw": j})
            i += 200
            print(f"{i} draws, {len(accepted)} accepted", flush=True)
    (data / "draw.jsonl").write_text("".join(json.dumps(r) + "\n" for r in accepted))
    meta = {"crawl": CRAWL, "seed": SEED, "n": N, "blocks": len(blocks), "draws": accepted[-1]["draw"] + 1}
    (data / "sample.json").write_text(json.dumps(meta) + "\n")
    print(meta)


main()
