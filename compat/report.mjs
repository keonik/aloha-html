import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname;
const work = path.join(here, '.work');
const R = path.join(work, 'reports');
const text = (name) => readFileSync(path.join(R, name), 'utf8');
const withNpm = existsSync(path.join(R, 'parse5.npm.json'));

function add(map, id, passed) {
    const v = map.get(id) ?? [0, 0];
    v[0] += passed ? 1 : 0;
    v[1] += 1;
    map.set(id, v);
}
function vitest(name) {
    const map = new Map();
    const messages = new Map();
    for (const file of JSON.parse(text(`${name}.json`)).testResults) {
        const short = file.name.split('/').slice(-2).join('/');
        for (const t of file.assertionResults) {
            const id = `${short} :: ${t.fullName}`;
            add(map, id, t.status === 'passed');
            if (t.status === 'failed') messages.set(id, t.failureMessages[0] ?? '');
        }
    }
    map.messages = messages;
    return map;
}
function cargo(name) {
    const log = text(`${name}.log`);
    const r = { cargo: true, passed: 0, failed: 0, names: new Map() };
    for (const m of log.matchAll(/test result: \w+\. (\d+) passed; (\d+) failed/g)) {
        r.passed += Number(m[1]);
        r.failed += Number(m[2]);
    }
    let listed = 0;
    for (const block of log.matchAll(/^failures:\n((?:    .*\n)+)/gm))
        for (const line of block[1].trimEnd().split('\n')) {
            const id = line.slice(4);
            r.names.set(id, (r.names.get(id) ?? 0) + 1);
            listed++;
        }
    if (listed !== r.failed) throw new Error(`${name}: ${listed} failures listed, ${r.failed} counted`);
    return r;
}
function compareCargo(original, aloha, poison) {
    if (original.failed) throw new Error('an original Rust suite has failures');
    const r = { total: original.passed, original: original.passed, aloha: 0, dependent: poison.failed, dependentPass: 0, failing: [] };
    for (const [id, n] of aloha.names) for (let i = 0; i < n; i++) r.failing.push(id);
    let both = 0;
    for (const [id, n] of aloha.names) both += Math.min(n, poison.names.get(id) ?? 0);
    if (aloha.passed + aloha.failed !== r.total || poison.passed + poison.failed !== r.total) throw new Error('Rust runs differ in size');
    r.aloha = aloha.passed;
    r.dependentPass = r.dependent - both;
    return r;
}
function gotest(name) {
    const map = new Map();
    for (const line of text(`${name}.json`).split('\n')) {
        if (!line.startsWith('{')) continue;
        const e = JSON.parse(line);
        if (e.Test && (e.Action === 'pass' || e.Action === 'fail')) add(map, e.Test, e.Action === 'pass');
    }
    return map;
}
function ctest(name) {
    const map = new Map();
    for (const m of text(`${name}.log`).matchAll(/Test +#\d+: (\S+) \.+\s*(Passed|\*\*\*)/g)) add(map, m[1], m[2] === 'Passed');
    return map;
}

function compare(original, aloha, poison, universe) {
    if (original.cargo) return compareCargo(original, aloha, poison);
    const r = { total: 0, original: 0, aloha: 0, dependent: 0, dependentPass: 0, failing: [] };
    for (const [id, [passed, runs]] of original) {
        if (universe && !universe.has(id)) continue;
        const now = aloha.get(id)?.[0] ?? 0;
        const lost = Math.max(0, passed - now);
        r.total += runs;
        r.original += passed;
        r.aloha += Math.min(now, passed);
        for (let i = 0; i < lost; i++) r.failing.push(id);
        if (poison) {
            const dependent = Math.max(0, passed - (poison.get(id)?.[0] ?? 0));
            r.dependent += dependent;
            r.dependentPass += Math.max(0, dependent - lost);
        }
    }
    return r;
}

const PARSER = 'parser behaviour differs';
const OPTION = 'parser behaviour differs, a public option switches it';
const API = 'missing API in aloha-html';
const ADAPTER = 'adapter limitation';
const INTERNAL = 'test depends on the library’s internals';

const tally = (failing, cause) => {
    const out = {};
    for (const id of failing) {
        const [kind, detail] = cause(id);
        const key = `${kind}: ${detail}`;
        out[key] = (out[key] ?? 0) + 1;
    }
    return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1]));
};

