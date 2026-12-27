// The WebAssembly instance and the documents living in it.
//
// Nothing here needs freeing by the caller. A document handed to JavaScript is its source plus,
// once something is read, a flat node table in ordinary JavaScript memory; the garbage collector
// owns both. The parsed tree inside WebAssembly is only a cache for selectors and serialization:
// at most SLOTS stay alive, and an evicted document is parsed again if it is asked about.

const SLOTS = 2;
/** WebAssembly memory never shrinks, so past this a fresh instance replaces the old one. */
const RECYCLE_BYTES = 256 * 1024 * 1024;
const BAD_SELECTOR = 0xffffffff;
const BAD_HANDLE = 0xfffffffe;
export const STRIDE = 7;

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { ignoreBOM: true });

export class ParserError extends Error {
  name = 'ParserError';
}
export class SelectorError extends Error {
  name = 'SelectorError';
}
export class ReadOnlyError extends Error {
  name = 'ReadOnlyError';
  constructor(what) {
    super(`this document is read-only: ${what} would change it`);
  }
}
/** Longer than anything written by hand; matching costs grow with length times elements. */
const MAX_SELECTOR = 4096;

let module_;
let wasm;
let live = [];

export function initModule(module) {
  module_ = module;
  reset();
}

export function isReady() {
  return module_ !== undefined;
}

function reset() {
  for (const source of live) source.handle = 0n;
  live = [];
  wasm = new WebAssembly.Instance(module_, {}).exports;
  wasm.__wasm_call_ctors();
}

export function memoryBytes() {
  return wasm.memory.buffer.byteLength;
}

/** Run `body` against the instance; a trap leaves it unusable, so it is thrown away. */
function guarded(body) {
  if (!wasm) throw new ParserError('not initialised: await init() first');
  try {
    return body();
  } catch (error) {
    if (error instanceof WebAssembly.RuntimeError || error instanceof RangeError) {
      reset();
      throw new ParserError(`the parser failed on this input (${error.message})`, { cause: error });
    }
    throw error;
  }
}

/** Allocate, track and later free scratch space for one operation. */
function scratch(body) {
  const owned = [];
  const alloc = (size) => {
    const n = size || 1;
    const at = wasm.blood_alloc(n, 16) >>> 0;
    if (at === 0) throw new ParserError(`out of memory allocating ${n} bytes`);
    owned.push([at, n]);
    return at;
  };
  const instance = wasm;
  try {
    return body(alloc);
  } finally {
    if (instance === wasm) for (const [at, n] of owned) wasm.blood_free(at, n);
  }
}

function put(alloc, bytes) {
  const at = alloc(bytes.length);
  new Uint8Array(wasm.memory.buffer, at, bytes.length).set(bytes);
  return at;
}

function seed() {
  const words = new BigUint64Array(1);
  globalThis.crypto.getRandomValues(words);
  return words[0] || 1n;
}

function release(source) {
  if (source.handle === 0n) return;
  wasm.mjs_free(source.handle);
  source.handle = 0n;
}

/** The handle of `source`, parsing it if it has none. */
function handleOf(source) {
  if (source.handle !== 0n) {
    if (live[live.length - 1] !== source) {
      live.splice(live.indexOf(source), 1);
      live.push(source);
    }
    return source.handle;
  }
  while (live.length >= SLOTS) release(live.shift());
  scratch((alloc) => {
    const bytes = typeof source.input === 'string' ? encoder.encode(source.input) : source.input;
    const at = put(alloc, bytes);
    const parse = typeof source.input === 'string' ? wasm.mjs_parse_str : wasm.mjs_parse_bytes;
    source.handle = BigInt.asUintN(64, parse(at, bytes.length, source.fragment ? 1 : 0, seed()));
  });
  live.push(source);
  return source.handle;
}

export function parse(input, fragment) {
  let kept;
  if (typeof input === 'string') kept = input;
  // copied, because the document may be parsed again after the caller has reused the buffer
  else if (input instanceof Uint8Array) kept = new Uint8Array(input);
  else if (input instanceof ArrayBuffer) kept = new Uint8Array(input.slice(0));
  else throw new TypeError('load() takes a string, Buffer, Uint8Array or ArrayBuffer');
  const source = { input: kept, fragment, handle: 0n };
  return guarded(() => {
    if (memoryBytes() > RECYCLE_BYTES && module_) reset();
    handleOf(source);
    return source;
  });
}

export function readTable(source) {
  return guarded(() =>
    scratch((alloc) => {
      const handle = handleOf(source);
      const sizesAt = alloc(20);
      if (wasm.mjs_table(handle, sizesAt, 5) !== 0) throw new ParserError('lost the document');
      const [nodeWords, attrWords, textBytes, otherBytes, nameBytes] = new Uint32Array(
        wasm.memory.buffer,
        sizesAt,
        5,
      ).slice();
      const nodesAt = alloc(nodeWords * 4);
      const attrsAt = alloc(attrWords * 4);
      const textAt = alloc(textBytes);
      const otherAt = alloc(otherBytes);
      const namesAt = alloc(nameBytes);
      wasm.mjs_table_copy(
        handle,
        nodesAt, nodeWords,
        attrsAt, attrWords,
        textAt, textBytes,
        otherAt, otherBytes,
        namesAt, nameBytes,
      );
      const memory = wasm.memory.buffer;
      const nodes = new Uint32Array(memory, nodesAt, nodeWords).slice();
      // a fragment's holder element is an artefact of the algorithm, not part of the input
      if (source.fragment) nodes[STRIDE] = 5;
      const string = (at, length) => decoder.decode(new Uint8Array(memory, at, length));
      return {
        count: nodeWords / STRIDE - 1,
        nodes,
        attrs: new Uint32Array(memory, attrsAt, attrWords).slice(),
        text: string(textAt, textBytes),
        other: string(otherAt, otherBytes),
        names: string(namesAt, nameBytes).split('\0'),
      };
    }),
  );
}

/** Table rows matching `css` under row `scope`, in document order. */
export function select(source, css, scope = 0) {
  if (css.length > MAX_SELECTOR) {
    throw new SelectorError(`selector is ${css.length} characters long; the limit is ${MAX_SELECTOR}`);
  }
  return guarded(() =>
    scratch((alloc) => {
      const handle = handleOf(source);
      const bytes = encoder.encode(css);
      const at = put(alloc, bytes);
      const count = wasm.mjs_select(handle, at, bytes.length, scope) >>> 0;
      if (count === BAD_SELECTOR) throw new SelectorError(`unsupported or invalid selector: ${css}`);
      if (count === BAD_HANDLE) throw new ParserError('lost the document');
      if (count === 0) return [];
      const rowsAt = alloc(count * 4);
      wasm.mjs_found(handle, rowsAt, count);
      const rows = Array.from(new Uint32Array(wasm.memory.buffer, rowsAt, count));
      return source.fragment && rows[0] === 1 ? rows.slice(1) : rows;
    }),
  );
}

export function serialize(source, row, outer) {
  return guarded(() =>
    scratch((alloc) => {
      const handle = handleOf(source);
      const size = wasm.mjs_html(handle, row, outer ? 1 : 0) >>> 0;
      if (size === BAD_HANDLE) throw new ParserError('lost the document');
      const at = alloc(size);
      wasm.mjs_html_copy(handle, at, size);
      return decoder.decode(new Uint8Array(wasm.memory.buffer, at, size));
    }),
  );
}
