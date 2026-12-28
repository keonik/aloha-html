"""Compares the trees Fibrin, html5ever and parse5 build, for the pages of one shard.

Usage: python3 -I bench/cc/diff.py LIST OUT.json

A page matches a reference when the two html5lib-format dumps are the same bytes. A crash or a
timeout on either side is a mismatch. A mismatch is explained first by rerunning Fibrin with its two
limits off and with processing instructions read as comments; what is left is named after the node at
the first differing line.
"""
import json, os, pathlib, re, subprocess, sys

CC = pathlib.Path(os.environ.get("FIBRIN_BENCH_DIR", pathlib.Path.home() / ".cache/fibrin-cc"))
FIBRIN = [str(CC / "bin/fibrin"), "dump"]
REFS = {
    "html5ever": [str(CC / "bin/rust"), "html5ever", "dump"],
    "parse5": ["/opt/homebrew/opt/node/bin/node", str(CC / "build/node/driver.mjs"), "parse5", "dump"],
}
EXPLAIN = [("nolimits", "Fibrin's depth and formatting limits"),
           ("nopi", "processing instructions (current standard)"),
           ("nolimits-nopi", "limits and processing instructions together")]


def dump(cmd):
    try:
        p = subprocess.run(cmd, capture_output=True, timeout=120)
    except subprocess.TimeoutExpired:
        return None, "timeout"
    if p.returncode:
        return None, f"exit {p.returncode}: {p.stderr.decode(errors='replace').strip()[:200]}"
    return p.stdout, None


def first_difference(a, b):
    """(kind, excerpt) at the first line where the dumps differ."""
    x, y = a.decode(errors="replace").split("\n"), b.decode(errors="replace").split("\n")
    i = next((i for i, (p, q) in enumerate(zip(x, y)) if p != q), min(len(x), len(y)))
    # a text or comment may span lines: find the line that opens the node
    at = min(i, len(x) - 1)
    while at > 0 and not x[at].startswith("| "):
        at -= 1
    depth = lambda s: (len(s[2:]) - len(s[2:].lstrip(" "))) // 2
    path, d = [], depth(x[at])
    for line in reversed(x[:at]):
        if line.startswith("| ") and depth(line) < d and re.match(r"\| +<[^!?]", line):
            path.append(line.strip("| ").strip("<>"))
            d = depth(line)

    def node(lines):
        if i >= len(lines):
            return "end"
        line = lines[i]
        if not line.startswith("| "):
            line = lines[at] if at < len(lines) else line
        body = line[2:].lstrip(" ")
        if body.startswith("<!-- "):
            return "comment"
        if body.startswith("<!DOCTYPE"):
            return "doctype"
        if body.startswith("<?"):
            return "processing instruction"
        if body.startswith("<"):
            return "element"
        if body.startswith('"'):
            return "text"
        return "content" if body == "content" else "attribute"

    one, two = node(x), node(y)
    if "select" in path or "selectedcontent" in path:
        kind = "inside <select>"
    elif one == two == "element":
        kind = "element name or position"
    elif one == two:
        kind = f"{one} differs"
    else:
        kind = "tree structure (" + " / ".join(sorted([one, two])) + ")"
    cut = lambda lines: "\n".join(s[:100] for s in lines[max(0, i - 3): i + 3])
    return kind, {"line": i + 1, "in": list(reversed(path))[-6:], "fibrin": cut(x), "reference": cut(y)}


def main():
    listing, out = sys.argv[1:3]
    charsets = json.loads((CC / "data/charsets.json").read_text())
    rows = []
    for page in pathlib.Path(listing).read_text().splitlines():
        page = pathlib.Path(page)
        ours, error = dump([*FIBRIN, str(page)])
        refs = {name: dump([*cmd, str(page)]) for name, cmd in REFS.items()}
        row = {"id": page.stem, "errors": {}, "against": {}}
        if error:
            row["errors"]["fibrin"] = error
        for name, (tree, err) in refs.items():
            if err:
                row["errors"][name] = err
        row["references_agree"] = refs["html5ever"][0] is not None and refs["html5ever"][0] == refs["parse5"][0]
        variants = {}
        for name, (tree, err) in refs.items():
            if ours is not None and ours == tree:
                row["against"][name] = {"match": True}
                continue
            if ours is None or tree is None:
                who = "Fibrin" if ours is None else name
                row["against"][name] = {"match": False, "kind": f"{who} crashed or timed out"}
                continue
            for variant, why in EXPLAIN:
                if variant not in variants:
                    variants[variant] = dump([*FIBRIN, str(page), variant])[0]
                if variants[variant] == tree:
                    row["against"][name] = {"match": False, "kind": why}
                    break
            else:
                # with the known causes removed, so the kind names what is left
                kind, example = first_difference(variants["nolimits-nopi"] or ours, tree)
                row["against"][name] = {"match": False, "kind": kind, "example": example}
        # Fibrin given the original bytes and the HTTP charset, as a caller would have them
        raw, err = dump([*FIBRIN, str(CC / "data/raw" / page.name), "raw:" + charsets[page.stem]])
        row["raw_bytes_same_tree"] = raw is not None and raw == ours
        rows.append(row)
    pathlib.Path(out).write_text(json.dumps(rows))


main()
