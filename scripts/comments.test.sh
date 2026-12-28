#!/usr/bin/env bash
set -euo pipefail
script=$(cd "$(dirname "$0")" && pwd)/comments.sh
repo=$(mktemp -d)
trap 'rm -rf "$repo"' EXIT
cd "$repo" && git init -q

printf 'package a\n\n// one\nfunc A() {} // two\n//nolint:errcheck\nvar s = "// string"\n' >a.go
printf '#!/usr/bin/env python\n# one\nx = 1  # noqa: E501\n# pylint: disable=invalid-name\ns = "# string"\n' >a.py
printf '/// one\nfn a() {} /* two */\nconst S: &str = "// string";\n' >a.rs
printf '// one\nlet s = "// string" /* two */\n' >a.swift
printf '#!/usr/bin/env bash\n# one\n# shellcheck disable=SC2086\necho "# string"\n' >a.sh
printf '// one\n// @ts-expect-error\nconst s = "// string"; /* two */\n' >a.ts
printf '/* one */\nchar *s = "// string"; // two\n' >a.c
printf '// one\nconst s = "// string"; /* two */\n' >a.mjs
cat >a.blood <<'EOF'
/// one
namespace a // two
const URL: str = "https://example.com" // three
const ESCAPED: str = "a\"// string"
const NESTED: str = "${if on { "}//" } else { "//" }} // string"
const DOLLARS: str = "$${ // string" // four
const RAW: str = r"a\" // five
const HASHES: str = r#"a"// string"#
const BYTES: [u8; 6] = b"${ // " // six
const DOUBLE: u8 = '"' // seven
const SINGLE: u8 = '\'' // eight
const BLOCK: str = """
    a "quoted" // string ${if on { "}" } else { "//" }}
    a \""" // string
    """ // nine "it's"
const LINES: str = "a
// string"
// ten
EOF
printf '// one\nnamespace a\n' >a.blood.in
mkdir tests
for excluded in tests/a.blood tests/a.py names.blood entity_table.blood encoding_table.blood; do
  printf '// one\n# one\n' >"$excluded"
done

fail() { echo "FAIL: $*" >&2; exit 1; }

"$script" check >/dev/null 2>&1 || true
[ ! -e comment-baseline.json ] || fail "check wrote a baseline"

"$script" seed >/dev/null
expected='{"a.blood":10,"a.blood.in":1,"a.c":2,"a.go":3,"a.mjs":2,"a.py":3,"a.rs":2,"a.sh":2,"a.swift":2,"a.ts":3}'
[ "$(jq -c . comment-baseline.json)" = "$expected" ] || fail "seed counted $(jq -c . comment-baseline.json), want $expected"
[ "$("$script" list | grep '^a\.blood:' | cut -d: -f2 | tr '\n' ' ')" = "1 2 3 6 7 9 10 11 15 18 " ] || fail "list gave the wrong Blood lines"
"$script" check || fail "check fails right after seeding"
if "$script" seed 2>/dev/null; then fail "a second seed ran"; fi

printf '# three\n' >>a.py
grep -q 'No new comments: a.py has 4, baseline allows 3' <<<"$("$script" check 2>&1 || true)" || fail "a new comment passed check"

printf '// eleven\n' >>a.blood
grep -q 'No new comments: a.blood has 11, baseline allows 10' <<<"$("$script" check 2>&1 || true)" || fail "a new Blood comment passed check"
printf 'namespace a\n' >a.blood
grep -q 'Stale comment baseline: a.blood has 0, baseline says 10' <<<"$("$script" check 2>&1 || true)" || fail "a deleted Blood comment was not reported stale"

printf 'package a\n\nfunc A() {}\n' >a.go
grep -q 'Stale comment baseline: a.go has 0, baseline says 3' <<<"$("$script" check 2>&1 || true)" || fail "a deleted comment was not reported stale"

printf '#!/usr/bin/env python\nx = 1\n' >a.py
"$script" baseline >/dev/null
[ "$(jq -c 'has("a.go"), has("a.py")' comment-baseline.json | tr '\n' ' ')" = "false false " ] || fail "baseline kept emptied files"
"$script" check || fail "check fails after regenerating the baseline"

printf '// new\nlet x = 1\n' >b.swift
"$script" baseline >/dev/null
jq -e 'has("b.swift") | not' comment-baseline.json >/dev/null || fail "baseline added a new file"

echo "comments.sh: ok"
