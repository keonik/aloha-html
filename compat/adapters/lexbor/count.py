"""lexbor's tree_builder test stops at the first mismatch. Make it report every case instead;
applied to the baseline and the swapped copy alike."""
import sys

path = sys.argv[1] + "/test/lexbor/html/tree_builder.c"
source = open(path).read()
old = '    TEST_FAILURE(" ");\n}'
assert source.count(old) == 1
source = source.replace(old, '    TEST_PRINTLN("CASE FAILED");\n}')
open(path, "w").write(source)
