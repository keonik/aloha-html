import assert from 'node:assert/strict';
import { test } from 'node:test';
import v8 from 'node:v8';
import vm from 'node:vm';
import { load } from '../src/node.js';

test('keeping a string does not keep its document', { skip: typeof Bun !== 'undefined' && 'measured through V8' }, () => {
  v8.setFlagsFromString('--expose-gc');
  const gc = vm.runInNewContext('gc');
  const filler = `<p title="${'x'.repeat(1 << 20)}">${'y'.repeat(1 << 20)}</p>`;
  const kept = [];
  gc();
  const before = process.memoryUsage().heapUsed;
  for (let i = 0; i < 40; i++) {
    const $ = load(`<a href="/a/rather/long/link/number/${i}">a fairly long link text ${i}</a>${filler}`);
    kept.push($('a').attr('href'), $('a').text());
  }
  gc();
  assert.equal(kept.length, 80);
  assert.ok(process.memoryUsage().heapUsed - before < 20 * 2 ** 20);
});
