import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load, SelectorError } from '../src/node.js';

const page = `<!doctype html><title>héllo 😀</title><ul class="nav">
<li><a href="/a">A</a></li><li><a href="/b" hidden>B€</a></li></ul>`;

test('select, text, attr and html', () => {
  const $ = load(page);
  assert.equal($('title').text(), 'héllo 😀');
  assert.deepEqual($('a').map((i, a) => [[$(a).text(), $(a).attr('href')]]).get(), [['A', '/a'], ['B€', '/b']]);
  assert.equal($('a').eq(1).attr('hidden'), 'hidden');
  assert.equal($('a').attr('nope'), undefined);
  assert.equal($('li').html(), '<a href="/a">A</a>');
  assert.equal($.html('a[hidden]'), '<a href="/b" hidden="">B€</a>');
  assert.equal($('missing').html(), null);
  assert.equal($('missing').text(), '');
});

test('walking the tree', () => {
  const $ = load(page);
  const [first, second] = $('li').toArray();
  assert.equal(first.next, second);
  assert.equal(second.prev, first);
  assert.equal(first.parent.tagName, 'ul');
  assert.equal(first.firstChild.firstChild.data, 'A');
  assert.equal($.root()[0].children[0].type, 'directive');
  assert.equal($('a').first().closest('ul').hasClass('nav'), true);
  assert.equal($('a').parent().length, 2);
  assert.equal($('li').first().next().text(), 'B€');
});

test('find() reads a selector inside each element, as cheerio does', () => {
  const $ = load('<div><section id=s><div><p>1</p></div><p>2</p></section></div>');
  assert.equal($('#s').find('div p').length, 1);
  assert.equal($('#s').find('> p').text(), '2');
  assert.equal($('p', '#s').length, 2);
});

test('selectors reach template contents, as cheerio does', () => {
  const $ = load('<p>a</p><template><p>b</p></template><p>c</p>');
  assert.equal($('p').text(), 'abc');
});

test('fragments get no html or body', () => {
  const $ = load('<td>a</td><td>b</td>', null, false);
  assert.equal($.html(), '<td>a</td><td>b</td>');
  assert.equal($('*').length, 2);
  assert.equal($('td').parent().length, 0);
});

test('bytes are sniffed, and copied', () => {
  const sjis = Buffer.concat([Buffer.from('<meta charset=shift_jis><p>'), Buffer.from([0x93, 0xfa])]);
  const $ = load(sjis);
  sjis.fill(0);
  // other documents push this one out of the parser, so it is parsed again from the copy
  load('<p>1');
  load('<p>2');
  assert.equal($('p').text(), '日');
});

test('many documents stay independent without being freed', () => {
  const all = Array.from({ length: 50 }, (_, i) => load(`<p id=n${i}>${i}</p>`));
  all.forEach(($, i) => assert.equal($(`#n${i}`).text(), String(i)));
});

test('a selector it cannot read is an error, not a wrong answer', () => {
  const $ = load(page);
  for (const css of ['a[', 'li:even', ':not(:first)', 'li:first + li', '::before']) assert.throws(() => $(css), SelectorError, css);
});
