"""Put Fibrin behind lexbor's parsing entry points in a copy of the source."""
import shutil
import sys

root, here = sys.argv[1], sys.argv[2]
shutil.copy(f"{here}/fibrin_parser.c", f"{root}/source/lexbor/html/fibrin_parser.inc")


def edit(path, old, new):
    path = root + path
    source = open(path).read()
    assert source.count(old) == 1, (path, old, source.count(old))
    open(path, "w").write(source.replace(old, new))


parser = "/source/lexbor/html/parser.c"
for name in ("lxb_html_parse_chunk_process", "lxb_html_parse_chunk_end",
             "lxb_html_parse_fragment_chunk_process", "lxb_html_parse_fragment_chunk_end"):
    edit(parser, f"\n{name}(lxb_html_parser_t *parser", f"\n{name}__orig(lxb_html_parser_t *parser")
source = open(root + parser).read()
source += """
#include <stdio.h>
#include "fibrin_parser.inc"
"""
open(root + parser, "w").write(source)

header = "/source/lexbor/html/parser.h"
edit(header, "    size_t                  ref_count;\n}\nlxb_html_parser_t;",
     "    size_t                  ref_count;\n    void                    *fibrin;\n}\nlxb_html_parser_t;")
edit(parser, "lxb_html_parser_clean(lxb_html_parser_t *parser)\n{\n",
     "lxb_html_parser_clean(lxb_html_parser_t *parser)\n{\n    if (parser->fibrin != NULL) {\n        free(*(void **) parser->fibrin);\n        free(parser->fibrin);\n        parser->fibrin = NULL;\n    }\n")
