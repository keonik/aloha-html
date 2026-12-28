import { readFileSync } from 'node:fs';
import { initModule } from './core.js';

initModule(new WebAssembly.Module(readFileSync(new URL('../parser.wasm', import.meta.url))));

export * from './api.js';
