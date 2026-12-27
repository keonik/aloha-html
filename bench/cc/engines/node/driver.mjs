// parse5 and cheerio drivers for bench/cc; see bench/cc/PROTOCOL.md.
import { readFileSync, writeSync } from 'node:fs';
import * as cheerio from 'cheerio';
import * as parse5 from 'parse5';

const [engine, mode, file, ...rest] = process.argv.slice(2);
const options = { scriptingEnabled: false };
const isCheerio = engine === 'cheerio';
const parse = (bytes) => isCheerio ? cheerio.load(bytes.toString('utf8'), options) : parse5.parse(bytes.toString('utf8'), options);

function print(s) {
  const buf = Buffer.from(s + '\n');
  for (let at = 0; at < buf.length; ) {
    try { at += writeSync(1, buf, at); } catch (e) { if (e.code !== 'EAGAIN') throw e; }
  }
}

const tally = (found) => ({ count: found.length, bytes: found.reduce((n, s) => n + Buffer.byteLength(s), 0) });
const rowsTally = (rows) => tally(rows.flat());

/** Every node under `root` in document order; template contents are not part of the tree. */
function walk(root, visit) {
  const stack = [[root, false]];
  while (stack.length) {
    const [node, inTable] = stack.pop();
    visit(node, inTable);
    const children = node.childNodes;
    if (children) for (let i = children.length - 1; i >= 0; i--) stack.push([children[i], inTable || node.tagName === 'table']);
  }
}

const attr = (el, name) => el.attrs.find((a) => a.name === name && !a.namespace)?.value;

const work = isCheerio ? {
  links: ($) => tally($('a[href]').map((_, e) => $(e).attr('href')).get()),
  tables: ($) => rowsTally($('table tr').toArray().map((tr) => $(tr).children('td, th').toArray().map((c) => $(c).text()))),
  select: ($) => tally([
    ...$('title').toArray().map((e) => $(e).text()),
    ...$('meta[property^="og:"]').toArray().map((e) => $(e).attr('content') ?? ''),
    ...$('h1, h2, h3').toArray().map((e) => $(e).text()),
    ...$('img[src]').toArray().map((e) => $(e).attr('src')),
    ...$('script[type="application/ld+json"]').toArray().map((e) => $(e).text()),
  ]),
} : {
  links: (doc) => {
    const found = [];
    walk(doc, (node) => {
      if (node.tagName === 'a') {
        const href = attr(node, 'href');
        if (href !== undefined) found.push(href);
      }
    });
    return tally(found);
  },
  tables: (doc) => {
    const rows = [];
    walk(doc, (node, inTable) => {
      if (inTable && node.tagName === 'tr') {
        rows.push(node.childNodes.filter((c) => c.tagName === 'td' || c.tagName === 'th').map((cell) => {
          let text = '';
          walk(cell, (n) => { if (n.nodeName === '#text') text += n.value; });
          return text;
        }));
      }
    });
    return rowsTally(rows);
  },
};
const none = () => ({ count: 0, bytes: 0 });
const now = () => process.hrtime.bigint();

/** The html5lib tree-construction format, iteratively: nesting depth is the page's choice. */
function dump(doc) {
  const NS = { 'http://www.w3.org/2000/svg': 'svg ', 'http://www.w3.org/1998/Math/MathML': 'math ' };
  const ATTR_NS = { 'http://www.w3.org/1999/xlink': 'xlink ', 'http://www.w3.org/XML/1998/namespace': 'xml ', 'http://www.w3.org/2000/xmlns/': 'xmlns ' };
  const out = [];
  const stack = [];
  const line = (depth, s) => out.push('| ' + '  '.repeat(depth) + s + '\n');
  const children = (node, depth) => { for (let i = node.childNodes.length - 1; i >= 0; i--) stack.push([node.childNodes[i], depth]); };
  children(doc, 0);
  while (stack.length) {
    const [node, depth] = stack.pop();
    if (node === null) line(depth, 'content');
    else if (node.nodeName === '#documentType') {
      const ids = node.publicId || node.systemId ? ` "${node.publicId}" "${node.systemId}"` : '';
      line(depth, `<!DOCTYPE ${node.name}${ids}>`);
    } else if (node.nodeName === '#text') line(depth, `"${node.value}"`);
    else if (node.nodeName === '#comment') line(depth, `<!-- ${node.data} -->`);
    else {
      line(depth, `<${NS[node.namespaceURI] ?? ''}${node.tagName}>`);
      node.attrs
        .map((a) => `${ATTR_NS[a.namespace] ?? ''}${a.name}="${a.value}"`)
        .map((s) => Buffer.from(s))
        .sort(Buffer.compare)
        .forEach((s) => line(depth + 1, s.toString()));
      // pushed first, so visited after the contents
      children(node, depth + 1);
      if (node.content) {
        children(node.content, depth + 2);
        stack.push([null, depth + 1]);
      }
    }
  }
  return out.join('');
}

if (mode === 'dump') {
  const buf = Buffer.from(dump(parse(readFileSync(file))));
  for (let at = 0; at < buf.length; ) {
    try { at += writeSync(1, buf, at); } catch (e) { if (e.code !== 'EAGAIN') throw e; }
  }
} else if (mode === 'once') {
  const bytes = readFileSync(file);
  const what = work[rest[0]] ?? none;
  const start = now();
  const doc = parse(bytes);
  const parsed = now();
  const t = what(doc);
  print(`t 0 ${parsed - start} ${now() - parsed} ${t.count}`);
} else {
  const pages = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((p) => readFileSync(p));
  const [warm, timed] = rest.map(Number);
  let sink;
  for (let pass = 0; pass < warm + timed; pass++) {
    const tag = pass < warm ? 'w' : 't';
    pages.forEach((bytes, i) => {
      if (mode === 'parse') {
        const start = now();
        sink = parse(bytes);
        sink = undefined;
        print(`${tag} ${i} ${now() - start}`);
        return;
      }
      const t0 = now();
      const doc = parse(bytes);
      const t1 = now();
      const a = work.links(doc);
      const t2 = now();
      const b = work.tables(doc);
      const t3 = now();
      const c = work.select?.(doc);
      const t4 = now();
      print(`${tag} ${i} ${t1 - t0} ${t2 - t1} ${t3 - t2} ${c ? t4 - t3 : 0} ${a.count} ${a.bytes} ${b.count} ${b.bytes} ${c?.count ?? -1} ${c?.bytes ?? -1}`);
    });
  }
}
