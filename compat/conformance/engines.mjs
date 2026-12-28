import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname;
const work = process.env.FIBRIN_COMPAT_WORK || path.join(here, '..', '.work');
const need = createRequire(path.join(work, 'node', 'package.json'));

export class Unsupported extends Error {}

const NS = ['http://www.w3.org/1999/xhtml', 'http://www.w3.org/2000/svg', 'http://www.w3.org/1998/Math/MathML'];

function fibrin() {
    const ffi = need(path.join(here, '..', 'adapters', 'fibrin-ffi.cjs'));
    return {
        name: 'fibrin',
        tree: async (c) =>
            c.context === null
                ? ffi.parse(c.input.toString('utf8'), { scripting: c.scripting })
                : ffi.parseFragment(c.input, c.context, { scripting: c.scripting }),
        tokens: async (c) =>
            ffi.tokens(c.input, c.state, c.lastStartTag).map(([kind, ...f]) => {
                const missing = (x) => (x === '\0' ? null : x);
                if (kind === 'S') {
                    const attrs = [];
                    for (let i = 2; i + 1 < f.length; i += 2) attrs.push([f[i], f[i + 1]]);
                    return ['S', f[0], attrs, f[1] === '1'];
                }
                if (kind === 'E') return ['E', f[0]];
                if (kind === 'C' || kind === 'M') return [kind, f[0]];
                if (kind === 'P') return ['P', f[0], f[1]];
                return ['D', missing(f[0]), missing(f[1]), missing(f[2]), f[3] === '1'];
            }),
        encoding: async (bytes) => ffi.encoding(bytes),
    };
}

function fibrinNoPi() {
    const ffi = need(path.join(here, '..', 'adapters', 'fibrin-ffi.cjs'));
    return {
        name: 'fibrin (processing_instructions off)',
        tree: async (c) =>
            c.context === null
                ? ffi.parse(c.input.toString('utf8'), { scripting: c.scripting, noPi: true })
                : ffi.parseFragment(c.input, c.context, { scripting: c.scripting, noPi: true }),
    };
}

async function parse5() {
    const p5 = need('parse5');
    const convert = (n) => {
        if (n.nodeName === '#text') return { type: 'text', data: n.value };
        if (n.nodeName === '#comment') return { type: 'comment', data: n.data };
        if (n.nodeName === '#documentType') return { type: 'doctype', name: n.name, publicId: n.publicId, systemId: n.systemId };
        return {
            type: 'element',
            ns: NS.indexOf(n.namespaceURI),
            name: n.tagName,
            attrs: n.attrs.map((a) => {
                const ns = a.namespace ? (a.namespace.endsWith('xlink') ? 1 : a.namespace.endsWith('namespace') ? 2 : 3) : 0;
                return { ns, name: ns && a.prefix ? `${a.prefix}:${a.name}` : a.name, value: a.value };
            }),
            content: n.content ? n.content.childNodes.map(convert) : null,
            children: n.childNodes.map(convert),
        };
    };
    return {
        name: 'parse5',
        tree: async (c) => {
            const options = { scriptingEnabled: c.scripting };
            let node;
            if (c.context === null) node = p5.parse(c.input.toString('utf8'), options);
            else {
                const [first, second] = c.context.split(' ');
                const ns = second ? (first === 'svg' ? NS[1] : NS[2]) : NS[0];
                const context = p5.defaultTreeAdapter.createElement(second ?? first, ns, []);
                node = p5.parseFragment(context, c.input.toString('utf8'), options);
            }
            return { children: node.childNodes.map(convert) };
        },
        tokens: async (c) => {
            const out = [];
            const text = (t) => out.push(['C', t.chars]);
            const handler = {
                onComment: (t) => out.push(['M', t.data]),
                onDoctype: (t) => out.push(['D', t.name, t.publicId, t.systemId, !t.forceQuirks]),
                onStartTag: (t) => out.push(['S', t.tagName, t.attrs.map((a) => [a.name, a.value]), t.selfClosing]),
                onEndTag: (t) => out.push(['E', t.tagName]),
                onCharacter: text,
                onNullCharacter: text,
                onWhitespaceCharacter: text,
                onEof: () => {},
                onParseError: null,
            };
            const tokenizer = new p5.Tokenizer({}, handler);
            const M = p5.TokenizerMode;
            tokenizer.state = { data: M.DATA, plaintext: M.PLAINTEXT, rcdata: M.RCDATA, rawtext: M.RAWTEXT, script: M.SCRIPT_DATA, cdata: M.CDATA_SECTION }[c.state];
            if (c.lastStartTag) tokenizer.lastStartTagName = c.lastStartTag;
            tokenizer.write(c.input.toString('utf8'), true);
            return out;
        },
    };
}

