// Random trees and random combinator chains, matched here and by css-select (through cheerio),
// which is a separate implementation. Needs `npm install` in ../bench.
//   node test/fuzz-selectors.js [cases]
import * as cheerio from '../bench/node_modules/cheerio/dist/esm/index.js';
import { load } from '../src/node.js';

let state = 0x2545f491;
const random = (n) => {
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  return (state >>> 0) % n;
};
const pick = (list) => list[random(list.length)];
// no formatting elements: their tree building is the parser's business, not the matcher's
const TAGS = ['div', 'span', 'section', 'nav'];
// now and then a long row of siblings, past where the matcher starts remembering walks
const tree = (depth) =>
  Array.from({ length: depth > 0 && depth < 3 && random(12) === 0 ? 10 + random(30) : random(depth > 3 ? 2 : 4) }, () => {
    const tag = pick(TAGS);
    const cls = random(3) === 0 ? ` class=${pick(['x', 'y'])}` : '';
    return `<${tag}${cls}>${tree(depth + 1)}</${tag}>`;
  }).join('');
const compound = () => pick([pick(TAGS), pick(TAGS), '.x', '.y', `${pick(TAGS)}.x`, '*']);
const chain = () => {
  let out = compound();
  for (let i = random(4); i >= 0; i--) out += pick([' ', ' > ', ' + ', ' ~ ']) + compound();
  return out;
};

const cases = Number(process.argv[2] ?? 3000);
let checked = 0;
let matched = 0;
for (let i = 0; i < cases; i++) {
  const html = tree(0) + tree(0);
  const ours = load(html);
  const theirs = cheerio.load(html);
  for (let j = 0; j < 8; j++) {
    // a bare `:has(a b)` is left out: css-select lets `a` be the element itself, browsers do not
    const has = () => pick([compound(), pick(['> ', '+ ', '~ ']) + compound(), pick(['> ', '+ ', '~ ']) + chain()]);
    const selector = j >= 6 ? `${pick(TAGS)}:has(${has()})` : chain();
    const x = ours(selector).toArray().map((n) => ours.html(n));
    const y = theirs(selector).toArray().map((n) => theirs.html(n));
    if (JSON.stringify(x) !== JSON.stringify(y)) {
      console.log('MISMATCH', JSON.stringify({ html, selector, ours: x.length, theirs: y.length }));
      process.exit(1);
    }
    checked++;
    matched += x.length;
  }
}
console.log(`${checked} selector runs, ${matched} matches, no differences`);
