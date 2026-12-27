// Random bytes and markup fragments through every call. Looking for a ParserError, a hang or a
// crash, not for right answers (the parser's conformance suites are for that).
//   node test/fuzz-input.js [cases]
import { load } from '../src/node.js';

let state = 0x1234abcd;
const random = (n) => {
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  return (state >>> 0) % n;
};
const PIECES = ['<', '>', '/', '!', '-', '=', '"', "'", '&', ';', ' ', '\n', '\0', '?', '[', ']', 'a', 'é', '😀', '\uD800',
  '<table>', '<template>', '</template>', '<svg>', '<math>', '<b>', '</p>', '<select>', '<frameset>', '<plaintext>', '<script>',
  '<!--', '-->', '<![CDATA[', '<!DOCTYPE ', '&amp', 'xlink:href=', '<meta charset=', 'utf-16', '<li>', '</body>', '<form>'];

const cases = Number(process.argv[2] ?? 20000);
for (let i = 0; i < cases; i++) {
  let input;
  if (i % 4 === 0) input = Buffer.from(Array.from({ length: random(300) }, () => random(256)));
  else input = Array.from({ length: random(80) }, () => PIECES[random(PIECES.length)]).join('');
  const fragment = random(5) === 0;
  try {
    const $ = load(input, null, !fragment);
    $('*').each((_, node) => [node.name, node.attribs, node.next, node.prev, node.parent, $(node).text()]);
    $('p a, li + li, :not(b):has(i), li ~ p, a:contains(a)');
    $('p:first, li:eq(1) a, b:last');
    const s = $('*').slice(0, 20);
    s.siblings().add(s.parents()).not(':first').has('a').index();
    [s.nextAll(), s.prevAll(), s.parentsUntil('body'), s.contents().contents(), s.end(), s.data(), s.val(), s.index()];
    $.html();
    $.root().find('template *').text();
  } catch (error) {
    console.log('FAILED', JSON.stringify([...Buffer.from(input)]), fragment, error);
    process.exit(1);
  }
}
console.log(`${cases} inputs, no failures`);
