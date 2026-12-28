export * from './index.js';

export function init(wasm?: WebAssembly.Module | BufferSource | Response | Promise<Response> | URL | string): Promise<void>;
