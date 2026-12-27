// Every read-only method and jQuery selector, against cheerio, on real pages. Needs `npm ci` in
// ../bench and the pages from ../../../bench/fetch.sh.
//   node test/compare-cheerio.js [page.html ...]
import { readdirSync, readFileSync } from 'node:fs';
import * as cheerio from '../bench/node_modules/cheerio/dist/esm/index.js';
import { load } from '../src/node.js';

const corpus = new URL('../../../bench/corpus/', import.meta.url);
const pages = process.argv.length > 2 ? process.argv.slice(2) : readdirSync(corpus).filter((f) => f.endsWith('.html'));

// what a selection is, in terms that do not depend on the library
const seen = ($, s) =>
  s.toArray().slice(0, 400).map((n) => {
    const e = $(n);
    return n.type === 'text' || n.type === 'comment'
      ? `${n.type}:${n.data.slice(0, 40)}`
      : `${n.tagName ?? n.type}|${e.attr('id')}|${e.attr('class')}|${e.attr('href')}|${e.text().slice(0, 30)}`;
  });
const of = ($, s) => [s.length, seen($, s)];

// some elements from all over the page, then each method from them
const starts = ['a', 'li', 'td', 'h2', 'p', 'input', 'option', 'div div'];
const one = (s) => s.eq(Math.floor(s.length / 2));
const few = (s) => s.filter((i) => i % 7 === 0).slice(0, 25);
const methods = {
  siblings: (s) => s.siblings(),
  'siblings(sel)': (s) => s.siblings('li, p, a'),
  parents: (s) => s.parents(),
  'parents(sel)': (s) => s.parents('div, ul'),
  parentsUntil: (s) => s.parentsUntil('body'),
  'parentsUntil(sel, filter)': (s) => s.parentsUntil('main, table', 'div, tr'),
  nextAll: (s) => s.nextAll(),
  'nextAll(sel)': (s) => s.nextAll('p, li'),
  prevAll: (s) => s.prevAll(),
  'prevAll(sel)': (s) => s.prevAll('h2, li'),
  next: (s) => s.next(),
  prev: (s) => s.prev(),
  parent: (s) => s.parent(),
  children: (s) => s.children(),
  closest: (s) => s.closest('ul, table, div'),
  not: (s) => s.not('[class]'),
  'not(fn)': (s) => s.not((i) => i % 2 === 0),
  'not(selection)': (s) => s.not(s.filter('[id]')),
  has: (s) => s.has('a'),
  'has(> x)': (s) => s.has('> span'),
  slice: (s) => s.slice(1, 4),
  'slice(-3)': (s) => s.slice(-3),
  'add(sel)': (s) => s.add('h1, h3'),
  'add(selection)': (s) => s.add(s.parent()),
  end: (s) => s.parent().end(),
  'first.end': (s) => s.first().end(),
  contents: (s) => s.contents(),
  'filter(:first)': (s) => s.filter(':first'),
  'filter(:eq(2))': (s) => s.filter(':eq(2)'),
  'find(:first)': (s) => s.find('a:first'),
  'find(:contains)': (s) => s.find('*:contains(the)'),
};
const values = {
  index: (s) => s.index(),
  'index(sel)': (s) => s.index('li'),
  'index(selection)': (s) => s.parent().children().index(s),
  data: (s) => s.data(),
  val: (s) => s.val(),
  'attr(value)': (s) => s.attr('value'),
  'is(sel)': (s) => [s.is('[class]'), s.is('a, li'), s.is(':first'), s.is(':contains(a)')],
};
const selectors = [
  'a:first', 'a:last', 'li:eq(3)', 'li:eq(-2)', 'p:first, h2:last', 'ul li:first', 'ul:eq(1) li', 'table:first tr:eq(1) td',
  'div:first > a', 'tr:eq(2) td:last', 'li:first.foo', 'a:first[href]', 'div:contains(the):first', 'a:contains(Wikipedia)',
  'li:contains("a") a', 'p:contains(The):eq(1)', 'h2:not(:contains(e))', 'div:has(> a:contains(a))', 'select', 'textarea',
  'input', '[data-mw]', 'div[data-component]',
];

let differences = 0;
let checks = 0;
const same = (page, what, x, y) => {
  checks++;
  const [a, b] = [JSON.stringify(x), JSON.stringify(y)];
  if (a === b) return;
  differences++;
  console.log(page, what, '\n    ours   ', a?.slice(0, 300), '\n    cheerio', b?.slice(0, 300));
};
const attempt = (run) => {
  try {
    return run();
  } catch (error) {
    return `threw ${error.name}: ${error.message.slice(0, 120)}`;
  }
};

for (const page of pages) {
  const html = readFileSync(new URL(page, corpus), 'utf8');
  const ours = load(html);
  const theirs = cheerio.load(html, { scriptingEnabled: false });
  for (const css of selectors) {
    same(page, css, attempt(() => of(ours, ours(css))), attempt(() => of(theirs, theirs(css))));
  }
  for (const start of starts) {
    for (const [shape, take] of [['one', one], ['few', few]]) {
      const [a, b] = [take(ours(start)), take(theirs(start))];
      for (const [name, run] of Object.entries(methods)) {
        same(page, `${start} ${shape} ${name}`, attempt(() => of(ours, run(a))), attempt(() => of(theirs, run(b))));
      }
      for (const [name, run] of Object.entries(values)) {
        same(page, `${start} ${shape} ${name}`, attempt(() => run(a)), attempt(() => run(b)));
      }
    }
  }
}
console.log(`${pages.length} pages, ${checks} checks, ${differences} differences`);
