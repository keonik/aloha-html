# Tree-construction conformance

`score.py` feeds every document case in `tests/tree-construction/*.dat` (html5lib-tests) to each parser
and compares the tree with the expected one. Fragment cases and `#script-on` cases are skipped.

Each dumper takes a directory of `0.html`, `1.html`, ... and prints one dump per file in html5lib's
format, NUL separated. Two scores:

- **strict**: the dump equals the expected tree.
- **lenient**: equal after dropping doctype lines, namespace prefixes and `content` lines, and merging
  adjacent text, so a library is not failed only because its API does not expose one of those.

The score is also given without `processing-instructions.dat`, a recent change to the standard that
most parsers have not taken up, so that it does not stand in for how well they follow HTML5.
