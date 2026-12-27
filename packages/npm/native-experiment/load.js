// Stands a native addon in for the WebAssembly instance, so that the same JavaScript drives both.
import { createRequire } from 'node:module';
import { initModule } from '../src/core.js';

const addon = createRequire(import.meta.url)('./fibrin.node');
const buffer = new ArrayBuffer(1 << 30);
addon.set_arena(buffer);
// a stack of scratch blocks: core.js frees everything it allocated before it returns
let top = 16;
let outstanding = 0;
const exports = {
  ...addon,
  memory: { buffer: { byteLength: 0 } },
  __wasm_call_ctors() {},
  blood_alloc(size) {
    const at = top;
    top = (top + size + 15) & ~15;
    if (top > buffer.byteLength) return 0;
    outstanding++;
    return at;
  },
  blood_free() {
    if (--outstanding === 0) top = 16;
  },
};
exports.memory = { buffer };
// core.js builds its instance through WebAssembly.Instance; hand it this one instead
const Real = WebAssembly.Instance;
WebAssembly.Instance = function () {
  return { exports };
};
initModule(null);
WebAssembly.Instance = Real;

export * from '../src/api.js';
