"""Python engines. argv: ENGINE FILE SPEC. See PROTOCOL.md."""
import sys, time

engine, path, spec = sys.argv[1:4]
data = open(path, "rb").read()

if engine == "selectolax":
    from selectolax.lexbor import LexborHTMLParser

    def parse():
        return LexborHTMLParser(data)

    def count(d):
        return len(d.css("*"))
elif engine == "lxml":
    from lxml import etree, html

    parser = html.HTMLParser(encoding="utf-8")

    def parse():
        return html.document_fromstring(data, parser=parser)

    def count(d):
        return sum(1 for _ in d.iter(etree.Element))
else:
    from bs4 import BeautifulSoup

    builder = {"bs4-htmlparser": "html.parser", "bs4-lxml": "lxml"}[engine]

    def parse():
        return BeautifulSoup(data.decode("utf-8", "replace"), builder)

    def count(d):
        return len(d.find_all(True))

if spec == "count":
    print(count(parse()))
    sys.exit()
warm_ms, warm_n, timed_ms, timed_n = map(int, spec.split(","))
out = []
keep = None
now = time.perf_counter_ns
for tag, ms, n in (("w", warm_ms, warm_n), ("t", timed_ms, timed_n)):
    begin, i = now(), 0
    while i < n or now() - begin < ms * 1_000_000:
        start = now()
        keep = parse()
        keep = None
        out.append(f"{tag} {now() - start}")
        i += 1
print("\n".join(out))
