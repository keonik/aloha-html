import { readFileSync, readdirSync } from 'node:fs';

const [engine, dir] = process.argv.slice(2);
const NS = { 'http://www.w3.org/2000/svg': 'svg ', 'http://www.w3.org/1998/Math/MathML': 'math ' };
let dump;
const line = (out, d, s) => out.push('| ' + '  '.repeat(d) + s);
const element = (out, d, prefix, name, attrs) => {
  line(out, d, `<${prefix}${name}>`);
  for (const [k, v] of attrs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))) line(out, d + 1, `${k}="${v}"`);
  if (name === 'template' && !prefix) { line(out, d + 1, 'content'); return d + 2; }
  return d + 1;
};
const doctype = (name, pub, sys) => `<!DOCTYPE ${name ?? ''}${pub || sys ? ` "${pub ?? ''}" "${sys ?? ''}"` : ''}>`;

if (engine === 'parse5') {
  const parse5 = await import('parse5');
  const walk = (out, n, d) => {
    if (n.nodeName === '#text') line(out, d, `"${n.value}"`);
    else if (n.nodeName === '#comment') line(out, d, `<!-- ${n.data} -->`);
    else if (n.nodeName === '#documentType') line(out, d, doctype(n.name, n.publicId, n.systemId));
    else {
      const inner = element(out, d, NS[n.namespaceURI] ?? '', n.tagName, n.attrs.map((a) => [a.prefix ? `${a.prefix} ${a.name}` : a.name, a.value]));
      for (const c of (n.content ?? n).childNodes) walk(out, c, inner);
    }
  };
  dump = (s, out) => parse5.parse(s, { scriptingEnabled: false }).childNodes.forEach((c) => walk(out, c, 0));
} else if (engine === 'cheerio' || engine === 'htmlparser2') {
  const lib = await import(engine);
  const walk = (out, n, d) => {
    if (n.type === 'text') line(out, d, `"${n.data}"`);
    else if (n.type === 'comment') line(out, d, `<!-- ${n.data} -->`);
    else if (n.type === 'directive') {
      line(out, d, n['x-name'] !== undefined ? doctype(n['x-name'], n['x-publicId'], n['x-systemId'])
        : `<${n.data.replace(/^!doctype\s+/i, '!DOCTYPE ')}>`);
    } else if (n.type === 'root') n.children.forEach((c) => walk(out, c, d));
    else if (n.children) {
      const inner = element(out, d, NS[n.namespace] ?? '', n.name,
        Object.entries(n.attribs).map(([k, v]) => [n['x-attribsPrefix']?.[k] ? `${n['x-attribsPrefix'][k]} ${k}` : k, v]));
      for (const c of n.children) walk(out, c, inner);
    }
  };
  dump = engine === 'cheerio'
    ? (s, out) => lib.load(s, { scriptingEnabled: false }).root()[0].children.forEach((c) => walk(out, c, 0))
    : (s, out) => lib.parseDocument(s).children.forEach((c) => walk(out, c, 0));
} else if (engine === 'node-html-parser') {
  const { parse } = await import('node-html-parser');
  const walk = (out, n, d) => {
    if (n.nodeType === 3) line(out, d, `"${n.text}"`);
    else if (n.nodeType === 8) line(out, d, `<!-- ${n.rawText} -->`);
    else {
      const inner = element(out, d, '', (n.rawTagName ?? '').toLowerCase(), Object.entries(n.attributes));
      for (const c of n.childNodes) walk(out, c, inner);
    }
  };
  dump = (s, out) => parse(s, { comment: true, blockTextElements: { script: true, noscript: true, style: true } })
    .childNodes.forEach((c) => walk(out, c, 0));
} else {
  let parseDom;
  if (engine === 'jsdom') {
    const { JSDOM } = await import('jsdom');
    parseDom = (s) => new JSDOM(s).window.document;
  } else {
    const { Window } = await import('happy-dom');
    const window = new Window({ settings: { disableJavaScriptEvaluation: true, disableJavaScriptFileLoading: true, disableCSSFileLoading: true, disableIframePageLoading: true } });
    const parser = new window.DOMParser();
    parseDom = (s) => parser.parseFromString(s, 'text/html');
  }
  const walk = (out, n, d) => {
    if (n.nodeType === 3) line(out, d, `"${n.data}"`);
    else if (n.nodeType === 8) line(out, d, `<!-- ${n.data} -->`);
    else if (n.nodeType === 10) line(out, d, doctype(n.name, n.publicId, n.systemId));
    else if (n.nodeType === 1) {
      const inner = element(out, d, NS[n.namespaceURI] ?? '', n.localName,
        Array.from(n.attributes, (a) => [a.prefix ? `${a.prefix} ${a.localName}` : a.name, a.value]));
      const from = n.localName === 'template' && n.content ? n.content : n;
      for (const c of from.childNodes) walk(out, c, inner);
    }
  };
  dump = (s, out) => parseDom(s).childNodes.forEach((c) => walk(out, c, 0));
}

const n = readdirSync(dir).filter((f) => f.endsWith('.html')).length;
const results = [];
for (let i = 0; i < n; i++) {
  const out = [];
  try { dump(readFileSync(`${dir}/${i}.html`, 'utf8'), out); results.push(out.join('\n')); }
  catch (e) { results.push(`ERROR ${e.name}`); }
}
process.stdout.write(results.join('\x01\x02NEXT\x02\x01'), () => process.exit(0));
