import assert from 'node:assert/strict';
import { test } from 'node:test';
import { load, SelectorError } from '../src/node.js';

const numbered = (before, after, n) => Array.from({ length: n }, (_, i) => before + i + after).join('');

const cases = {
  'unclosed formatting elements': () => load(numbered('<b id=', '>', 80000))('b').length,
  'formatting rebuilt again and again': () => load(numbered('<i id=', '>', 8000) + '<p>x</p>'.repeat(40000))('p').length,
  'repeated body attributes': () => load(numbered('<body a', '=1>', 40000))('body').length,
  'repeated html attributes': () => load(numbered('<html a', '="&amp;">', 40000))('html').length,
  'text moved out of a table': () => load('<table>' + 'x<tr a="&amp;">'.repeat(40000))('tr').length,
  'many unknown names': () => load(numbered('<e data-', '=1></e>', 20000))('[data-19999]').length,
  'deeply nested elements': () => {
    const $ = load('<div>'.repeat(200000));
    return $.html().length + $.text().length + $('div div div').length;
  },
  'deeply nested templates': () => load('<template>'.repeat(20000) + 'x').html().length,
  'deeply nested svg': () => load('<svg>' + '<g>'.repeat(100000))('g').length,
  'a long descendant chain': () => load('<div>'.repeat(400) + '<section><div>')('section div div div div div').length + 1,
  'walking back over many siblings': () => {
    let node = load('<p></p>'.repeat(100000))('p')[99999];
    let n = 0;
    while (node) [node, n] = [node.prev, n + 1];
    return n;
  },
};

for (const [name, run] of Object.entries(cases)) {
  test(name, { timeout: 30000 }, () => {
    const start = performance.now();
    assert.ok(run() > 0);
    assert.ok(performance.now() - start < 5000);
  });
}

test('broken bytes and odd characters', () => {
  assert.equal(load(Buffer.from([0x3c, 0x70, 0x3e, 0xff, 0x80, 0xc3]))('p').text(), 'ÿ€Ã');
  assert.equal(load('<p a="\0\uD800">')('p').attr('a'), '��');
  assert.equal(load('').html(), '<html><head></head><body></body></html>');
  assert.equal(load(new Uint8Array(0)).html(), '<html><head></head><body></body></html>');
  assert.throws(() => load(42), TypeError);
});

test('bytes with a comment opening at the edge of the sniffing window are parsed', () => {
  for (let at = 1020; at <= 1027; at++) {
    assert.equal(load(Buffer.from('a'.repeat(at) + '<!--'))('body').text().length, at);
  }
});

test('deeply nested selectors are refused', () => {
  const $ = load('<p>');
  assert.throws(() => $(':not('.repeat(100000) + 'p' + ')'.repeat(100000)), SelectorError);
});

test('a selector longer than anyone writes is refused', () => {
  assert.throws(() => load('<p>')('p~'.repeat(3000) + 'p'), SelectorError);
  assert.throws(() => load('<p>')('p~'.repeat(256) + 'p'), SelectorError);
  assert.equal(load('<p>'.repeat(20000))('p~'.repeat(255) + 'p').length, 19745);
});

test('sibling selectors over very many siblings stay linear', { timeout: 30000 }, () => {
  const $ = load('<p></p>'.repeat(40000) + '<span></span>'.repeat(40000));
  const start = performance.now();
  assert.equal($('h1 ~ span, div ~ p, p:has(~ div), span:has(+ p)').length, 0);
  assert.equal($('p ~ p ~ span').length, 40000);
  assert.ok(performance.now() - start < 5000);
});
