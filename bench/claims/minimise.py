"""Shrinks every Common Crawl page whose trees differ to a small input that still differs.

Usage: python3 -I bench/claims/minimise.py OUT.json PAGE...

PAGE is a four-digit corpus index. Drivers and pages are the ones bench/cc built and prepared, under
$FIBRIN_BENCH_DIR (~/.cache/fibrin-cc). A cut is kept when Fibrin's tree and the reference's still differ in the
same way, as bench/cc/diff.py names it.
"""
import concurrent.futures, json, os, pathlib, re, subprocess, sys, tempfile

here = pathlib.Path(__file__).resolve().parent
CC = pathlib.Path(os.environ.get("FIBRIN_BENCH_DIR", pathlib.Path.home() / ".cache/fibrin-cc"))
FIBRIN = os.environ.get("FIBRIN", str(CC / "bin/fibrin"))
REFS = {
    "html5ever": [str(CC / "bin/rust"), "html5ever", "dump"],
    "parse5": ["/opt/homebrew/opt/node/bin/node", str(CC / "build/node/driver.mjs"), "parse5", "dump"],
}
sys.argv, argv = [sys.argv[0], os.devnull, os.devnull], sys.argv
source = (here.parent / "cc/diff.py").read_text().removesuffix("main()\n")
diff = {"__name__": "diff"}
exec(compile(source, "diff.py", "exec"), diff)


def signature(data, ref, scratch):
    """How the two trees differ, or None when they are the same."""
    scratch.write_bytes(data)
    ours = diff["dump"]([FIBRIN, "dump", str(scratch)])[0]
    theirs = diff["dump"]([*REFS[ref], str(scratch)])[0]
    if ours is None or theirs is None or ours == theirs:
        return None
    nopi = diff["dump"]([FIBRIN, "dump", str(scratch), "nopi"])[0]
    if nopi == theirs:
        return "processing instruction"
    return diff["first_difference"](nopi, theirs)[0]


def ddmin(units, keeps):
    """The classic delta debugging reduction of a list, to 1-minimality."""
    n = 2
    while len(units) >= 2:
        size = max(1, len(units) // n)
        i, cut = 0, False
        while i < len(units):
            rest = units[:i] + units[i + size:]
            if rest and keeps(rest):
                units, cut = rest, True
            else:
                i += size
        if not cut:
            if size == 1:
                break
            n = min(len(units), n * 2)
        else:
            n = max(2, n - 1)
    return units


def shrink(job):
    page, ref = job
    data = (CC / "data/utf8" / f"{page}.html").read_bytes()
    with tempfile.TemporaryDirectory() as tmp:
        scratch = pathlib.Path(tmp) / "case.html"
        want = signature(data, ref, scratch)
        if want is None:
            return {"page": page, "ref": ref, "signature": None}
        def keeps(units):
            data = b"".join(units)
            # a cut through a character would be a different difference
            return data.decode(errors="ignore").encode() == data and signature(data, ref, scratch) == want
        text = data
        for split in (rb"[^\n]*\n|[^\n]+$", rb"<[^<]*|[^<]+", rb"</?[A-Za-z0-9!?-]*|\s+|[A-Za-z0-9_-]+|[\xc0-\xff][\x80-\xbf]*|.",
                      rb"[\x00-\x7f]|[\xc0-\xff][\x80-\xbf]*|."):
            units = re.findall(split, text, re.S)
            assert b"".join(units) == text
            text = b"".join(ddmin(units, keeps))
        scratch.write_bytes(text)
        trees = {"fibrin": diff["dump"]([FIBRIN, "dump", str(scratch)])[0].decode(errors="replace")}
        for name, cmd in REFS.items():
            trees[name] = diff["dump"]([*cmd, str(scratch)])[0].decode(errors="replace")
    return {"page": page, "ref": ref, "signature": want, "input": text.decode(errors="replace"), "trees": trees}


def main():
    out, pages = argv[1], argv[2:]
    jobs = [(p, r) for p in pages for r in REFS]
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        rows = [r for r in pool.map(shrink, jobs) if r["signature"] is not None]
    pathlib.Path(out).write_text(json.dumps(rows, indent=1, ensure_ascii=False) + "\n")
    for r in rows:
        print(r["page"], r["ref"], r["signature"], repr(r["input"]))


main()
