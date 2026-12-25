#!/usr/bin/env python3
"""Regenerates names.blood and entity_table.blood. Run from the repo root."""
import json

HTML = """html head body title base basefont bgsound link meta style script noscript template
address article aside blockquote center details dialog dir div dl fieldset figcaption figure footer header
hgroup main menu nav ol p search section summary ul h1 h2 h3 h4 h5 h6 pre listing form li dd dt plaintext
button a b big code em font i s small strike strong tt u nobr applet marquee object table br area embed img
keygen wbr input param source track hr image textarea xmp iframe noembed noframes select option optgroup rb rtc rp rt
ruby math svg caption col colgroup frame frameset tbody td tfoot th thead tr span label sup sub var abbr cite
q time data mark kbd samp dfn bdi bdo ins del picture video audio canvas map slot output progress meter
legend datalist selectedcontent acronym sarcasm""".split()
MATH = "mi mo mn ms mtext annotation-xml mglyph malignmark semantics mrow".split()
SVG_CASE = """altGlyph altGlyphDef altGlyphItem animateColor animateMotion animateTransform clipPath feBlend
feColorMatrix feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting feDisplacementMap
feDistantLight feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR feGaussianBlur feImage feMerge
feMergeNode feMorphology feOffset fePointLight feSpecularLighting feSpotLight feTile feTurbulence
foreignObject glyphRef linearGradient radialGradient textPath""".split()
SVG = "g path rect circle ellipse line polyline polygon text tspan use defs symbol desc stop marker mask pattern filter".split()
ATTR_CASE = """definitionURL attributeName attributeType baseFrequency baseProfile calcMode clipPathUnits
diffuseConstant edgeMode filterUnits glyphRef gradientTransform gradientUnits kernelMatrix kernelUnitLength
keyPoints keySplines keyTimes lengthAdjust limitingConeAngle markerHeight markerUnits markerWidth
maskContentUnits maskUnits numOctaves pathLength patternContentUnits patternTransform patternUnits pointsAtX
pointsAtY pointsAtZ preserveAlpha preserveAspectRatio primitiveUnits refX refY repeatCount repeatDur
requiredExtensions requiredFeatures specularConstant specularExponent spreadMethod startOffset stdDeviation
stitchTiles surfaceScale systemLanguage tableValues targetX targetY textLength viewBox viewTarget
xChannelSelector yChannelSelector zoomAndPan""".split()
FOREIGN = "xlink:actuate xlink:arcrole xlink:href xlink:role xlink:show xlink:title xlink:type xml:lang xml:space xmlns xmlns:xlink".split()
ATTRS = """id class name type value href src alt rel content charset width height for action method
encoding color face size hidden http-equiv lang data-id role tabindex placeholder checked disabled selected
target srcset sizes loading async defer integrity crossorigin property itemprop colspan rowspan scope
align valign border cellpadding cellspacing bgcolor d fill stroke shadowrootmode aria-label aria-hidden""".split()

def uniq(xs):
    out, seen = [], set()
    for x in xs:
        if x not in seen:
            seen.add(x); out.append(x)
    return out

names = uniq(HTML + MATH + SVG_CASE + [n.lower() for n in SVG_CASE] + SVG + ATTR_CASE +
             [n.lower() for n in ATTR_CASE] + FOREIGN + ATTRS)

SPECIAL = set("""address applet area article aside base basefont bgsound blockquote body br button caption
center col colgroup dd details dir div dl dt embed fieldset figcaption figure footer form frame frameset
h1 h2 h3 h4 h5 h6 head header hgroup hr html iframe img input keygen li link listing main marquee menu meta
nav noembed noframes noscript object ol p param plaintext pre script search section select source style
summary table tbody td template textarea tfoot th thead title tr track ul wbr xmp""".split())
FORMATTING = set("a b big code em font i nobr s small strike strong tt u".split())
SCOPE = set("applet caption html table td th marquee object select template".split())
IMPLIED = set("dd dt li optgroup option p rb rp rt rtc".split())
THOROUGH = IMPLIED | set("caption colgroup tbody td tfoot th thead tr".split())
VOID = set("area base basefont bgsound br col embed frame hr img input keygen link meta param source track wbr".split())
RAW = set("style script xmp iframe noembed noframes plaintext".split())
HEADING = set("h1 h2 h3 h4 h5 h6".split())
BREAKOUT = set("""b big blockquote body br center code dd div dl dt em embed h1 h2 h3 h4 h5 h6 head hr i img
li listing menu meta nobr ol p pre ruby s small span strong strike sub sup table tt u ul var""".split())
SETS = [SPECIAL, FORMATTING, SCOPE, IMPLIED, THOROUGH, VOID, RAW, HEADING, BREAKOUT]

