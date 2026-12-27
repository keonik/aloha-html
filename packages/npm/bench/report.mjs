// Prints the tables from results.json as markdown.
import { readFileSync } from 'node:fs';

const { runs, pages } = JSON.parse(readFileSync(process.argv[2] ?? new URL('results.json', import.meta.url)));
const sizes = pages.map((p) => readFileSync(new URL(`../../../bench/corpus/${p}`, import.meta.url)).length);
const total = sizes.reduce((a, b) => a + b, 0);
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const engines = [...new Set(runs.map((r) => r.engine))];
const jobs = ['parse', 'table', 'select', 'walk', 'walktable'];
const find = (runtime, engine, job, input, mode) =>
  runs.filter((r) => r.runtime === runtime && r.engine === engine && r.job === job && r.input === input && r.mode === mode);
const sum = (list) => list.reduce((a, b) => a + b, 0);
const row = (cells) => console.log(`| ${cells.join(' | ')} |`);
const head = (cells) => {
  row(cells);
  row(cells.map((_, i) => (i ? '--:' : '---')));
};

console.log(`\nCorpus: ${pages.length} pages, ${(total / 1e6).toFixed(1)} MB. Load at the start of each run: ${Math.min(...runs.map((r) => r.load)).toFixed(1)} to ${Math.max(...runs.map((r) => r.load)).toFixed(1)}.`);
for (const input of ['string', 'buffer']) {
  console.log(`\n### Warm, whole corpus, from a ${input} (ms for one pass, lower is better)\n`);
  head(['engine', ...jobs.flatMap((j) => [`${j} Node`, `${j} Bun`])]);
  for (const engine of engines) {
    row([engine, ...jobs.flatMap((job) => ['node', 'bun'].map((rt) => {
      const [r] = find(rt, engine, job, input, 'warm');
      return r ? sum(r.ms).toFixed(0) : '';
    }))]);
  }
}
for (const page of ['hn.html', 'mdn.html', 'wiki-ww2.html', 'spec.html']) {
  const i = pages.indexOf(page);
  console.log(`\n### ${page} (${(sizes[i] / 1e6).toFixed(2)} MB), warm, from a string (ms)\n`);
  head(['engine', ...jobs.flatMap((j) => [`${j} Node`, `${j} Bun`])]);
  for (const engine of engines) {
    row([engine, ...jobs.flatMap((job) => ['node', 'bun'].map((rt) => {
      const [r] = find(rt, engine, job, 'string', 'warm');
      return r ? r.ms[i].toFixed(r.ms[i] < 10 ? 2 : 0) : '';
    }))]);
  }
}
for (const page of ['hn.html', 'wiki-rust.html']) {
  console.log(`\n### First call in a new process, ${page}, select job (ms, median of 3)\n`);
  head(['engine', 'import Node', 'first Node', '22nd Node', 'import Bun', 'first Bun', '22nd Bun']);
  for (const engine of engines) {
    row([engine, ...['node', 'bun'].flatMap((rt) => {
      const got = find(rt, engine, 'select', 'string', 'first').filter((r) => r.names[0] === page);
      return ['importMs', 'firstMs', 'warmMs'].map((k) => median(got.map((r) => r[k])).toFixed(1));
    })]);
  }
}
console.log('\n### Peak resident memory, one job on the 16 MB spec from a Buffer (MiB, includes the runtime)\n');
head(['engine', ...jobs.flatMap((j) => [`${j} Node`, `${j} Bun`])]);
for (const engine of engines) {
  row([engine, ...jobs.flatMap((job) => ['node', 'bun'].map((rt) => find(rt, engine, job, 'buffer', 'memory')[0]?.peakMiB.toFixed(0) ?? ''))]);
}
const idle = runs.filter((r) => r.mode === 'memory').map((r) => `${r.runtime} ${r.beforeMiB.toFixed(0)}`);
console.log(`\nResident before the library is imported (input already read): ${[...new Set(idle)].join(', ')} MiB.`);

console.log('\n### Agreement: matches (select) and elements (walk) summed over the corpus\n');
head(['engine', 'select', 'walk']);
for (const engine of engines) {
  row([engine, ...['select', 'walk'].map((job) => sum(find('node', engine, job, 'string', 'warm')[0]?.check ?? []))]);
}