const datDir = path.join(work, 'src', 'parse5', 'test', 'data', 'html5lib-tests', 'tree-construction');
function datCase(id) {
    const m = id.match(/ - (\d+)\.([\w-]+) - `([\s\S]*)` \(line \d+\)\s*$/);
    if (!m) return null;
    const blocks = readFileSync(path.join(datDir, `${m[2]}.dat`), 'utf8').split(/^(?=#data$)/m);
    const n = Number(m[1]);
    const near = blocks
        .map((block, i) => ({ block, far: Math.abs(i - n) }))
        .filter((c) => c.block.split('\n#errors')[0].slice(6) === m[3])
        .sort((a, b) => a.far - b.far)[0];
    if (!near) throw new Error(`cannot find the case of ${id}`);
    return near.block;
}

function parse5Cause({ noerrors, match, npm }) {
    return (id) => {
        if (noerrors.has(id) && noerrors.get(id)[0] > 0) return [API, 'parse errors are not reported'];
        const block = datCase(id);
        if (npm) {
            if (block?.includes('\n#document-fragment\n')) return [API, 'npm package: no fragment context other than <template>'];
            if (/\n\| <!DOCTYPE [^\n]*"/.test(block ?? '') || /Legacy Doctype/.test(id)) return [API, 'npm package: doctype public and system ids not exposed'];
            if (block?.includes('\n#script-off\n') || /<noscript>/.test(id)) return [API, 'npm package: no scripting option'];
        }
        if (match && match.get(id)?.[0] > 0) return [OPTION, 'processing instructions, depth and formatting caps'];
        if (/location/i.test(id) || /flush/i.test(id)) return [API, 'no source locations'];
        if (/integration-point|adopt-nodes/.test(id)) return [INTERNAL, 'instruments parse5’s own tree builder'];
        if (/element creation context|onItemPush|onElementCreated/.test(id)) return [API, 'no tree-builder events or hooks'];
        if (npm && block?.match(/\n#data\n?[\s\S]*<\?|^#data\n<\?/)) return [PARSER, 'processing instructions (npm package has no option)'];
        if (/deep serialization/.test(id)) return [PARSER, 'depth cap of 512 (npm package has no option)'];
        if (/<select|<option|<selectedcontent|<optgroup|implied end tags are not generated for foreign|menuitem/.test(block ?? id))
            return [PARSER, 'newer spec: customizable <select>'];
        return [PARSER, 'other'];
    };
}

function cheerioCause(messages) {
    return (id) => {
        const m = (messages.get(id) ?? '').split('\n')[0];
        if (/location/i.test(id)) return [API, 'no source locations'];
        if (/scriptingEnabled/.test(id)) return [API, 'npm package: no scripting option'];
        if (/script value/.test(id)) return [API, 'npm package: no fragment context other than <template>'];
        return [PARSER, m.slice(0, 80)];
    };
}

function npmApiCause(messages) {
    return (id) => {
        const m = (messages.get(id) ?? '').split('\n')[0];
        if (!messages.has(id) || /is not a function|is not iterable/.test(m)) return [API, 'npm package: cheerio method or static not provided'];
        if (/read-?only/i.test(m)) return [API, 'npm package: documents are read-only'];
        if (/selector|pseudo-class/i.test(m)) return [API, 'npm package: selector support and errors differ'];
        return [API, 'npm package: a method behaves differently from cheerio’s'];
    };
}

function html5everCause(id) {
    if (/duplicate/.test(id)) return [API, 'no duplicate-attribute flag'];
    if (/check_four_lines/.test(id)) return [API, 'no line numbers'];
    if (/innerHTML_1\b|innerHTML_1-/.test(id)) return [PARSER, 'newer spec: customizable <select>'];
    return [OPTION, 'processing instructions'];
}

function xnetCause(match) {
    return (id) => {
        if (match.get(id)?.[0] > 0) return [OPTION, 'processing instructions'];
        if (/DepthLimit/.test(id)) return [API, 'no error past a depth limit'];
        if (/TestParser$/.test(id)) return [PARSER, 'parent entry of the failing cases'];
        if (/doctype_named_entity|tests2\.dat\/61/.test(id)) return [PARSER, 'x/net unescapes entities in a doctype (not the spec)'];
        return [OPTION, 'processing instructions'];
    };
}

function lexborCause(match) {
    return (id) => {
        if (match.get(id)?.[0] > 0) return [OPTION, 'lexbor reads <?…> as a comment'];
        if (/style_tag/.test(id)) return [ADAPTER, 'stylesheets attach from lexbor’s tree-builder steps, which a finished tree never runs'];
        if (/wo_events/.test(id)) return [INTERNAL, 'lexbor option that suppresses its <selectedcontent> cloning'];
        return [PARSER, 'other'];
    };
}

const rows = [];
function row(name, original, aloha, poison, cause, { match, universe, note } = {}) {
    const r = compare(original, aloha, poison, universe);
    const out = { suite: name, ...r, causes: tally(r.failing, cause) };
    if (match) {
        const m = compare(original, match, poison, universe);
        out.match = m.aloha;
        out.matchDependentPass = m.dependentPass;
    }
    if (note) out.note = note;
    out.failing = [...new Set(r.failing)];
    rows.push(out);
}

{
    const original = vitest('parse5.original');
    const poison = vitest('parse5.aloha-poison');
    const aloha = vitest('parse5.aloha');
    const match = vitest('parse5.aloha-match');
    row('parse5 8.1.1 (C bridge)', original, aloha, poison,
        parse5Cause({ noerrors: vitest('parse5.aloha-noerrors'), match: vitest('parse5.aloha-match-noerrors') }), { match });
    if (withNpm)
        row('parse5 8.1.1 (npm package)', original, vitest('parse5.npm'), vitest('parse5.npm-poison'),
            parse5Cause({ noerrors: vitest('parse5.npm-noerrors'), npm: true }));
}
{
    const original = vitest('cheerio.original');
    const aloha = vitest('cheerio.aloha');
    const universe = new Set(aloha.keys());
    const poison = vitest('cheerio.aloha-poison');
    row('cheerio 1.2.0, aloha-html as parser (C bridge)', original, aloha, poison, cheerioCause(aloha.messages),
        { match: vitest('cheerio.aloha-match'), universe });
    if (withNpm) {
        const npm = vitest('cheerio.npm');
        row('cheerio 1.2.0, aloha-html as parser (npm package)', original, npm, vitest('cheerio.npm-poison'), cheerioCause(npm.messages), { universe });
        const api = vitest('cheerio.npmapi');
        row('cheerio 1.2.0 tests against the npm package’s load()', original, api, poison, npmApiCause(api.messages),
            { universe, note: 'dependent tests as measured with aloha-html as cheerio’s parser; fixtures’ load([]) read as load("")' });
    }
}
{
    const original = cargo('html5ever-tree.original');
    row('html5ever 0.40.1 + rcdom (tree builder on aloha-html)', original, cargo('html5ever-tree.aloha'), cargo('html5ever-tree.aloha-poison'),
        html5everCause, { match: cargo('html5ever-tree.aloha-match'), note: 'tokenizer tests stay on html5ever’s tokenizer and are not parser-dependent' });
    row('html5ever 0.40.1 unit tests', cargo('html5ever-lib.original'), cargo('html5ever-lib.aloha'), cargo('html5ever-lib.aloha-poison'),
        html5everCause, { match: cargo('html5ever-lib.aloha-match') });
    row('scraper 0.29.0', cargo('scraper.original'), cargo('scraper.aloha'), cargo('scraper.aloha-poison'),
        html5everCause, { match: cargo('scraper.aloha-match') });
}
{
    const match = gotest('xnet.aloha-match');
    row('golang.org/x/net/html 0.65.0', gotest('xnet.original'), gotest('xnet.aloha'), gotest('xnet.aloha-poison'), xnetCause(match), { match });
}
let lexborChecks;
{
    const match = ctest('lexbor.aloha-match');
    row('lexbor 3.0.0 (ctest executables)', ctest('lexbor.original'), ctest('lexbor.aloha'), ctest('lexbor.aloha-poison'), lexborCause(match), { match });
    const failed = (side) => (text(`lexbor.${side}.tree.log`).match(/CASE FAILED/g) ?? []).length;
    const cases = Number(text('lexbor.original.tree.log').match(/Results: (\d+) total/)[1]);
    lexborChecks = { cases, checks: cases * 2, failed: Object.fromEntries(['original', 'aloha', 'aloha-match', 'aloha-poison'].map((s) => [s, failed(s)])) };
}

const conformance = JSON.parse(text('conformance.json'));

const sh = (cmd, args) => {
    try {
        return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n')[0];
    } catch {
        return 'unavailable';
    }
};
const versions = Object.fromEntries(
    readFileSync(path.join(here, 'versions.env'), 'utf8')
        .split('\n')
        .filter((l) => /^\w+=/.test(l))
        .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
);
const tools = {
    node: sh('node', ['--version']),
    go: sh('go', ['version']),
    cargo: sh('cargo', ['--version']),
    cmake: sh('cmake', ['--version']),
    clang: sh('clang', ['--version']),
    blood: sh('blood', ['--version']),
};
const tgz = withNpm ? sh('shasum', ['-a', '256', path.join(work, 'npm', 'aloha-html-0.1.1.tgz')]).split(' ')[0] : null;
const npmLine = withNpm
    ? `npm tarball sha256 \`${tgz}\`\n(commit ${versions.ALOHA_NPM_COMMIT}, unpublished).`
    : 'The npm package rows were skipped: its source was not available.';

const pct = (a, b) => (b === 0 ? '—' : a === b ? '100%' : `${Math.min(99.9, (100 * a) / b).toFixed(1)}%`);
const of = (a, b) => `${a}/${b} (${pct(a, b)})`;

let md = `# aloha-html compatibility results

Generated by \`compat/report.mjs\`; do not edit. aloha-html ${versions.ALOHA_REF}; ${npmLine}

## Each library's own test suite

"Parser-dependent" tests are the ones that fail when the parser is handed a marker instead of the
input; the rest would pass whatever aloha-html did. "Matched" sets aloha-html's public options to the
library's behaviour.

| Suite | Tests | Original passes | With aloha-html | Parser-dependent, passing | Matched: all / dependent |
|---|---|---|---|---|---|
`;
for (const r of rows) {
    md += `| ${r.suite} | ${r.total} | ${r.original} | ${of(r.aloha, r.total)} | ${of(r.dependentPass, r.dependent)} | ${
        r.match === undefined ? '—' : `${of(r.match, r.total)} / ${of(r.matchDependentPass, r.dependent)}`
    } |\n`;
}
const noErrors = (name) => {
    const r = compare(vitest('parse5.original'), vitest(`parse5.${name}`));
    return r.aloha;
};
const parse5NoErrors = { bridge: noErrors('aloha-noerrors'), bridgeMatched: noErrors('aloha-match-noerrors'), npm: withNpm ? noErrors('npm-noerrors') : null };
const hp = JSON.parse(text('htmlparser2.original.json'));
const dh = JSON.parse(text('domhandler.original.json'));
const events = hp.testResults
    .filter((f) => /(Parser\.events|Parser|Tokenizer|WritableStream|WebWritableStream)\.spec\.ts$/.test(f.name))
    .reduce((n, f) => n + f.assertionResults.length, 0);
md += `
lexbor's tree-construction test is one executable above; inside it, ${lexborChecks.cases} cases are each checked
twice. Failed checks of ${lexborChecks.checks}: original ${lexborChecks.failed.original}, aloha-html ${lexborChecks.failed.aloha}, aloha-html matched ${lexborChecks.failed['aloha-match']}, marker ${lexborChecks.failed['aloha-poison']}.

As a diagnostic, parse5 with its parse-error assertions switched off (aloha-html reports no parse errors):
C bridge ${parse5NoErrors.bridge}, C bridge matched ${parse5NoErrors.bridgeMatched}${withNpm ? `, npm package ${parse5NoErrors.npm}` : ''}, of 19568. These are not suite passes.

Not run with aloha-html: htmlparser2 12.0.0 (${hp.numPassedTests}/${hp.numTotalTests} pass unmodified; ${events} assert the SAX
event stream or its tokenizer, and aloha-html has neither) and domhandler (${dh.numPassedTests}/${dh.numTotalTests} pass unmodified; it
builds its nodes from that event stream).

## Failures by cause (default options)
`;
for (const r of rows) {
    if (!Object.keys(r.causes).length) continue;
    md += `\n### ${r.suite}\n\n| Failures | Cause |\n|---|---|\n`;
    for (const [k, v] of Object.entries(r.causes)) md += `| ${v} | ${k} |\n`;
    if (r.note) md += `\n${r.note}.\n`;
}

md += `\n## Shared conformance (one runner, every engine)\n`;
for (const [title, engines] of Object.entries(conformance.suites)) {
    md += `\n### ${title}\n\n| Engine | Pass | Fail | Not in its API |\n|---|---|---|---|\n`;
    for (const [name, r] of Object.entries(engines)) md += `| ${name} | ${of(r.pass, r.total)} | ${r.fail} | ${r.unsupported ?? 0} |\n`;
    const names = Object.keys(engines);
    const categories = Object.keys(engines[names[0]].categories ?? {});
    if (categories.length) {
        md += `\nBy category (pass/total; categories overlap):\n\n| Engine | ${categories.join(' | ')} |\n|---|${categories.map(() => '---|').join('')}\n`;
        for (const name of names)
            md += `| ${name} | ${categories.map((c) => (engines[name].categories[c] ? `${engines[name].categories[c].pass}/${engines[name].categories[c].total}` : '—')).join(' | ')} |\n`;
    }
}
md += `\n### Serializer

Not run for any engine: none of them offers the options html5lib's serializer tests drive. Cases per file:
${Object.entries(conformance.serializerNotRun).map(([k, v]) => `${k} ${v}`).join(', ')}.

## Versions

${Object.entries({ ...versions, ...tools }).map(([k, v]) => `- ${k}: ${v}`).join('\n')}
`;

mkdirSync(path.join(here, 'results'), { recursive: true });
writeFileSync(path.join(here, 'results', 'SUMMARY.md'), md);
for (const suite of Object.values(conformance.suites))
    for (const r of Object.values(suite)) r.failures = r.failures?.map((f) => f.id);
writeFileSync(
    path.join(here, 'results', 'summary.json'),
    `${JSON.stringify({ versions, tools, npmTarballSha256: tgz, parse5NoErrors, htmlparser2: { total: hp.numTotalTests, passed: hp.numPassedTests, events }, domhandler: { total: dh.numTotalTests, passed: dh.numPassedTests }, rows, lexborChecks, conformance }, null, 1)}\n`,
);
console.log(md.slice(0, md.indexOf('## Shared conformance')));
