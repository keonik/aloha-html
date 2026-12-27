"""Writes the selector workload from bench/engines/fibrin/main.blood into each rival's language. argv: MBENCH OUTDIR."""
import json, pathlib, re, sys

source = pathlib.Path(sys.argv[1]).read_text()
block = re.search(r"const SELECTORS: \[str; \d+\] = \[(.*?)\n\]", source, re.S).group(1)
items = json.loads("[" + block.strip().rstrip(",") + "]")
quoted = ", ".join(json.dumps(s) for s in items)
out = pathlib.Path(sys.argv[2])
(out / "selectors.rs").write_text(f"const SELECTORS: [&str; {len(items)}] = [{quoted}];\n")
(out / "selectors.go").write_text(f"package main\n\nvar Selectors = []string{{{quoted}}}\n")
(out / "selectors.h").write_text(f"#define SELECTOR_COUNT {len(items)}\nstatic const char *SELECTORS[] = {{{quoted}}};\n")
(out / "selectors.mjs").write_text(f"export const SELECTORS = [{quoted}];\n")
