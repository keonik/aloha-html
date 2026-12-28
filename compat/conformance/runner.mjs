import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { engines, Unsupported } from './engines.mjs';

const here = import.meta.dirname;
const repo = path.resolve(here, '..', '..');
const work = process.env.FIBRIN_COMPAT_WORK || path.join(here, '..', '.work');
const need = createRequire(path.join(work, 'node', 'package.json'));
const { labelToName } = need('whatwg-encoding');

const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);

const list = (dir, ext) =>
    readdirSync(dir)
        .filter((f) => f.endsWith(ext))
        .sort()
        .map((f) => path.join(dir, f));

function datCases(file) {
    const cases = [];
    let c = null;
    let section = null;
    let number = 0;
    const lines = readFileSync(file, 'utf8').split('\n');
    const close = () => {
        if (!c) return;
        const want = c.want.join('\n').replace(/\n+$/, '');
        cases.push({
            id: `${path.basename(file)} #${c.number}`,
            input: Buffer.from(c.data.join('\n'), 'utf8'),
            context: c.context,
            script: c.script,
            want: want ? `${want}\n` : '',
        });
        c = null;
    };
    for (const line of lines) {
        if (line === '#data' && (section === null || section === 'document')) {
            close();
            c = { number: ++number, data: [], want: [], context: null, script: null };
            section = 'data';
        } else if (line === '#description' && (section === null || section === 'document')) {
            close();
            section = null;
        } else if (section === 'data' && line === '#errors') section = 'errors';
        else if (section === 'errors' || section === 'context') {
            if (line === '#document-fragment') section = 'context';
            else if (line === '#script-on') [c.script, section] = ['on', 'errors'];
            else if (line === '#script-off') [c.script, section] = ['off', 'errors'];
            else if (line === '#document') section = 'document';
            else if (section === 'context') [c.context, section] = [line, 'errors'];
        } else if (section === 'data') c.data.push(line);
        else if (section === 'document') c.want.push(line);
    }
    close();
    return cases;
}

const ATTR_NS = ['', 'xlink ', 'xml ', 'xmlns '];

function dump(children) {
    let out = '';
    const stack = [];
    const push = (nodes, depth) => {
        for (let i = nodes.length - 1; i >= 0; i--) stack.push([nodes[i], depth]);
    };
    push(children, 0);
    while (stack.length) {
        const [n, depth] = stack.pop();
        const pad = `| ${'  '.repeat(depth)}`;
        if (n === null) out += `${pad}content\n`;
        else if (n.type === 'text') out += `${pad}"${n.data}"\n`;
        else if (n.type === 'comment') out += `${pad}<!-- ${n.data} -->\n`;
        else if (n.type === 'pi') out += `${pad}<?${n.target} ${n.data}?>\n`;
        else if (n.type === 'doctype') {
            const ids = n.publicId || n.systemId ? ` "${n.publicId}" "${n.systemId}"` : '';
            out += `${pad}<!DOCTYPE ${n.name}${ids}>\n`;
        } else {
            out += `${pad}<${['', 'svg ', 'math '][n.ns]}${n.name}>\n`;
            const lines = n.attrs.map((a) => {
                const local = a.ns && a.name.includes(':') ? a.name.slice(a.name.indexOf(':') + 1) : a.name;
                return `${ATTR_NS[a.ns]}${local}="${a.value}"`;
            });
            for (const line of lines.sort()) out += `${pad}  ${line}\n`;
            push(n.children, depth + 1);
            if (n.content) {
                push(n.content, depth + 2);
                stack.push([null, depth + 1]);
            }
        }
    }
    return out;
}

const categories = (c) =>
    [
        c.context !== null && 'fragment',
        /<template>/.test(c.want) && 'template',
        c.script === 'on' && 'script-on only',
        c.script === 'off' && 'script-off only',
        c.script === null && 'both scripting modes',
    ].filter(Boolean);

async function treeSuite(engine, dir) {
    const r = { total: 0, pass: 0, fail: 0, unsupported: 0, categories: {}, failures: [], unsupportedWhy: {} };
    for (const file of list(dir, '.dat')) {
        for (const c of datCases(file)) {
            r.total++;
            const cats = categories(c);
            let outcome = 'pass';
            let ran = 0;
            const modes = c.script === 'on' ? [true] : c.script === 'off' ? [false] : [false, true];
            for (const scripting of modes) {
                try {
                    const got = dump((await engine.tree({ input: c.input, context: c.context, scripting })).children);
                    ran++;
                    if (got !== c.want) {
                        outcome = 'fail';
                        r.failures.push({ id: c.id, scripting, context: c.context, input: c.input.toString(), want: c.want, got });
                        break;
                    }
                } catch (error) {
                    if (error instanceof Unsupported) {
                        r.unsupportedWhy[error.message] = (r.unsupportedWhy[error.message] ?? 0) + 1;
                        continue;
                    }
                    outcome = 'fail';
                    r.failures.push({ id: c.id, scripting, context: c.context, input: c.input.toString(), error: String(error.message) });
                    break;
                }
            }
            if (outcome === 'pass' && ran === 0) outcome = 'unsupported';
            r[outcome]++;
            for (const cat of cats) {
                const k = (r.categories[cat] ??= { total: 0, pass: 0, unsupported: 0 });
                k.total++;
                if (outcome !== 'fail') k[outcome]++;
            }
        }
    }
    return r;
}

const STATE = {
    'Data state': 'data',
    'PLAINTEXT state': 'plaintext',
    'RCDATA state': 'rcdata',
    'RAWTEXT state': 'rawtext',
    'Script data state': 'script',
    'CDATA section state': 'cdata',
};

function unescape(value, double) {
    if (typeof value !== 'string') return value;
    const s = double ? value.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))) : value;
    return s.isWellFormed() ? s : null;
}