def const_name(n):
    out = "N_"
    for i, c in enumerate(n):
        if c.isupper():
            out += "_" + c
        elif c in "-:":
            out += "__"
        else:
            out += c.upper()
    return out

def key(n):
    h = 0xcbf29ce484222325
    for c in n.encode():
        h = ((h ^ c) * 0x100000001b3) & (2**64 - 1)
    return h

BITS = 14
import random
rng = random.Random(1)
assert len({key(n) for n in names}) == len(names), "key collision"
while True:
    mul = rng.getrandbits(64) | 1
    slots = {((key(n) * mul) & (2**64 - 1)) >> (64 - BITS) for n in names}
    if len(slots) == len(names):
        break
table = [0] * (1 << BITS)
for i, n in enumerate(names):
    table[((key(n) * mul) & (2**64 - 1)) >> (64 - BITS)] = i + 1

def arr(name, ty, xs, per=16):
    lines = [f"priv const {name}: [{ty}; {len(xs)}] = ["]
    for i in range(0, len(xs), per):
        lines.append("    " + " ".join(f"{x}," for x in xs[i:i+per]))
    lines.append("]")
    return "\n".join(lines) + "\n"

out = ["// Generated by tools/gen.py. Do not edit.", "namespace marrow", ""]
for i, n in enumerate(names):
    out.append(f"priv const {const_name(n)}: u32 = {i+1}")
assert len({const_name(n) for n in names}) == len(names)
out.append("")
out.append(f"priv const KNOWN_COUNT: u32 = {len(names)}")
out.append(f"priv const HASH_MUL: u64 = {mul}")
out.append(f"priv const HASH_SHIFT: u32 = {64 - BITS}")
out.append(arr("KNOWN_NAMES", "str", [f'"{n}"' for n in [""] + names], 8))
flags = [0] + [sum(1 << b for b, s in enumerate(SETS) if n in s) for n in names]
out.append(arr("KNOWN_FLAGS", "u16", flags))
out.append(arr("KNOWN_SLOTS", "u16", table))
classes = [1 if c in b" \n\t\x0c\r/>" else 2 if c == 0 or 65 <= c <= 90 else 4 if c == 61 else 0 for c in range(256)]
out.append(arr("BYTE_CLASS", "u8", classes, 32))
open("names.blood", "w").write("\n".join(out))

ents = json.load(open("tools/data/entities.json"))
items = sorted((k[1:].encode(), v["codepoints"]) for k, v in ents.items())
blob, offs, cps = b"", [0], []
for name, c in items:
    blob += name
    offs.append(len(blob))
    cps.append(c[0]); cps.append(c[1] if len(c) > 1 else 0)
# first-byte index: items are sorted, so each first byte is one contiguous range
first = []
for c in range(128):
    first.append(sum(1 for n, _ in items if n[0] < c))
first.append(len(items))
e = ["// Generated by tools/gen.py from the WHATWG entities.json. Do not edit.", "namespace marrow", ""]
e.append(f'priv const ENTITY_NAMES: str = "{blob.decode()}"')
e.append(arr("ENTITY_OFFSETS", "u16", offs))
e.append(arr("ENTITY_CODEPOINTS", "u32", cps))
e.append(arr("ENTITY_FIRST", "u16", first))
open("entity_table.blood", "w").write("\n".join(e))
print(len(names), "names,", len(items), "entities, blob", len(blob))
