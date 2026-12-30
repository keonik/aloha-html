"""Scores each tree parser on html5lib-tests tree construction. See README.md. argv: OUT.json"""
import collections, json, os, pathlib, re, subprocess, sys, tempfile

here = pathlib.Path(__file__).resolve().parent
repo = here.parents[2]
sys.path.insert(0, str(here.parent))
from run import W, B, NODE, JAVA, RUBY


def cases():
    for f in sorted((repo / "tests/tree-construction").rglob("*.dat")):
        text = f.read_text(encoding="utf-8", errors="surrogateescape")
        for block in re.split(r"\n\n(?=#data\n)", text):
            if not block.startswith("#data\n"):
                continue
            head, _, tree = block.partition("\n#document\n")
            if not tree or "\n#document-fragment" in head or "\n#script-on" in head:
                continue
            data = head[len("#data\n"):].split("\n#errors")[0]
            yield f"{f.name}", data.encode("utf-8", "surrogateescape"), tree.rstrip("\n")


def loosen(dump):
    """Drop what some APIs cannot express: doctypes, namespace prefixes, template `content`; join text."""
    entries = []
    for line in dump.split("\n"):
        if line.startswith("| "):
            entries.append(line)
        elif entries:
            entries[-1] += "\n" + line
    out = []
    for entry in entries:
        body = entry[2:].lstrip(" ")
        depth = len(entry) - 2 - len(body)
        if body.startswith("<!DOCTYPE") or body.startswith("<!doctype") or body == "content":
            continue
        body = re.sub(r"^<(svg|math) ", "<", body)
        body = re.sub(r'^(xlink|xml|xmlns) (\S+=")', r"\2", body)
        out.append((depth, body))
    stack, shaped = [], []
    for depth, body in out:
        while stack and stack[-1] >= depth:
            stack.pop()
        level = len(stack)
        stack.append(depth)
        if shaped and body.startswith('"') and shaped[-1][1].startswith('"') and shaped[-1][0] == level:
            shaped[-1] = (level, shaped[-1][1][:-1] + body[1:])
        else:
            shaped.append((level, body))
    return shaped


def build(tmp):
    subprocess.run(["clang", "-O2", "-I", str(here), "-I", str(W / "lexbor-src/source"), str(here / "lexbor.c"),
                    str(W / "lexbor-build/liblexbor_static.a"), "-o", f"{tmp}/lexbor"], check=True)
    subprocess.run(["clang", "-O2", "-I", str(here), "-I", str(W / "gumbo-src/src"), str(here / "gumbo.c"),
                    *map(str, (W / "gumbo-src/src").glob("*.c")), "-o", f"{tmp}/gumbo"], check=True)
    subprocess.run(["cargo", "+1.100.1", "build", "--release", "-q", "--manifest-path", str(here / "rust/Cargo.toml"),
                    "--target-dir", f"{W}/rust-conform"], check=True, env={**os.environ, "CARGO_HOME": str(W / "cargo")})
    subprocess.run(["go", "build", "-mod=mod", "-o", f"{tmp}/go", "."], cwd=here / "go", check=True,
                   env={**os.environ, "GOPATH": str(W / "gopath"), "GOFLAGS": "-modcacherw"})
    subprocess.run([JAVA + "c", "-cp", f"{W}/java/jsoup-1.24.1.jar", "-d", f"{tmp}/classes", str(here / "java/Dump.java")], check=True)
    subprocess.run(["blood", "build", "mbench.main", "-o", f"{tmp}/fibrin"], cwd=repo, check=True, capture_output=True)
    for f in ("dump.mjs",):
        (W / "node" / f).write_bytes((here / f).read_bytes())


def main():
    all_cases = list(cases())
    with tempfile.TemporaryDirectory() as tmp:
        build(tmp)
        d = pathlib.Path(tmp) / "cases"
        d.mkdir()
        for i, (_, data, _) in enumerate(all_cases):
            (d / f"{i}.html").write_bytes(data)
        rust = str(W / "rust-conform/release/wide")
        py = [str(W / "py/venv/bin/python"), "-I", str(here / "dump.py")]
        engines = {"fibrin": [f"{tmp}/fibrin", "trees", "-"], "lexbor": [f"{tmp}/lexbor"], "gumbo": [f"{tmp}/gumbo"], "html5ever": [rust, "html5ever"], "tl": [rust, "tl"],
                   "go": [f"{tmp}/go"], "jsoup": [JAVA, "-cp", f"{W}/java/jsoup-1.24.1.jar:{tmp}/classes", "Dump"],
                   "nokogiri": [RUBY, str(here / "dump.rb"), "nokogiri"]}
        for e in ("selectolax", "lxml", "bs4-htmlparser", "bs4-lxml"):
            engines[e] = [*py, e]
        for e in ("parse5", "cheerio", "jsdom", "htmlparser2", "node-html-parser", "happy-dom"):
            engines[e] = [NODE, str(W / "node/dump.mjs"), e]
        result = {"cases": len(all_cases), "engines": {}}
        for e, argv in engines.items():
            p = subprocess.run([*argv, str(d)], capture_output=True, timeout=600)
            got = p.stdout.decode("utf-8", "replace").split("\x01\x02NEXT\x02\x01")
            if p.returncode or len(got) != len(all_cases):
                result["engines"][e] = {"error": f"exit {p.returncode}, {len(got)} dumps: {p.stderr[-500:].decode(errors='replace')}"}
            else:
                want = [w.encode("utf-8", "surrogateescape").decode("utf-8", "replace") for _, _, w in all_cases]
                strict = [g.rstrip("\n") == w for g, w in zip(got, want)]
                lenient = [s or loosen(g) == loosen(w) for s, g, w in zip(strict, got, want)]
                new = [name == "processing-instructions.dat" for name, _, _ in all_cases]
                result["engines"][e] = {"strict": sum(strict), "lenient": sum(lenient),
                                        "lenient_without_pi": sum(ok for ok, pi in zip(lenient, new) if not pi),
                                        "cases_without_pi": new.count(False),
                                        "failed_by_file": dict(collections.Counter(all_cases[i][0] for i, ok in enumerate(lenient) if not ok)),
                                        "first_failures": [[all_cases[i][0], all_cases[i][1].decode(errors="replace"), got[i][:400]]
                                                           for i, ok in enumerate(lenient) if not ok][:5]}
            print(e, {k: v for k, v in result["engines"][e].items() if k not in ("first_failures", "failed_by_file")}, flush=True)
    pathlib.Path(sys.argv[1]).write_text(json.dumps(result, indent=1))


if __name__ == "__main__":
    main()