function canonical(tokens) {
    const out = [];
    for (const t of tokens) {
        const last = out[out.length - 1];
        if (t[0] === 'C' && t[1] === '') continue;
        if (t[0] === 'C' && last?.[0] === 'C') last[1] += t[1];
        else if (t[0] === 'S') out.push(['S', t[1], [...t[2]].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)), !!t[3]]);
        else out.push([...t]);
    }
    return JSON.stringify(out);
}

function expectedTokens(output, double) {
    let ok = true;
    const u = (x) => {
        const v = unescape(x, double);
        if (v === null && x !== null) ok = false;
        return v;
    };
    const tokens = output.map(([kind, ...a]) => {
        if (kind === 'Character') return ['C', u(a[0])];
        if (kind === 'Comment') return ['M', u(a[0])];
        if (kind === 'StartTag') return ['S', u(a[0]), Object.entries(a[1]).map(([k, v]) => [u(k), u(v)]), !!a[2]];
        if (kind === 'EndTag') return ['E', u(a[0])];
        if (kind === 'ProcessingInstruction') return ['P', u(a[0]), u(a[1])];
        return ['D', u(a[0]), u(a[1]), u(a[2]), a[3]];
    });
    return ok ? canonical(tokens) : null;
}

async function tokenSuite(engine, dir) {
    const r = { total: 0, pass: 0, fail: 0, unsupported: 0, skippedLoneSurrogate: 0, skippedXmlCoercion: 0, failures: [], unsupportedWhy: {} };
    for (const file of list(dir, '.test')) {
        const json = JSON.parse(readFileSync(file, 'utf8'));
        r.skippedXmlCoercion += json.xmlViolationTests?.length ?? 0;
        for (const test of json.tests ?? []) {
            for (const stateName of test.initialStates ?? ['Data state']) {
                const input = unescape(test.input, test.doubleEscaped);
                const want = expectedTokens(test.output, test.doubleEscaped);
                if (input === null || want === null) {
                    r.skippedLoneSurrogate++;
                    continue;
                }
                r.total++;
                const id = `${path.basename(file)} [${stateName}] ${test.description}`;
                try {
                    const got = canonical(
                        await engine.tokens({ input: Buffer.from(input, 'utf8'), state: STATE[stateName], lastStartTag: test.lastStartTag ?? '' }),
                    );
                    if (got === want) r.pass++;
                    else {
                        r.fail++;
                        r.failures.push({ id, input, want, got });
                    }
                } catch (error) {
                    if (error instanceof Unsupported) {
                        r.unsupported++;
                        r.unsupportedWhy[error.message] = (r.unsupportedWhy[error.message] ?? 0) + 1;
                    } else {
                        r.fail++;
                        r.failures.push({ id, input, error: String(error.message) });
                    }
                }
            }
        }
    }
    return r;
}

async function encodingSuite(engine, dir) {
    const r = { total: 0, pass: 0, passStrict: 0, fail: 0, failures: [] };
    for (const file of list(dir, '.dat')) {
        const bytes = readFileSync(file);
        let at = bytes.indexOf('#data\n');
        let number = 0;
        while (at >= 0) {
            const from = at + 6;
            const mark = bytes.indexOf('\n#encoding\n', from);
            if (mark < 0) break;
            let to = bytes.indexOf(10, mark + 11);
            if (to < 0) to = bytes.length;
            const want = labelToName(bytes.toString('latin1', mark + 11, to).trim());
            const got = labelToName(await engine.encoding(bytes.subarray(from, mark))) ?? 'none';
            number++;
            r.total++;
            if (got === want) r.passStrict++;
            if (got === want || (want === 'windows-1252' && got === 'UTF-8')) r.pass++;
            else {
                r.fail++;
                r.failures.push({ id: `${path.basename(file)} #${number}`, want, got });
            }
            at = bytes.indexOf('#data\n', to);
        }
    }
    return r;
}

function serializerCounts(dir) {
    const r = {};
    for (const file of list(dir, '.test')) r[path.basename(file)] = JSON.parse(readFileSync(file, 'utf8')).tests.length;
    return r;
}

const h5 = path.join(work, 'src', 'html5lib-tests');
const suites = [
    ['tree (web-platform-tests 078ddfb)', 'tree', treeSuite, path.join(repo, 'tests', 'tree-construction')],
    ['tree (html5lib-tests a9f4496)', 'tree', treeSuite, path.join(work, 'src', 'parse5', 'test', 'data', 'html5lib-tests', 'tree-construction')],
    ['tokenizer (html5lib-tests c5495c5)', 'tokens', tokenSuite, path.join(h5, 'tokenizer')],
    ['encoding (html5lib-tests c5495c5)', 'encoding', encodingSuite, path.join(h5, 'encoding')],
];

const report = { serializerNotRun: serializerCounts(path.join(h5, 'serializer')), suites: {} };
const all = await engines();
for (const [title, needs, run, dir] of suites) {
    if (!existsSync(dir)) throw new Error(`missing test data: ${dir}`);
    report.suites[title] = {};
    for (const engine of all) {
        if (!engine[needs]) continue;
        const r = await run(engine, dir);
        report.suites[title][engine.name] = r;
        console.log(
            `${title.padEnd(36)} ${engine.name.padEnd(28)} ${String(r.pass).padStart(5)} / ${r.total}` +
                (r.unsupported ? `  (${r.unsupported} not in its API)` : ''),
        );
        if (option('--fails') === engine.name) for (const f of r.failures.slice(0, 40)) console.log(f);
    }
}
for (const engine of all) engine.close?.();
if (option('--out')) writeFileSync(option('--out'), `${JSON.stringify(report, null, 1)}\n`);
