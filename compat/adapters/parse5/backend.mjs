import { createRequire } from 'node:module';
import { appendFileSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const npm = process.env.FIBRIN_BACKEND === 'npm' ? await import('../npm-package/tree.mjs') : null;
const ffi = npm ? null : require(path.join(import.meta.dirname, '..', 'fibrin-ffi.cjs'));

const HTML = 'http://www.w3.org/1999/xhtml';
const SVG = 'http://www.w3.org/2000/svg';
const MATHML = 'http://www.w3.org/1998/Math/MathML';
const NS = [HTML, SVG, MATHML];
const ATTR_NS = [null, ['xlink', 'http://www.w3.org/1999/xlink'], ['xml', 'http://www.w3.org/XML/1998/namespace'], ['xmlns', 'http://www.w3.org/2000/xmlns/']];
const MODES = ['no-quirks', 'limited-quirks', 'quirks'];
const POISON = '<x-poison></x-poison>';

function attribute(a) {
    if (!a.ns) return { name: a.name, value: a.value };
    const [kind, namespace] = ATTR_NS[a.ns];
    const colon = a.name.indexOf(':');
    const prefix = colon < 0 ? '' : a.name.slice(0, colon);
    return { name: a.name.slice(colon + 1), value: a.value, prefix: kind === 'xml' ? 'xml' : prefix, namespace };
}

function build(adapter, parent, nodes) {
    const stack = [];
    const push = (into, list) => {
        for (let i = list.length - 1; i >= 0; i--) stack.push([into, list[i]]);
    };
    push(parent, nodes);
    while (stack.length) {
        const [into, n] = stack.pop();
        if (n.type === 'text') adapter.insertText(into, n.data);
        else if (n.type === 'comment') adapter.appendChild(into, adapter.createCommentNode(n.data));
        else if (n.type === 'pi') adapter.appendChild(into, adapter.createCommentNode(`?${n.target} ${n.data}?`));
        else if (n.type === 'doctype') adapter.setDocumentType(into, n.name, n.publicId, n.systemId);
        else {
            const element = adapter.createElement(n.name, NS[n.ns], n.attrs.map(attribute));
            adapter.appendChild(into, element);
            push(element, n.children);
            if (n.content) {
                const content = adapter.createDocumentFragment();
                adapter.setTemplateContent(element, content);
                push(content, n.content);
            }
        }
    }
}

const record = (what) => process.env.FIBRIN_CALL_LOG && appendFileSync(process.env.FIBRIN_CALL_LOG, `${what}\n`);

function tree(html, context, scripting) {
    record(context === null ? 'parse' : 'fragment');
    const input = process.env.FIBRIN_POISON ? POISON : String(html);
    if (npm) return npm.parse(input, { fragment: context !== null });
    const options = { scripting, noPi: !!process.env.FIBRIN_MATCH, noCaps: !!process.env.FIBRIN_MATCH };
    return context === null ? ffi.parse(input, options) : ffi.parseFragment(input, context, options);
}

export function parse(adapter, html, options) {
    const result = tree(html, null, options?.scriptingEnabled ?? true);
    const document = adapter.createDocument();
    adapter.setDocumentMode(document, MODES[result.quirks]);
    build(adapter, document, result.children);
    return document;
}

export function parseFragment(adapter, contextElement, html, options) {
    let context = 'template';
    if (contextElement) {
        const name = adapter.getTagName(contextElement);
        const ns = name === undefined ? HTML : adapter.getNamespaceURI(contextElement);
        const prefix = ns === SVG ? 'svg ' : ns === MATHML ? 'math ' : '';
        context = name === undefined ? 'div' : prefix + name;
    }
    const result = tree(html, context, options?.scriptingEnabled ?? true);
    const fragment = adapter.createDocumentFragment();
    build(adapter, fragment, result.children);
    return fragment;
}
