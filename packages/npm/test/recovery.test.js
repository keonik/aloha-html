import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

let fail = false;
const Real = WebAssembly.Instance;
WebAssembly.Instance = function (module, imports) {
  const { exports } = new Real(module, imports);
  return {
    exports: {
      ...exports,
      mjs_select(...args) {
        if (fail) {
          fail = false;
          throw new WebAssembly.RuntimeError('unreachable');
        }
        return exports.mjs_select(...args);
      },
    },
  };
};
const { load, ParserError } = await import('../src/node.js');
const { initModule } = await import('../src/core.js');
initModule(new WebAssembly.Module(readFileSync(new URL('../parser.wasm', import.meta.url))));
WebAssembly.Instance = Real;

test('a parser failure is an exception, and everything works afterwards', () => {
  const survivor = load('<p>before</p>');
  const $ = load('<p>during</p>');
  fail = true;
  assert.throws(() => $('p'), ParserError);
  assert.equal(load('<p>after</p>')('p').text(), 'after');
  assert.equal(survivor('p').text(), 'before');
  assert.equal($('p').text(), 'during');
});