async function fibrinNpm() {
    if (!existsSync(path.join(work, 'node', 'node_modules', 'fibrin'))) return null;
    const npm = await import('../adapters/npm-package/tree.mjs');
    return {
        name: 'fibrin-npm',
        tree: async (c) => {
            if (c.scripting) throw new Unsupported('no scripting option');
            if (c.context !== null && c.context !== 'template') throw new Unsupported('no fragment context option');
            return npm.parse(c.input.toString('utf8'), { fragment: c.context !== null });
        },
    };
}

function server(name, command, { tokens = true, encoding = true } = {}) {
    if (!existsSync(command)) return null;
    let child;
    let buffered = Buffer.alloc(0);
    let waiting = null;
    const start = () => {
        child = spawn(command, ['serve'], { stdio: ['pipe', 'pipe', 'ignore'] });
        buffered = Buffer.alloc(0);
        child.stdout.on('data', (d) => {
            buffered = Buffer.concat([buffered, d]);
            if (waiting && buffered.length >= 4 && buffered.length >= 4 + buffered.readUInt32LE(0)) {
                const size = buffered.readUInt32LE(0);
                const reply = buffered.subarray(4, 4 + size);
                buffered = buffered.subarray(4 + size);
                const w = waiting;
                waiting = null;
                clearTimeout(w.timer);
                w.resolve(reply);
            }
        });
        child.on('exit', () => {
            if (!waiting) return;
            const w = waiting;
            waiting = null;
            clearTimeout(w.timer);
            child = null;
            w.reject(new Error(`${name} crashed`));
        });
        child.stdin.on('error', () => {});
    };
    const call = (op, scripting, state, arg, input) => {
        if (!child) start();
        const a = Buffer.from(arg, 'utf8');
        const head = Buffer.alloc(9);
        head.writeUInt32LE(5 + a.length + input.length, 0);
        head[4] = op;
        head[5] = scripting ? 1 : 0;
        head[6] = state;
        head.writeUInt16LE(a.length, 7);
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => child?.kill('SIGKILL'), 20000);
            waiting = { resolve, reject, timer };
            child.stdin.write(Buffer.concat([head, a, input]));
        }).then((reply) => {
            if (reply[0] === 1) throw new Unsupported(reply.toString('utf8', 1));
            if (reply[0] !== 0) throw new Error(reply.toString('utf8', 1));
            return reply.subarray(1);
        });
    };
    const ffi = need(path.join(here, '..', 'adapters', 'fibrin-ffi.cjs'));
    const STATES = ['data', 'plaintext', 'rcdata', 'rawtext', 'script', 'cdata'];
    const engine = {
        name,
        tree: async (c) =>
            ffi.decodeTree(await call(c.context === null ? 1 : 2, c.scripting, 0, c.context ?? '', c.input)),
        close: () => child?.kill(),
    };
    if (tokens) engine.tokens = async (c) => JSON.parse((await call(3, false, STATES.indexOf(c.state), c.lastStartTag, c.input)).toString('utf8'));
    if (encoding) engine.encoding = async (bytes) => (await call(4, false, 0, '', bytes)).toString('utf8');
    return engine;
}

function encodingSniffer() {
    const { getEncoding } = need('encoding-sniffer/sniffer');
    return { name: 'encoding-sniffer (cheerio)', encoding: async (bytes) => getEncoding(bytes) };
}

export async function engines() {
    const bin = path.join(work, 'bin');
    const all = [
        fibrin(),
        fibrinNoPi(),
        ...(process.env.FIBRIN_SKIP_NPM ? [] : [await fibrinNpm()]),
        await parse5(),
        server('html5ever', path.join(bin, 'html5ever-engine'), { encoding: false }),
        server('lexbor', path.join(bin, 'lexbor-engine')),
        server('x/net/html', path.join(bin, 'xnet-engine'), { tokens: false }),
        encodingSniffer(),
    ];
    return all.filter(Boolean);
}
