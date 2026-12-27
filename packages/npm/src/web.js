// Browsers and edge runtimes, where the module arrives asynchronously.
import { initModule, ParserError } from './core.js';

export * from './api.js';

/**
 * Call once before load().
 * @param {WebAssembly.Module | BufferSource | Response | Promise<Response> | URL | string} [wasm]
 */
export async function init(wasm = new URL('../parser.wasm', import.meta.url)) {
  if (wasm instanceof WebAssembly.Module) return initModule(wasm);
  if (typeof wasm === 'string' || wasm instanceof URL) wasm = fetch(wasm);
  const got = await wasm;
  let bytes = got;
  if (typeof Response !== 'undefined' && got instanceof Response) {
    // a bundler that did not copy the file is the usual cause
    if (!got.ok) throw new ParserError(`could not fetch the .wasm file (${got.status}) from ${got.url}: pass init() its URL`);
    bytes = await got.arrayBuffer();
  }
  initModule(await WebAssembly.compile(bytes));
}
