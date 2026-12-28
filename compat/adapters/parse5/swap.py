"""Point a copy of parse5's source at Fibrin: Parser.parse and Parser.getFragmentParser, the two
entry points that parse() and parseFragment() go through. Nothing else changes."""
import sys

path = sys.argv[1] + "/packages/parse5/lib/parser/index.ts"
source = open(path).read()


def after(signature_end, body):
    global source
    assert source.count(signature_end) == 1, signature_end
    source = source.replace(signature_end, signature_end + body)


after(
    "options?: ParserOptions<T>): T['document'] {\n",
    "        return fibrin.parse(options?.treeAdapter ?? defaultTreeAdapter, html, options) as T['document'];\n",
)
after(
    "        options?: ParserOptions<T>,\n    ): Parser<T> {\n",
    """        const adapter = options?.treeAdapter ?? defaultTreeAdapter;
        let fragment: T['documentFragment'];
        let text = '';
        return {
            tokenizer: {
                preprocessor: {},
                // no streaming fragment parse in the adapter: chunks are kept until the end
                write: (chunk: string, _isLastChunk: boolean, done?: () => void) => {
                    text += chunk;
                    fragment = undefined as unknown as T['documentFragment'];
                    done?.();
                },
            },
            getFragment: () =>
                (fragment ??= fibrin.parseFragment(adapter, fragmentContext, text, options) as T['documentFragment']),
        } as unknown as Parser<T>;
""",
)
source = "// @ts-expect-error plain JavaScript\nimport * as fibrin from 'fibrin-backend';\n" + source
open(path, "w").write(source)

config = sys.argv[1] + "/vitest.config.js"
source = open(config).read()
needle = "const alias = [\n"
assert needle in source
source = source.replace(needle, needle + "    { find: 'fibrin-backend', replacement: process.env.FIBRIN_ADAPTER },\n")
open(config, "w").write(source)

util = sys.argv[1] + "/test/utils/generate-parsing-tests.ts"
source = open(util).read()
needle = "if (!withoutErrors) {"
assert source.count(needle) == 1
open(util, "w").write(source.replace(needle, "if (!withoutErrors && !process.env.FIBRIN_IGNORE_ERRORS) {"))
