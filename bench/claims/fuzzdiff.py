"""Random markup through aloha-html, html5ever and parse5; keeps inputs where aloha-html differs from both.

Usage: python3 -I bench/claims/fuzzdiff.py ROUNDS SEED OUT.json

The same pieces as `conform fuzz`, less `<?` and `select`, where the references are known to lag the
standard. Each kept input is shrunk, and only one is kept per shrunk form.
"""
import json, os, pathlib, random, subprocess, sys, tempfile

FORM = [] if os.environ.get("NO_FORM") else ["form"]
CC = pathlib.Path(os.environ.get("ALOHA_BENCH_DIR", pathlib.Path.home() / ".cache/aloha-cc"))
ALOHA = os.environ.get("ALOHA", str(CC / "bin/aloha"))
CMDS = {
    "aloha": [ALOHA, "dump"],
    "html5ever": [str(CC / "bin/rust"), "html5ever", "dump"],
    "parse5": ["/opt/homebrew/opt/node/bin/node", str(CC / "build/node/driver.mjs"), "parse5", "dump"],
}
TAGS = """p div table tr td caption colgroup option template svg math mi desc foreignObject script
style textarea title plaintext noscript frameset frame body head html li ul h1 nobr font button
marquee br img input pre b a i table tbody th dd dt optgroup ruby rt object applet hr image
annotation-xml mglyph malignmark center listing iframe noembed xmp keygen menu summary details""".split() + FORM
PIECES = ["<", ">", "/", "!", "-", "=", '"', "'", " ", "\n", "\r", "&", "#", ";", "x", "a", "<!--", "-->",
          "<![CDATA[", "]]>", "<!DOCTYPE ", "PUBLIC", "SYSTEM", "</", "/>", "&amp", "&lt;", "&#x", "&notin",
          " class=", " id=", " color=1", " encoding=text/html ", " type=hidden ", "é", "\0", "xlink:href",
          " definitionurl=1 ", " viewbox=2 "]


def make(rng):
    out = []
    for _ in range(1 + rng.randrange(60)):
        if rng.random() < 0.55:
            out.append(rng.choice(["<", "<", "</"]) + rng.choice(TAGS) + ">")
        else:
            out.append(rng.choice(PIECES))
    return out


def dump(name, scratch):
    p = subprocess.run([*CMDS[name], str(scratch)], capture_output=True, timeout=60)
    return p.stdout if p.returncode == 0 else f"exit {p.returncode}".encode()


def differs(pieces, scratch):
    scratch.write_text("".join(pieces))
    ours = dump("aloha", scratch)
    return ours != dump("html5ever", scratch) and ours != dump("parse5", scratch)


def shrink(pieces, scratch):
    i = 0
    while i < len(pieces):
        rest = pieces[:i] + pieces[i + 1:]
        if differs(rest, scratch):
            pieces, i = rest, 0
        else:
            i += 1
    return pieces


def main():
    rounds, seed, out = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
    rng, found, raw = random.Random(seed), {}, 0
    with tempfile.TemporaryDirectory() as tmp:
        scratch = pathlib.Path(tmp) / "case.html"
        for n in range(rounds):
            pieces = make(rng)
            if not differs(pieces, scratch):
                continue
            raw += 1
            if len(found) >= 40:
                continue
            small = "".join(shrink(pieces, scratch))
            if small not in found:
                scratch.write_text(small)
                found[small] = {k: dump(k, scratch).decode(errors="replace") for k in CMDS}
                print(n, repr(small), flush=True)
    pathlib.Path(out).write_text(json.dumps({"rounds": rounds, "seed": seed, "differing": raw, "cases": found}, indent=1) + "\n")
    print("rounds", rounds, "differing", raw, "distinct", len(found))


main()
