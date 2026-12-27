// One engine, one job, one kind of input, in its own process. Prints a line of JSON.
//   node --expose-gc engine.mjs <engine> <parse|table|select|walk|walktable> <string|buffer> <mode> <page...>
// mode: warm (median per page), first (first call in a fresh process), memory (peak RSS).
import { readFileSync } from 'node:fs';

const [engine, job, kind, mode, ...pages] = process.argv.slice(2);
const now = () => performance.now();
const collect = () => (typeof Bun !== 'undefined' ? Bun.gc(true) : globalThis.gc?.());
const asString = (input) => (typeof input === 'string' ? input : input.toString('utf8'));
const rssAtStart = process.resourceUsage().maxRSS;

// every walk does the same work: each element's name, each text node's length
function walkDom(nodes, sum) {
  const stack = [...nodes];
  while (stack.length) {
    const node = stack.pop();
    if (node.type === 'text') sum.text += node.data.length;
    else if (node.name !== undefined) sum.elements++;
    const children = node.children;
    if (children) for (let i = 0; i < children.length; i++) stack.push(children[i]);
  }
}

const engines = {
  async fibrin(path = '../src/node.js') {
    const { load } = await import(path);
    return {
      parse: (input) => load(input),
      // the tree as JavaScript can read it, which is what the others' parse gives
      table: (input) => load(input).table(),
      select: (input) => {
        const $ = load(input);
        const out = [];
        $('a[href]').each((i, a) => {
          const link = $(a);
          out.push(link.text(), link.attr('href'));
        });
        return out;
      },
      walk: (input) => {
        const sum = { elements: 0, text: 0 };
        walkDom(load(input).root().toArray(), sum);
        return sum;
      },
      walktable: (input) => {
        const { count, nodes, names } = load(input).table();
        const sum = { elements: 0, text: 0 };
        for (let row = 0; row < count; row++) {
          const kind = nodes[row * 7] & 15;
          if (kind === 1) sum.elements += names[nodes[row * 7 + 4]] === undefined ? 0 : 1;
          else if (kind === 2) sum.text += nodes[row * 7 + 10] - nodes[row * 7 + 3];
        }
        return sum;
      },
    };
  },
  native: () => engines.fibrin('../native-experiment/load.js'),
  async cheerio() {
    const cheerio = await import('cheerio');
    const load = (input) =>
      typeof input === 'string'
        ? cheerio.load(input, { scriptingEnabled: false })
        : cheerio.loadBuffer(input, { scriptingEnabled: false });
    return {
      parse: load,
      select: (input) => {
        const $ = load(input);
        const out = [];
        $('a[href]').each((i, a) => {
          const link = $(a);
          out.push(link.text(), link.attr('href'));
        });
        return out;
      },
      walk: (input) => {
        const sum = { elements: 0, text: 0 };
        walkDom(load(input).root().toArray(), sum);
        return sum;
      },
    };
  },
  async parse5() {
    const parse5 = await import('parse5');
    const parse = (input) => parse5.parse(asString(input), { scriptingEnabled: false });
    const walk = (root, visit) => {
      const stack = [root];
      while (stack.length) {
        const node = stack.pop();
        visit(node);
        const children = node.content ? node.content.childNodes : node.childNodes;
        if (children) for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
      }
    };
    return {
      parse,
      // parse5 has no selectors: this is the loop a parse5 user writes by hand
      select: (input) => {
        const out = [];
        walk(parse(input), (node) => {
          if (node.tagName !== 'a') return;
          const href = node.attrs.find((a) => a.name === 'href');
          if (!href) return;
          let text = '';
          walk(node, (n) => n.nodeName === '#text' && (text += n.value));
          out.push(text, href.value);
        });
        return out;
      },
      walk: (input) => {
        const sum = { elements: 0, text: 0 };
        walk(parse(input), (node) => {
          if (node.nodeName === '#text') sum.text += node.value.length;
          else if (node.tagName !== undefined) sum.elements++;
        });
        return sum;
      },
    };
  },
  async htmlparser2() {
    const { parseDocument } = await import('htmlparser2');
    const { selectAll } = await import('css-select');
    const { textContent } = await import('domutils');
    const parse = (input) => parseDocument(asString(input));
    return {
      parse,
      select: (input) => {
        const out = [];
        for (const a of selectAll('a[href]', parse(input))) out.push(textContent(a), a.attribs.href);
        return out;
      },
      walk: (input) => {
        const sum = { elements: 0, text: 0 };
        walkDom(parse(input).children, sum);
        return sum;
      },
    };
  },
  async 'node-html-parser'() {
    const { parse: parseHtml } = await import('node-html-parser');
    const parse = (input) => parseHtml(asString(input));
    return {
      parse,
      select: (input) => {
        const out = [];
        for (const a of parse(input).querySelectorAll('a[href]')) out.push(a.textContent, a.getAttribute('href'));
        return out;
      },
      walk: (input) => {
        const sum = { elements: 0, text: 0 };
        const stack = [parse(input)];
        while (stack.length) {
          const node = stack.pop();
          if (node.nodeType === 3) sum.text += node.rawText.length;
          else if (node.rawTagName) sum.elements++;
          const children = node.childNodes;
          for (let i = 0; i < children.length; i++) stack.push(children[i]);
        }
        return sum;
      },
    };
  },
};

const summary = (got) => (Array.isArray(got) ? got.length / 2 : got?.elements);
const inputs = pages.map((p) => (kind === 'string' ? readFileSync(p, 'utf8') : readFileSync(p)));
const rssBefore = process.resourceUsage().maxRSS;
const importStart = now();
const run = (await engines[engine]())[job];
const out = { importMs: now() - importStart };
const timed = (input) => {
  const start = now();
  const got = run(input);
  return [now() - start, got];
};

if (mode === 'first') {
  out.firstMs = timed(inputs[0])[0];
  for (let i = 0; i < 20; i++) timed(inputs[0]);
  out.warmMs = timed(inputs[0])[0];
} else if (mode === 'memory') {
  const held = run(inputs[0]);
  // maxRSS is in KiB on both runtimes
  out.peakMiB = process.resourceUsage().maxRSS / 1024;
  out.beforeMiB = rssBefore / 1024;
  out.startMiB = rssAtStart / 1024;
  out.check = summary(held);
} else {
  out.ms = [];
  out.check = [];
  for (const input of inputs) {
    timed(input);
    timed(input);
    const reps = input.length > 1_500_000 ? 3 : 7;
    const times = [];
    let got;
    for (let i = 0; i < reps; i++) {
      collect();
      const [ms, result] = timed(input);
      times.push(ms);
      got = result;
    }
    times.sort((a, b) => a - b);
    out.ms.push(times[times.length >> 1]);
    out.check.push(summary(got));
  }
}
console.log(JSON.stringify(out));
