import { readFileSync, writeSync } from 'node:fs';

const [engine, file, spec] = process.argv.slice(2);
const bytes = readFileSync(file);
const text = () => bytes.toString('utf8');
let parse, count, dispose = () => {};

if (engine === 'parse5') {
  const parse5 = await import('parse5');
  parse = () => parse5.parse(text(), { scriptingEnabled: false });
  count = (d) => {
    let n = 0;
    const walk = (x) => { if (x.tagName) n++; (x.childNodes ?? []).forEach(walk); };
    walk(d);
    return n;
  };
} else if (engine === 'cheerio') {
  const cheerio = await import('cheerio');
  parse = () => cheerio.load(text(), { scriptingEnabled: false });
  count = ($) => $('*').length;
} else if (engine === 'jsdom') {
  const { JSDOM } = await import('jsdom');
  parse = () => new JSDOM(text());
  count = (d) => d.window.document.getElementsByTagName('*').length;
  dispose = (d) => d.window.close();
} else if (engine === 'htmlparser2') {
  const { parseDocument, DomUtils } = await import('htmlparser2');
  parse = () => parseDocument(text());
  count = (d) => DomUtils.findAll(() => true, d.children).length;
} else if (engine === 'node-html-parser') {
  const { parse: p } = await import('node-html-parser');
  parse = () => p(text(), { comment: true, blockTextElements: { script: true, noscript: true, style: true } });
  count = (d) => d.querySelectorAll('*').length;
} else if (engine === 'happy-dom') {
  const { Window } = await import('happy-dom');
  const settings = { disableJavaScriptEvaluation: true, disableJavaScriptFileLoading: true, disableCSSFileLoading: true, disableIframePageLoading: true };
  parse = () => {
    const window = new Window({ settings });
    return { window, document: new window.DOMParser().parseFromString(text(), 'text/html') };
  };
  count = (d) => d.document.getElementsByTagName('*').length;
  dispose = (d) => d.window.happyDOM.close();
} else {
  throw new Error(`unknown engine ${engine}`);
}

const print = (s) => {
  const buf = Buffer.from(s + '\n');
  for (let at = 0; at < buf.length; ) {
    try { at += writeSync(1, buf, at); } catch (e) { if (e.code !== 'EAGAIN') throw e; }
  }
};

if (spec === 'count') {
  print(String(count(parse())));
} else {
  const [warmMs, warmN, timedMs, timedN] = spec.split(',').map(Number);
  const out = [];
  const turn = () => new Promise((r) => setImmediate(r));
  for (const [tag, ms, n] of [['w', warmMs, warmN], ['t', timedMs, timedN]]) {
    const begin = process.hrtime.bigint();
    for (let i = 0; i < n || process.hrtime.bigint() - begin < BigInt(ms) * 1000000n; i++) {
      const start = process.hrtime.bigint();
      let doc = parse();
      const closing = dispose(doc);
      if (closing) await closing;
      doc = undefined;
      out.push(`${tag} ${process.hrtime.bigint() - start}`);
      if (timedN || i + 1 < warmN) await turn();
    }
  }
  print(out.join('\n'));
}
