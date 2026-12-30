"""argv: ENGINE DIR. selectolax, lxml, bs4-htmlparser, bs4-lxml."""
import pathlib, sys

SEP = "\x01\x02NEXT\x02\x01"
engine, root = sys.argv[1], pathlib.Path(sys.argv[2])
NS = {"http://www.w3.org/2000/svg": "svg ", "http://www.w3.org/1998/Math/MathML": "math "}


def line(out, depth, s):
    out.append("| " + "  " * depth + s)


def element(out, depth, prefix, name, attrs):
    line(out, depth, f"<{prefix}{name}>")
    for k, v in sorted(attrs):
        line(out, depth + 1, f'{k}="{v}"')
    if name == "template" and not prefix:
        line(out, depth + 1, "content")
        return depth + 2
    return depth + 1


if engine == "selectolax":
    from selectolax.lexbor import LexborHTMLParser

    def walk(out, n, depth):
        tag = n.tag
        if tag == "-text":
            line(out, depth, f'"{n.text_content}"')
        elif tag == "-comment":
            line(out, depth, f"<!-- {n.html[4:-3]} -->")
        elif tag.startswith("-") or tag.startswith("!") or tag.startswith("#"):
            line(out, depth, f"<!DOCTYPE {tag}>")
        else:
            inner = element(out, depth, "", tag, [(k, v or "") for k, v in n.attributes.items()])
            if tag == "template":
                for fragment in n.template_fragments():
                    c = fragment.child
                    while c is not None:
                        walk(out, c, inner)
                        c = c.next
            c = n.child
            while c is not None:
                walk(out, c, inner)
                c = c.next

    def dump(data):
        out = []
        n = LexborHTMLParser(data).root
        while n is not None and n.prev is not None:
            n = n.prev
        while n is not None:
            walk(out, n, 0)
            n = n.next
        return out
elif engine == "lxml":
    from lxml import etree, html

    parser = html.HTMLParser(encoding="utf-8")

    def walk(out, n, depth):
        if n.tag is etree.Comment:
            line(out, depth, f"<!-- {n.text or ''} -->")
        elif isinstance(n.tag, str):
            inner = element(out, depth, "", n.tag, n.attrib.items())
            if n.text:
                line(out, inner, f'"{n.text}"')
            for c in n:
                walk(out, c, inner)
        if n.tail:
            line(out, depth, f'"{n.tail}"')

    def dump(data):
        out = []
        top = html.document_fromstring(data, parser=parser)
        dt = top.getroottree().docinfo.doctype
        if dt:
            line(out, 0, dt)
        for c in [*reversed(list(top.itersiblings(preceding=True))), top, *top.itersiblings()]:
            walk(out, c, 0)
        return out
else:
    import warnings
    from bs4 import BeautifulSoup, Comment, Doctype, NavigableString, Tag

    warnings.filterwarnings("ignore")
    builder = {"bs4-htmlparser": "html.parser", "bs4-lxml": "lxml"}[engine]

    def walk(out, n, depth):
        if isinstance(n, Tag):
            attrs = [(k, " ".join(v) if isinstance(v, list) else v) for k, v in n.attrs.items()]
            inner = element(out, depth, "", n.name, attrs)
            for c in n.children:
                walk(out, c, inner)
        elif isinstance(n, Doctype):
            line(out, depth, f"<!DOCTYPE {n}>")
        elif isinstance(n, Comment):
            line(out, depth, f"<!-- {n} -->")
        elif isinstance(n, NavigableString):
            line(out, depth, f'"{n}"')

    def dump(data):
        out = []
        for c in BeautifulSoup(data.decode("utf-8", "replace"), builder).children:
            walk(out, c, 0)
        return out

results = []
for i in range(len(list(root.glob("*.html")))):
    try:
        results.append("\n".join(dump((root / f"{i}.html").read_bytes())))
    except Exception as e:
        results.append(f"ERROR {type(e).__name__}")
sys.stdout.buffer.write(SEP.join(results).encode("utf-8", "replace"))
