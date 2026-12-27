// The cheerio-shaped surface. Everything except selecting and serializing reads the node table.
import { parse, readTable, serialize, STRIDE, ParserError, ReadOnlyError, SelectorError } from './core.js';
import { query, among } from './jquery.js';

export { ParserError, ReadOnlyError, SelectorError };

const DOCUMENT = 0;
const ELEMENT = 1;
const TEXT = 2;
const COMMENT = 3;
const DOCTYPE = 4;
const FRAGMENT = 5;
const PI = 6;
const TYPES = ['root', 'tag', 'text', 'comment', 'directive', 'root', 'directive'];
// cheerio's own definition of option:selected
const SELECTED = 'option:is([selected], select:not([multiple]):not(:has(> option[selected])) > :first-of-type)';

/** data() reads as cheerio's does. */
function dataValue(text) {
  if (text === 'null') return null;
  if (text === 'true') return true;
  if (text === 'false') return false;
  const number = Number(text);
  if (text === String(number)) return number;
  if (/^{[^]*}$|^\[[^]*]$/.test(text)) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  return text;
}

// cheerio answers the attribute's own name for these
const BOOLEAN = /^(?:autofocus|autoplay|async|checked|controls|defer|disabled|hidden|loop|multiple|open|readonly|required|scoped|selected)$/i;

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

  /** An attribute as cheerio answers it, with the defaults it takes from the DOM. */
  value(row, name) {
    const found = this.attr(row, name);
    if (found !== undefined) return BOOLEAN.test(name) ? name : found;
    if (name !== 'value') return undefined;
    const tag = this.name(row);
    if (tag === 'option') return this.text(row);
    if (tag === 'input' && /^(?:radio|checkbox)$/.test(this.attr(row, 'type'))) return 'on';
    return undefined;
  }

  /** The parent if it is an element, else -1. */
  parentElement(row) {
    if (row === 0) return -1;
    const up = this.parent(row);
    return this.kind(up) === ELEMENT ? up : -1;
  }

  /** The following (or preceding) element siblings of `row`, nearest first. */
  *siblingsFrom(row, step) {
    for (let at = this[step](row); at >= 0; at = this[step](at)) {
      if (this.kind(at) === ELEMENT) yield at;
    }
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
  /** The selection this one was made from, for end(). */
  #from;

  constructor(doc, rows, from) {
    this.#doc = doc;
    this.#rows = rows;
    this.#from = from;
    this.length = rows.length;
    // indexed access, as cheerio has; a node is only a row number until something is read from it
    for (let i = 0; i < rows.length; i++) this[i] = doc.node(rows[i]);
  }

  #make(rows) {
    return new Selection(this.#doc, rows, this);
  }

  /** Document order, without repeats. */
  #sorted(rows) {
    return this.#make([...new Set(rows)].sort((a, b) => a - b));
  }

  /** Without repeats, first occurrence first, as most of cheerio's traversals have it. */
  #unique(rows) {
    return this.#make([...new Set(rows)]);
  }

  /** The rows of a node, a selection or a list of nodes of this document. */
  #rowsOf(what) {
    if (what instanceof Selection) {
      if (what.#doc !== this.#doc) throw new ParserError('that selection belongs to another document');
      return what.#rows;
    }
    return (what instanceof Node ? [what] : Array.from(what)).map((node) => {
      const [owner, row] = Node.unwrap(node);
      if (owner !== this.#doc) throw new ParserError('that node belongs to another document');
      return row;
    });
  }

  /** A test of rows from a selector, function, node or selection, as filter() takes. */
  #keep(match) {
    if (typeof match === 'string') {
      const kept = among(this.#doc, this.#rows, match);
      return (row) => kept.has(row);
    }
    if (typeof match === 'function') {
      return (row, i) => match.call(this.#doc.node(row), i, this.#doc.node(row));
    }
    const rows = new Set(this.#rowsOf(match));
    return (row) => rows.has(row);
  }

  #filtered(css) {
    return css ? this.filter(css) : this;
  }

  toArray() {
    return this.#rows.map((row) => this.#doc.node(row));
  }
  get(i) {
    if (i === undefined || i === null) return this.toArray();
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
      if (value === null || value === undefined) continue;
      if (Array.isArray(value)) for (const one of value) out.push(one);
      else out.push(value);
    }
    return { length: out.length, get: (i) => (i === undefined ? out : out.at(i)), toArray: () => out };
  }

  eq(i) {
    i = +i;
    if (i === 0 && this.length <= 1) return this;
    const row = this.#rows.at(i);
    return this.#make(row === undefined ? [] : [row]);
  }
  first() {
    return this.length > 1 ? this.#make([this.#rows[0]]) : this;
  }
  last() {
    return this.length > 0 ? this.#make([this.#rows[this.length - 1]]) : this;
  }
  slice(start, end) {
    return this.#make(this.#rows.slice(start, end));
  }
  end() {
    return this.#from ?? new Selection(this.#doc, []);
  }
  add(what, context) {
    let rows;
    if (typeof what === 'string') {
      if (/^\s*</.test(what)) throw new ReadOnlyError('adding new elements');
      let within;
      if (context !== undefined) within = typeof context === 'string' ? query(this.#doc, context) : this.#rowsOf(context);
      rows = query(this.#doc, what, within);
    } else {
      rows = this.#rowsOf(what);
    }
    return this.#sorted([...this.#rows, ...rows]);
  }
  /** Where the first element is among its siblings, or where a node is in this selection. */
  index(what) {
    const first = this.#rows[0];
    if (typeof what === 'string') return query(this.#doc, what).indexOf(first);
    if (what !== undefined && what !== null) return this.#rows.indexOf(this.#rowsOf(what)[0]);
    if (first === undefined) return -1;
    const up = this.#doc.parentElement(first);
    if (up < 0) return -1;
    return this.#doc.children(up).filter((row) => this.#doc.kind(row) === ELEMENT).indexOf(first);
  }

  find(what) {
    if (what === undefined || what === null || what === '') return this.#make([]);
    if (typeof what !== 'string') {
      const doc = this.#doc;
      return this.#make(this.#rowsOf(what).filter((row) => this.#rows.some((c) => row > c && row < doc.end(c))));
    }
    return this.#make(query(this.#doc, what, this.#rows));
  }
  filter(match) {
    return this.#make(this.#rows.filter(this.#keep(match)));
  }
  not(match) {
    const excluded = this.#keep(match);
    return this.#make(this.#rows.filter((row, i) => !excluded(row, i)));
  }
  has(what) {
    if (typeof what === 'string') return this.filter(`:has(${what})`);
    const doc = this.#doc;
    const rows = this.#rowsOf(what);
    return this.#make(this.#rows.filter((c) => rows.some((row) => row > c && row < doc.end(c))));
  }
  is(match) {
    if (match === undefined || match === null) return false;
    const elements = this.#rows.filter((row) => typeof match !== 'string' || this.#doc.kind(row) === ELEMENT);
    return elements.some(this.#keep(match));
  }

  children(css) {
    const doc = this.#doc;
    const out = [];
    for (const row of this.#rows) {
      for (const child of doc.children(row)) if (doc.kind(child) === ELEMENT) out.push(child);
    }
    return this.#unique(out).#filtered(css);
  }
  /** Every child node, text and comments included. */
  contents() {
    const out = [];
    for (const row of this.#rows) for (const child of this.#doc.children(row)) out.push(child);
    return this.#make(out);
  }
  parent(css) {
    const out = [];
    for (const row of this.#rows) {
      const up = this.#doc.parentElement(row);
      if (up >= 0) out.push(up);
    }
    return this.#unique(out).#filtered(css);
  }
  /** Ancestors, nearest first; from several elements, last in the document first. */
  #ancestors(stop, css) {
    const out = [];
    for (const start of this.#rows) {
      for (let up = this.#doc.parentElement(start); up >= 0 && !stop?.(up); up = this.#doc.parentElement(up)) {
        out.push(up);
      }
    }
    let found = css ? this.#make(out).filter(css).#rows : out;
    if (this.length > 1) found = [...new Set(found)].sort((a, b) => b - a);
    return this.#make(found);
  }
  parents(css) {
    return this.#ancestors(undefined, css);
  }
  parentsUntil(until, css) {
    let stop;
    if (typeof until === 'string') {
      const matching = new Set(query(this.#doc, until));
      stop = (row) => matching.has(row);
    } else if (typeof until === 'function') {
      stop = (row) => until.call(this.#doc.node(row), 0, this.#doc.node(row));
    } else if (until !== undefined && until !== null) {
      const rows = new Set(this.#rowsOf(until));
      stop = (row) => rows.has(row);
    }
    return this.#ancestors(stop, css);
  }
  closest(match) {
    if (!match) return this.#make([]);
    let matches;
    if (typeof match === 'string') {
      const matching = new Set(query(this.#doc, match));
      matches = (row) => matching.has(row);
    } else {
      matches = this.#keep(match);
    }
    const out = [];
    for (let row of this.#rows) {
      if (this.#doc.kind(row) !== ELEMENT && row !== 0) row = this.#doc.parent(row);
      for (; row > 0 && this.#doc.kind(row) === ELEMENT; row = this.#doc.parent(row)) {
        if (matches(row, 0)) {
          out.push(row);
          break;
        }
      }
    }
    return this.#unique(out);
  }

  /** The nearest element sibling of each. */
  #adjacent(step, css) {
    const out = [];
    for (const row of this.#rows) {
      const found = this.#doc.siblingsFrom(row, step).next();
      if (!found.done) out.push(found.value);
    }
    return this.#make(out).#filtered(css);
  }
  /** Every element sibling in one direction. */
  #allOn(step, css) {
    const out = new Set();
    for (const row of this.#rows) for (const at of this.#doc.siblingsFrom(row, step)) out.add(at);
    return this.#make([...out]).#filtered(css);
  }
  next(css) {
    return this.#adjacent('next', css);
  }
  prev(css) {
    return this.#adjacent('prev', css);
  }
  nextAll(css) {
    return this.#allOn('next', css);
  }
  prevAll(css) {
    return this.#allOn('prev', css);
  }
  siblings(css) {
    const doc = this.#doc;
    const out = [];
    for (const row of this.#rows) {
      if (row === 0) continue;
      for (const at of doc.children(doc.parent(row))) if (at !== row && doc.kind(at) === ELEMENT) out.push(at);
    }
    const found = css ? this.#make(out).filter(css).#rows : out;
    return this.#sorted(found);
  }

  text(value) {
    if (value !== undefined) throw new ReadOnlyError('text(value)');
    let out = '';
    for (const row of this.#rows) {
      const kind = this.#doc.kind(row);
      // as textContent: comments and doctypes have data, but no text
      if (kind !== COMMENT && kind !== PI && kind !== DOCTYPE) out += this.#doc.text(row);
    }
    return out;
  }
  attr(name, value) {
    if (value !== undefined || (name !== null && typeof name === 'object')) throw new ReadOnlyError('attr(name, value)');
    const row = this.#rows[0];
    if (row === undefined || this.#doc.kind(row) !== ELEMENT) return undefined;
    return name === undefined ? this.#doc.attribs(row) : this.#doc.value(row, name);
  }
  /** `data-*` attributes of the first element, with numbers, booleans and JSON read as such. */
  data(name, value) {
    if (value !== undefined || (name !== null && typeof name === 'object')) throw new ReadOnlyError('data(name, value)');
    const row = this.#rows[0];
    if (row === undefined || this.#doc.kind(row) !== ELEMENT) return undefined;
    if (name === undefined || name === null) {
      const all = {};
      for (const [key, text] of Object.entries(this.#doc.attribs(row))) {
        if (key.startsWith('data-')) {
          all[key.slice(5).replace(/[._-](\w|$)/g, (_, c) => c.toUpperCase())] = dataValue(text);
        }
      }
      return all;
    }
    const text = this.#doc.attr(row, `data-${name.replace(/[A-Z]/g, '-$&').toLowerCase()}`);
    return text === undefined ? undefined : dataValue(text);
  }
  /** The value of the first element, if it is a form control. */
  val(value) {
    if (value !== undefined) throw new ReadOnlyError('val(value)');
    const row = this.#rows[0];
    if (row === undefined || this.#doc.kind(row) !== ELEMENT) return undefined;
    switch (this.#doc.name(row)) {
      case 'textarea':
        return this.text();
      case 'select': {
        const options = this.find(SELECTED);
        return this.attr('multiple') !== undefined
          ? options.#rows.map((option) => this.#doc.text(option))
          : options.attr('value');
      }
      case 'button':
      case 'input':
      case 'option':
        return this.attr('value');
      default:
        return undefined;
    }
  }
  hasClass(name) {
    return this.#rows.some((row) => {
      const value = this.#doc.kind(row) === ELEMENT ? this.#doc.attr(row, 'class') : undefined;
      return value !== undefined && value.split(/[\t\n\f\r ]+/).includes(name);
    });
  }
  /** Inner HTML of the first element. */
  html(value) {
    if (value !== undefined) throw new ReadOnlyError('html(value)');
    const row = this.#rows[0];
    return row === undefined ? null : serialize(this.#doc.source, row, false);
  }
  /** Outer HTML of every element. */
  toString() {
    return this.#rows.map((row) => serialize(this.#doc.source, row, true)).join('');
  }
}

// what cheerio has that would change the document: saying so beats "is not a function"
for (const name of [
  'addClass', 'after', 'append', 'appendTo', 'before', 'clone', 'empty', 'insertAfter', 'insertBefore',
  'prepend', 'prependTo', 'remove', 'removeAttr', 'removeClass', 'replaceWith', 'toggleClass', 'unwrap',
  'wrap', 'wrapAll', 'wrapInner',
]) {
  Object.defineProperty(Selection.prototype, name, {
    value() {
      throw new ReadOnlyError(`${name}()`);
    },
    writable: true,
    configurable: true,
  });
}

/**
 * @param {string | Uint8Array | ArrayBuffer} input text, or bytes whose encoding is sniffed
 * @param {null} [options] reserved, for cheerio's argument order
 * @param {boolean} [isDocument] false parses a fragment, with no html/head/body added
 */
export function load(input, options, isDocument = true) {
  const doc = new Document(parse(input, !isDocument));
  const top = () => (isDocument ? 0 : 1);

  const root = () => new Selection(doc, [top()]);

  function $(what, context) {
    if (typeof what === 'string') {
      if (/^\s*</.test(what)) throw new ReadOnlyError('creating elements from HTML');
      if (context === undefined) return new Selection(doc, query(doc, what), root());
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

  $.root = root;
  $.text = (selection) => (selection ?? $.root()).text();
  $.html = (what) => {
    if (what === undefined) return serialize(doc.source, top(), false);
    return $(what).toString();
  };
  /** The flat node table, for walking a whole document without an object per node. */
  $.table = () => doc.table;
  return $;
}
