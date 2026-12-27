export * from './index.js';

/** Call once before `load`. */
export function init(wasm?: WebAssembly.Module | BufferSource | Response | Promise<Response> | URL | string): Promise<void>;
