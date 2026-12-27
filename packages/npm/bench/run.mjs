// Prototype numbers, not for publishing. Waits while the 1-minute load is 6 or more.
//   node run.mjs [results.json]
import { execFileSync } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';

const here = new URL('.', import.meta.url).pathname;
const corpus = `${here}../../../bench/corpus`;
const pages = readdirSync(corpus).filter((f) => f.endsWith('.html')).sort();
const paths = (names) => names.map((n) => `${corpus}/${n}`);
const ENGINES = ['fibrin', 'native', 'parse5', 'cheerio', 'htmlparser2', 'node-html-parser'];
const jobsOf = (engine) =>
  engine === 'fibrin' || engine === 'native'
    ? ['parse', 'table', 'select', 'walk', 'walktable']
    : ['parse', 'select', 'walk'];
const results = { pages, started: new Date().toISOString(), runs: [] };
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const only = process.env.ENGINES?.split(',') ?? ENGINES;

function child(runtime, engine, job, input, mode, names) {
  while (loadavg()[0] >= 6) sleep(10000);
  const load = loadavg()[0];
  const args = [...(runtime === 'node' ? ['--expose-gc'] : []), `${here}engine.mjs`, engine, job, input, mode, ...paths(names)];
  const got = JSON.parse(execFileSync(runtime, args, { cwd: here, maxBuffer: 1 << 26, timeout: 120000 }));
  results.runs.push({ runtime, engine, job, input, mode, load, names, ...got });
}

for (const runtime of ['node', 'bun']) {
  for (const engine of only) {
    for (const job of jobsOf(engine)) {
      for (const input of ['string', 'buffer']) {
        child(runtime, engine, job, input, 'warm', pages);
        console.error(runtime, engine, job, input, 'load', loadavg()[0].toFixed(1));
      }
      for (const page of ['hn.html', 'wiki-rust.html']) {
        for (let i = 0; i < 3; i++) child(runtime, engine, job, 'string', 'first', [page]);
      }
      child(runtime, engine, job, 'buffer', 'memory', ['spec.html']);
      writeFileSync(process.argv[2] ?? `${here}results.json`, JSON.stringify(results));
    }
  }
}
