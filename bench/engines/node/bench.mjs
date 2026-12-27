// Same protocol as bench/engines/fibrin/main.blood. ENGINE is `parse5` (parse, dump) or `cheerio`.
import { readFileSync, writeSync } from 'node:fs';
import * as cheerio from 'cheerio';
import * as parse5 from 'parse5';
import { SELECTORS } from './selectors.mjs';

const [engine, cmd, file, count] = process.argv.slice(2);
const bytes = readFileSync(file);
const n = Number(count ?? 0);
const options = { scriptingEnabled: false };
const out = [];
let sink;

const load = () => cheerio.load(bytes.toString('utf8'), options);

if (cmd === 'parse') {
  const run = engine === 'parse5' ? () => parse5.parse(bytes.toString('utf8'), options) : load;
  for (let i = 0; i < n; i++) {
    const start = process.hrtime.bigint();
    sink = run();
    out.push(String(process.hrtime.bigint() - start));
    sink = undefined;
  }
} else if (cmd === 'dump') {
  out.push(parse5.serialize(parse5.parse(bytes.toString('utf8'), options)));
} else {
  const $ = load();
  const counts = () => SELECTORS.map((s) => $(s).length);
  if (cmd === 'counts') {
    out.push(counts().join(' '));
  } else {
    let check = 0;
    for (let i = 0; i < n; i++) {
      const start = process.hrtime.bigint();
      check = counts().reduce((a, b) => a + b, 0);
      out.push(String(process.hrtime.bigint() - start));
    }
    out.push(`check ${check}`);
  }
}
const buf = Buffer.from(out.join('\n') + (cmd === 'dump' ? '' : '\n'));
for (let at = 0; at < buf.length; ) {
  try { at += writeSync(1, buf, at); } catch (e) { if (e.code !== 'EAGAIN') throw e; }
}
