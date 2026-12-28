import path from 'node:path';

const work = process.env.ALOHA_COMPAT_WORK || path.join(import.meta.dirname, '..', '..', '.work');
const { load } = await import(path.join(work, 'node', 'node_modules', 'aloha-html', 'src', 'node.js'));

const HTML = 'http://www.w3.org/1999/xhtml';
const NS = [HTML, 'http://www.w3.org/2000/svg', 'http://www.w3.org/1998/Math/MathML'];

export const calls = { load: 0 };

const NAMESPACED = new Map([
    ...['actuate', 'arcrole', 'href', 'role', 'show', 'title', 'type'].map((n) => [`xlink:${n}`, 1]),
    ['xml:lang', 2],
    ['xml:space', 2],
    ['xmlns', 3],
    ['xmlns:xlink', 3],
]);

function convert(n) {
    if (n.type === 'text') return { type: 'text', data: n.data };
    if (n.type === 'comment') return { type: 'comment', data: n.data };
    if (n.type === 'directive') return { type: 'doctype', name: n.data, publicId: '', systemId: '' };
    let children = n.children;
    let content = null;
    if (n.name === 'template' && children[0]?.type === 'root') {
        content = children[0].children.map(convert);
        children = children.slice(1);
    }
    return {
        type: 'element',
        ns: NS.indexOf(n.namespace),
        name: n.name,
        attrs: Object.entries(n.attribs).map(([name, value]) => {
            const foreign = n.namespace !== HTML;
            const ns = foreign ? (NAMESPACED.get(name) ?? 0) : 0;
            return { ns, name, value };
        }),
        content,
        children: children.map(convert),
    };
}

export function parse(html, { fragment = false } = {}) {
    calls.load++;
    const $ = load(html, null, !fragment);
    return { quirks: 0, children: $.root()[0].children.map(convert) };
}
