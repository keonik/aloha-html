'use strict';
const path = require('node:path');
const { createRequire } = require('node:module');

const work = process.env.FIBRIN_COMPAT_WORK || path.join(__dirname, '..', '.work');
const need = createRequire(path.join(work, 'node', 'package.json'));
const koffi = need('koffi');
const lib = koffi.load(path.join(work, 'lib', 'libfibrin.dylib'));

const fbParse = lib.func('uint64_t fb_parse(const uint8_t *p, size_t n, uint32_t flags)');
const fbFragment = lib.func(
    'uint64_t fb_parse_fragment(const uint8_t *p, size_t n, const uint8_t *c, size_t cn, uint32_t flags)',
);
const fbTokens = lib.func(
    'uint64_t fb_tokens(const uint8_t *p, size_t n, uint32_t state, const uint8_t *l, size_t ln)',
);
const fbEncoding = lib.func('uint64_t fb_encoding(const uint8_t *p, size_t n)');
const fbLen = lib.func('uint64_t fb_len(uint64_t h)');
const fbTake = lib.func('uint32_t fb_take(uint64_t h, _Out_ uint8_t *p, size_t n)');

const SCRIPTING = 1;
const TEXT = 2;
const NO_PI = 4;
const NO_CAPS = 8;

const calls = { parse: 0, fragment: 0, tokens: 0, encoding: 0 };

function take(handle) {
    if (!handle) throw new Error('libfibrin refused the call (trap)');
    const size = Number(fbLen(handle));
    const out = Buffer.alloc(size);
    if (fbTake(handle, out, size) !== 0) throw new Error('libfibrin: lost the result');
    return out;
}

const bytes = (x) => (typeof x === 'string' ? Buffer.from(x, 'utf8') : x);

function decodeTree(buf) {
    let at = 0;
    const u8 = () => buf[at++];
    const u32 = () => {
        const v = buf.readUInt32LE(at);
        at += 4;
        return v;
    };
    const str = () => {
        const n = u32();
        const s = buf.toString('utf8', at, at + n);
        at += n;
        return s;
    };
    const root = { quirks: u8(), children: [] };
    const stack = [{ list: root.children }];
    while (stack.length) {
        const top = stack[stack.length - 1];
        const kind = u8();
        if (kind === 0) {
            stack.pop();
            continue;
        }
        if (kind === 1) {
            const element = { type: 'element', ns: u8(), name: str(), attrs: [], content: null, children: [] };
            const count = u32();
            for (let i = 0; i < count; i++) element.attrs.push({ ns: u8(), name: str(), value: str() });
            top.list.push(element);
            stack.push({ list: element.children });
            if (u8()) {
                element.content = [];
                stack.push({ list: element.content });
            }
        } else if (kind === 2) top.list.push({ type: 'text', data: str() });
        else if (kind === 3) top.list.push({ type: 'comment', data: str() });
        else if (kind === 4) top.list.push({ type: 'doctype', name: str(), publicId: str(), systemId: str() });
        else if (kind === 5) top.list.push({ type: 'pi', target: str(), data: str() });
        else throw new Error(`bad node kind ${kind}`);
    }
    return root;
}

function flags({ scripting = false, text = false, noPi = false, noCaps = false } = {}) {
    return (scripting ? SCRIPTING : 0) | (text ? TEXT : 0) | (noPi ? NO_PI : 0) + (noCaps ? NO_CAPS : 0);
}

function parse(input, options = {}) {
    calls.parse++;
    const b = bytes(input);
    return decodeTree(take(fbParse(b, b.length, flags({ text: typeof input === 'string', ...options }))));
}

function parseFragment(input, context, options = {}) {
    calls.fragment++;
    const b = bytes(input);
    const c = bytes(context);
    return decodeTree(take(fbFragment(b, b.length, c, c.length, flags(options))));
}

const STATES = { data: 0, plaintext: 1, rcdata: 2, rawtext: 3, script: 4, cdata: 5 };

function tokens(input, state = 'data', lastStartTag = '') {
    calls.tokens++;
    const b = bytes(input);
    const l = bytes(lastStartTag);
    const dump = take(fbTokens(b, b.length, STATES[state], l, l.length));
    const records = [];
    let fields = [];
    let from = 0;
    for (let i = 0; i < dump.length; i++) {
        if (dump[i] !== 0xff && dump[i] !== 0xfe) continue;
        fields.push(dump.toString('utf8', from, i));
        from = i + 1;
        if (dump[i] === 0xfe) {
            records.push(fields);
            fields = [];
        }
    }
    return records;
}

function encoding(input) {
    calls.encoding++;
    return take(fbEncoding(input, input.length)).toString('utf8');
}

module.exports = { parse, parseFragment, tokens, encoding, decodeTree, calls };
