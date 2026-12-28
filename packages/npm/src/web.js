import { initModule, ParserError } from './core.js';

export * from './api.js';

export async function init(wasm = new URL('../parser.wasm', import.meta.url)) {
  if (wasm instanceof WebAssembly.Module) return initModule(wasm);
  if (typeof wasm === 'string' || wasm instanceof URL) wasm = fetch(wasm);
  const got = await wasm;
  let bytes = got;
  if (typeof Response !== 'undefined' && got instanceof Response) {
    if (!got.ok) throw new ParserError(`could not fetch the .wasm file (${got.status}) from ${got.url}: pass init() its URL`);
    bytes = await got.arrayBuffer();
  }
  initModule(await WebAssembly.compile(bytes));
}
