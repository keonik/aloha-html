// Browsers and edge runtimes, where the module arrives asynchronously.
import { initModule } from './core.js';

export * from './api.js';

/**
 * Call once before load().
 * @param {WebAssembly.Module | BufferSource | Response | Promise<Response> | URL | string} [wasm]
 */
export async function init(wasm = new URL('../parser.wasm', import.meta.url)) {
  if (wasm instanceof WebAssembly.Module) return initModule(wasm);
  if (typeof wasm === 'string' || wasm instanceof URL) wasm = fetch(wasm);
  const got = await wasm;
  const bytes = typeof Response !== 'undefined' && got instanceof Response ? await got.arrayBuffer() : got;
  initModule(await WebAssembly.compile(bytes));
}
