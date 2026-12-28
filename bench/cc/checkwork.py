"""Why do libraries report different workload results on some pages? The test: rerun cheerio with the
contents of every <template> removed (a DOM query does not reach them) and compare with aloha-html.

Usage: python3 -I bench/cc/checkwork.py OUT_DIR > bench/cc/checkwork.json
"""
import gzip, json, os, pathlib, subprocess, sys

CC = pathlib.Path(os.environ.get("ALOHA_BENCH_DIR", pathlib.Path.home() / ".cache/aloha-cc"))
NODE = "/opt/homebrew/opt/node/bin/node"
checks = {}
for path in sorted(pathlib.Path(sys.argv[1]).glob("work-r0-*.json.gz")):
    engine = path.name.split("-")[3].split(".")[0]
    for page, row in json.load(gzip.open(path, "rt"))["data"]["pages"].items():
        checks.setdefault(page, {})[engine] = row["check"]

SCRIPT = """
import { readFileSync } from 'node:fs';
import * as cheerio from 'cheerio';
for (const id of JSON.parse(readFileSync(0, 'utf8'))) {
  const $ = cheerio.load(readFileSync(`%s/${id}.html`, 'utf8'), { scriptingEnabled: false });
  $('template').each((_, t) => { $(t).empty(); });
  const t = (xs) => [xs.length, xs.reduce((n, s) => n + Buffer.byteLength(s), 0)];
  const all = (q, f) => $(q).toArray().map(f);
  console.log(JSON.stringify([id, [
    ...t($('a[href]').toArray().map((e) => $(e).attr('href'))),
    ...t($('table tr').toArray().flatMap((r) => $(r).children('td, th').toArray().map((c) => $(c).text()))),
    ...t([...all('title', (e) => $(e).text()), ...all('meta[property^="og:"]', (e) => $(e).attr('content') ?? ''),
      ...all('h1, h2, h3', (e) => $(e).text()), ...all('img[src]', (e) => $(e).attr('src')),
      ...all('script[type="application/ld+json"]', (e) => $(e).text())]),
  ]]));
}
""" % (CC / "data/utf8")

out = {}
for k, what in enumerate(["links", "tables", "select"]):
    for engine in ["lexbor", "html5ever", "scraper", "go", "parse5", "cheerio"]:
        differ = [p for p, c in checks.items()
                  if c[engine][2 * k] != -1 and c[engine][2 * k: 2 * k + 2] != c["aloha"][2 * k: 2 * k + 2]]
        out.setdefault(what, {})[engine] = differ
pages = sorted({p for w in out.values() for d in w.values() for p in d})
script = CC / "build/node/checkwork.mjs"
script.write_text(SCRIPT)
lines = subprocess.run([NODE, str(script)], input=json.dumps(pages), capture_output=True, text=True, check=True).stdout
stripped = dict(map(json.loads, lines.splitlines()))
summary = {}
for k, what in enumerate(["links", "tables", "select"]):
    with_templates = [p for p, c in checks.items() if c["cheerio"][2 * k: 2 * k + 2] != c["aloha"][2 * k: 2 * k + 2]]
    summary[what] = {
        "pages where each library differs from aloha-html": {e: len(d) for e, d in out[what].items() if d},
        "cheerio differs from aloha-html": len(with_templates),
        "of those, still different with template contents removed":
            [p for p in with_templates if stripped[p][2 * k: 2 * k + 2] != checks[p]["aloha"][2 * k: 2 * k + 2]],
        "differs from aloha-html for a library but not for cheerio":
            {e: sorted(set(d) - set(with_templates)) for e, d in out[what].items() if set(d) - set(with_templates)},
    }
print(json.dumps(summary, indent=1))
