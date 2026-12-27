// The cheerio-shaped surface. Everything except selecting and serializing reads the node table.
import { parse, readTable, select, serialize, STRIDE, ParserError, SelectorError } from './core.js';

export { ParserError, SelectorError };

const DOCUMENT = 0;
const ELEMENT = 1;
const TEXT = 2;
const COMMENT = 3;
const DOCTYPE = 4;
const FRAGMENT = 5;
const PI = 6;
const TYPES = ['root', 'tag', 'text', 'comment', 'directive', 'root', 'directive'];
// cheerio answers the attribute's own name for these
const BOOLEAN = /^(?:autofocus|autoplay|async|checked|controls|defer|disabled|hidden|loop|multiple|open|readonly|required|scoped|selected)$/i;

/**
 * cheerio's find() reads a selector as relative to each element: in find('div p') the div has to
 * be inside it too. A selector with no combinator means the same either way, and is left alone.
 */
function scoped(css) {
  if (!/[\s>+~,]/.test(css.trim())) return css;
  const parts = [];
  let depth = 0;
  let quote = '';
  let start = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '\\') i++;
    else if (quote) quote = c === quote ? '' : quote;
    else if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0) {
      parts.push(css.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(css.slice(start));
  // an empty part is left empty, so that it is still refused
  return parts.map((p) => (p.trim() === '' || p.includes(':scope') ? p : `:scope ${p.trim()}`)).join(',');
}

/**
 * A string of its own. The table's strings are one per document, and engines make a slice of a
 * long string point into it, so a caller keeping one href would keep the whole page's strings.
 * The round trip through JSON is the cheapest copy that both V8 and JavaScriptCore really make.
 */
const own = (s) => JSON.parse(JSON.stringify(s));

class Document {
  #table;
  #nodes = new Map();
  #previous;

  constructor(source) {
    this.source = source;
  }

  get table() {
    return (this.#table ??= readTable(this.source));
  }

  node(row) {
    let node = this.#nodes.get(row);
    if (node === undefined) this.#nodes.set(row, (node = new Node(this, row)));
    return node;
  }

  kind(row) {
    return this.table.nodes[row * STRIDE] & 15;
  }

  parent(row) {
    return this.table.nodes[row * STRIDE + 1];
  }

  /** The row after the subtree of `row`. */
  end(row) {
    return this.table.nodes[row * STRIDE + 2];
  }

  children(row) {
    const out = [];
    for (let child = row + 1, end = this.end(row); child < end; child = this.end(child)) out.push(child);
    return out;
  }

  next(row) {
    const after = this.end(row);
    return row !== 0 && after < this.end(this.parent(row)) ? after : -1;
  }

  prev(row) {
    // the table only links forwards; one pass the first time anyone walks backwards
    if (this.#previous === undefined) {
      const { count } = this.table;
      this.#previous = new Int32Array(count).fill(-1);
      for (let at = 1; at < count; at++) {
        const after = this.next(at);
        if (after >= 0) this.#previous[after] = at;
      }
    }
    return this.#previous[row];
  }

  text(row) {
    const { nodes, text, other } = this.table;
    const kind = this.kind(row);
    if (kind === COMMENT || kind === PI || kind === DOCTYPE) {
      const at = nodes[row * STRIDE + 4];
      return own(other.slice(at, at + nodes[row * STRIDE + 5]));
    }
    return own(text.slice(nodes[row * STRIDE + 3], nodes[this.end(row) * STRIDE + 3]));
  }

  name(row) {
    return this.kind(row) === ELEMENT ? this.table.names[this.table.nodes[row * STRIDE + 4]] : undefined;
  }

  attr(row, name) {
    const { nodes, attrs, names, other } = this.table;
    for (let a = nodes[row * STRIDE + 6] * 3, end = nodes[(row + 1) * STRIDE + 6] * 3; a < end; a += 3) {
      if (names[attrs[a]] === name) return own(other.slice(attrs[a + 1], attrs[a + 1] + attrs[a + 2]));
    }
    return undefined;
  }

  attribs(row) {
    const { nodes, attrs, names, other } = this.table;
    const out = Object.create(null);
    for (let a = nodes[row * STRIDE + 6] * 3, end = nodes[(row + 1) * STRIDE + 6] * 3; a < end; a += 3) {
      out[names[attrs[a]]] = own(other.slice(attrs[a + 1], attrs[a + 1] + attrs[a + 2]));
    }
    return out;
  }
}

/** A read-only node, with the property names of cheerio's (domhandler) nodes. */
export class Node {
  #doc;
  #row;

  constructor(doc, row) {
    this.#doc = doc;
    this.#row = row;
  }

  static unwrap(node) {
    return [node.#doc, node.#row];
  }

  #at(row) {
    return row < 0 ? null : this.#doc.node(row);
  }

  get type() {
    const name = this.name;
    return name === 'script' || name === 'style' ? name : TYPES[this.#doc.kind(this.#row)];
  }
  get name() {
    return this.#doc.name(this.#row);
  }
  get tagName() {
    return this.name;
  }
  get namespace() {
    const ns = this.#doc.table.nodes[this.#row * STRIDE] >> 4;
    return ['http://www.w3.org/1999/xhtml', 'http://www.w3.org/2000/svg', 'http://www.w3.org/1998/Math/MathML'][ns];
  }
  get data() {
    const kind = this.#doc.kind(this.#row);
    return kind === TEXT || kind === COMMENT || kind === PI || kind === DOCTYPE ? this.#doc.text(this.#row) : undefined;
  }
  get attribs() {
    return this.#doc.kind(this.#row) === ELEMENT ? this.#doc.attribs(this.#row) : undefined;
  }
  get parent() {
    return this.#row === 0 ? null : this.#at(this.#doc.parent(this.#row));
  }
  get children() {
    return this.#doc.children(this.#row).map((row) => this.#doc.node(row));
  }
  get firstChild() {
    return this.#at(this.#doc.end(this.#row) > this.#row + 1 ? this.#row + 1 : -1);
  }
  get next() {
    return this.#at(this.#doc.next(this.#row));
  }
  get prev() {
    return this.#at(this.#doc.prev(this.#row));
  }
  get nextSibling() {
    return this.next;
  }
  get previousSibling() {
    return this.prev;
  }
}

export class Selection {
  #doc;
  #rows;

  constructor(doc, rows) {
    this.#doc = doc;
    this.#rows = rows;
    this.length = rows.length;
    // indexed access, as cheerio has; a node is only a row number until something is read from it
    for (let i = 0; i < rows.length; i++) this[i] = doc.node(rows[i]);
  }

  #make(rows) {
    return new Selection(this.#doc, rows);
  }

  /** Document order, without repeats. */
  #sorted(rows) {
    return this.#make([...new Set(rows)].sort((a, b) => a - b));
  }

  #matching(css) {
    return new Set(select(this.#doc.source, css));
  }

  toArray() {
    return this.#rows.map((row) => this.#doc.node(row));
  }
  get(i) {
    if (i === undefined) return this.toArray();
    const row = this.#rows.at(i);
    return row === undefined ? undefined : this.#doc.node(row);
  }
  [Symbol.iterator]() {
    return this.toArray()[Symbol.iterator]();
  }
  each(fn) {
    for (let i = 0; i < this.#rows.length; i++) {
      const node = this.#doc.node(this.#rows[i]);
      if (fn.call(node, i, node) === false) break;
    }
    return this;
  }
  map(fn) {
    const out = [];
    for (let i = 0; i < this.#rows.length; i++) {
      const node = this.#doc.node(this.#rows[i]);
      const value = fn.call(node, i, node);
      if (value !== null && value !== undefined) out.push(...(Array.isArray(value) ? value : [value]));
    }
    return { length: out.length, get: (i) => (i === undefined ? out : out.at(i)), toArray: () => out };
  }

  eq(i) {
    const row = this.#rows.at(i);
    return this.#make(row === undefined ? [] : [row]);
  }
  first() {
    return this.eq(0);
  }
  last() {
    return this.eq(-1);
  }

  find(css) {
    css = scoped(css);
    const found = [];
    for (const row of this.#rows) for (const match of select(this.#doc.source, css, row)) found.push(match);
    return this.#rows.length > 1 ? this.#sorted(found) : this.#make(found);
  }
  filter(test) {
    if (typeof test === 'function') {
      return this.#make(this.#rows.filter((row, i) => test.call(this.#doc.node(row), i, this.#doc.node(row))));
    }
    const matching = this.#matching(test);
    return this.#make(this.#rows.filter((row) => matching.has(row)));
  }
  is(css) {
    const matching = this.#matching(css);
    return this.#rows.some((row) => matching.has(row));
  }

  children(css) {
    const out = this.#sorted(
      this.#rows.flatMap((row) => this.#doc.children(row).filter((c) => this.#doc.kind(c) === ELEMENT)),
    );
    return css ? out.filter(css) : out;
  }
  parent(css) {
    const doc = this.#doc;
    const out = this.#sorted(
      this.#rows.filter((row) => row !== 0 && doc.kind(doc.parent(row)) === ELEMENT).map((row) => doc.parent(row)),
    );
    return css ? out.filter(css) : out;
  }
  closest(css) {
    const matching = this.#matching(css);
    const out = [];
    for (let row of this.#rows) {
      while (row !== 0 && !matching.has(row)) row = this.#doc.parent(row);
      if (row !== 0) out.push(row);
    }
    return this.#sorted(out);
  }
  #sibling(step, css) {
    const out = [];
    for (const start of this.#rows) {
      let row = this.#doc[step](start);
      while (row >= 0 && this.#doc.kind(row) !== ELEMENT) row = this.#doc[step](row);
      if (row >= 0) out.push(row);
    }
    const found = this.#sorted(out);
    return css ? found.filter(css) : found;
  }
  next(css) {
    return this.#sibling('next', css);
  }
  prev(css) {
    return this.#sibling('prev', css);
  }

  text() {
    let out = '';
    for (const row of this.#rows) out += this.#doc.text(row);
    return out;
  }
  attr(name) {
    const row = this.#rows[0];
    if (row === undefined || this.#doc.kind(row) !== ELEMENT) return undefined;
    if (name === undefined) return this.#doc.attribs(row);
    if (arguments.length > 1) throw new ParserError('documents are read-only: attr() cannot set');
    const value = this.#doc.attr(row, name);
    return value !== undefined && BOOLEAN.test(name) ? name : value;
  }
  hasClass(name) {
    return this.#rows.some((row) => {
      const value = this.#doc.kind(row) === ELEMENT ? this.#doc.attr(row, 'class') : undefined;
      return value !== undefined && value.split(/[\t\n\f\r ]+/).includes(name);
    });
  }
  /** Inner HTML of the first element. */
  html() {
    const row = this.#rows[0];
    return row === undefined ? null : serialize(this.#doc.source, row, false);
  }
  /** Outer HTML of every element. */
  toString() {
    return this.#rows.map((row) => serialize(this.#doc.source, row, true)).join('');
  }
}

/**
 * @param {string | Uint8Array | ArrayBuffer} input text, or bytes whose encoding is sniffed
 * @param {null} [options] reserved, for cheerio's argument order
 * @param {boolean} [isDocument] false parses a fragment, with no html/head/body added
 */
export function load(input, options, isDocument = true) {
  const doc = new Document(parse(input, !isDocument));
  const top = () => (isDocument ? 0 : 1);

  function $(what, context) {
    if (typeof what === 'string') {
      if (/^\s*</.test(what)) throw new ParserError('creating elements from HTML is not supported');
      if (context === undefined) return new Selection(doc, select(doc.source, what));
      return $(context).find(what);
    }
    if (what instanceof Selection) return what;
    if (what === undefined || what === null) return new Selection(doc, []);
    const nodes = what instanceof Node ? [what] : Array.from(what);
    return new Selection(
      doc,
      nodes.map((node) => {
        const [owner, row] = Node.unwrap(node);
        if (owner !== doc) throw new ParserError('that node belongs to another document');
        return row;
      }),
    );
  }

  $.root = () => new Selection(doc, [top()]);
  $.text = (selection) => (selection ?? $.root()).text();
  $.html = (what) => {
    if (what === undefined) return serialize(doc.source, top(), false);
    return $(what).toString();
  };
  /** The flat node table, for walking a whole document without an object per node. */
  $.table = () => doc.table;
  return $;
}
