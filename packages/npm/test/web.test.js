import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { init, load } from '../src/web.js';

test('the browser entry works from the bytes of the module', async () => {
  await init(readFileSync(new URL('../parser.wasm', import.meta.url)));
  assert.equal(load('<a href=x>y</a>')('a').attr('href'), 'x');
});
