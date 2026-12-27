// The expected values are what cheerio 1.2.0 answers: see compare-cheerio.js.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load, ReadOnlyError } from '../src/node.js';

const page = `<ul id=u><li class=x>alpha (1)</li><li>beta</li><li class=x>gamma</li></ul><ul><li>delta</li></ul>
<table><tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr></table><p id=p>solo<!--c--> "q"</p>`;
const $ = load(page);
const texts = (selection) => selection.toArray().map((n) => $(n).text());

test('siblings and ancestors', () => {
  assert.deepEqual(texts($('li').eq(1).siblings()), ['alpha (1)', 'gamma']);
  assert.deepEqual(texts($('li').first().nextAll()), ['beta', 'gamma']);
  assert.deepEqual(texts($('li').eq(2).prevAll()), ['beta', 'alpha (1)']);
  assert.deepEqual($('td').first().parents().map((i, n) => n.tagName).get(), ['tr', 'tbody', 'table', 'body', 'html']);
  assert.deepEqual($('td').first().parentsUntil('table').map((i, n) => n.tagName).get(), ['tr', 'tbody']);
});

test('narrowing, widening and going back', () => {
  assert.deepEqual(texts($('li').not('.x')), ['beta', 'delta']);
  assert.deepEqual(texts($('ul').has('.x').children().slice(1, 3)), ['beta', 'gamma']);
  assert.deepEqual($('#p').add('ul').map((i, n) => n.tagName).get(), ['ul', 'ul', 'p']);
  assert.equal($('li').add('td', 'tr').length, 8);
  assert.equal($('li').eq(1).end().length, 4);
  assert.equal($('li').eq(2).index(), 2);
  assert.equal($('li').index('li.x'), 0);
  assert.equal($('#p').contents().length, 3);
  assert.equal($('#p').contents().text(), 'solo "q"');
});

test(':first, :last, :eq and :contains', () => {
  assert.deepEqual(texts($('li:first')), ['alpha (1)']);
  assert.deepEqual(texts($('li:last')), ['delta']);
  assert.deepEqual(texts($('li:eq(-2)')), ['gamma']);
  assert.deepEqual(texts($('ul:eq(1) li')), ['delta']);
  assert.deepEqual(texts($('table:first tr:last td:eq(1)')), ['d']);
  assert.deepEqual(texts($('li:first, td:last')), ['alpha (1)', 'd']);
  assert.deepEqual(texts($('li:first.x')), ['alpha (1)']);
  assert.deepEqual(texts($('li').filter(':last')), ['delta']);
  assert.deepEqual(texts($('li:contains(alpha (1))')), ['alpha (1)']);
  assert.deepEqual(texts($('ul:contains("beta") li.x')), ['alpha (1)', 'gamma']);
});

test('data() and val()', () => {
  const form = load(`<div data-n="1" data-b=true data-o='{"x":[1]}' data-long-name="01">d</div>
    <select><option value=a>A<option selected>B</select><input type=checkbox><textarea>t</textarea>`);
  assert.deepEqual(form('div').data(), { n: 1, b: true, o: { x: [1] }, longName: '01' });
  assert.equal(form('div').data('longName'), '01');
  assert.equal(form('select').val(), 'B');
  assert.equal(form('input').val(), 'on');
  assert.equal(form('textarea').val(), 't');
});

test('anything that would change the document says it is read-only', () => {
  const s = $('li');
  for (const change of [
    () => s.append('<b>'), () => s.remove(), () => s.addClass('a'), () => s.wrap('<div>'), () => s.empty(),
    () => s.attr('a', 'b'), () => s.attr({ a: 'b' }), () => s.text('t'), () => s.html('t'), () => s.val('v'),
    () => s.data('a', 1), () => $('<p>'), () => s.add('<p>'),
  ]) {
    assert.throws(change, ReadOnlyError);
  }
});
