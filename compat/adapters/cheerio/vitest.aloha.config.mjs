import path from 'node:path';
import { defineConfig } from 'vitest/config';

const adapters = process.env.ALOHA_ADAPTERS;
const work = process.env.ALOHA_COMPAT_WORK;
const swap = process.env.ALOHA_SWAP;
const realParse5 = path.join(import.meta.dirname, 'node_modules/parse5/dist/index.js');

const plugin = {
    name: 'aloha-swap',
    enforce: 'pre',
    resolveId(source, importer) {
        if (swap === 'parser' && source === 'parse5' && importer?.startsWith(path.join(import.meta.dirname, 'src'))) {
            return '\0aloha-parse5';
        }
        if (swap === 'api' && /^(\.\.?\/)+(index|load-parse)\.js$/.test(source) && /\.spec\.ts$|__fixtures__/.test(importer ?? '')) {
            return '\0aloha-api';
        }
        return null;
    },
    load(id) {
        if (id === '\0aloha-parse5') {
            return `
                export * from ${JSON.stringify(realParse5)};
                import * as real from ${JSON.stringify(realParse5)};
                import * as aloha from ${JSON.stringify(path.join(adapters, 'parse5/backend.mjs'))};
                export function parse(html, options) {
                    return aloha.parse(options?.treeAdapter ?? real.defaultTreeAdapter, html, options);
                }
                export function parseFragment(context, html, options) {
                    if (typeof context === 'string') [context, html, options] = [null, context, html];
                    return aloha.parseFragment(options?.treeAdapter ?? real.defaultTreeAdapter, context, html, options);
                }`;
        }
        if (id === '\0aloha-api') {
            const npm = path.join(work, 'node/node_modules/aloha-html/src/node.js');
            return `
                export * from ${JSON.stringify(path.join(import.meta.dirname, 'src/index.ts'))};
                import { load as real } from ${JSON.stringify(npm)};
                import { appendFileSync } from 'node:fs';
                export function load(content, options, isDocument) {
                    if (process.env.ALOHA_CALL_LOG) appendFileSync(process.env.ALOHA_CALL_LOG, 'load\\n');
                    // cheerio's fixtures build one empty instance from a node list at import time, which the
                    // package cannot take; without this every test file fails before it runs
                    if (Array.isArray(content) && content.length === 0) return real('', options, isDocument);
                    return real(process.env.ALOHA_POISON ? '<x-poison></x-poison>' : content, options, isDocument);
                }
                export const loadBuffer = load;`;
        }
        return null;
    },
};

export default defineConfig({ plugins: [plugin], test: { server: { fs: { strict: false } } } });
