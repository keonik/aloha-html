// Selector handling that cheerio has beyond CSS: find() relative to each element, and :first,
// :last and :eq(), which pick by position among the matches so far and so cannot be matched one
// element at a time. (:contains is part of the engine.) A selector without them goes straight
// through.
import { select, SelectorError } from './core.js';

const POSITIONAL = /:(?:first|last|eq)(?![-\w])/;

/** Visit each character of `css` with its bracket depth and open quote. */
function walk(css, visit) {
  let depth = 0;
  let quote = '';
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '\\') i++;
    else if (quote) quote = c === quote ? '' : quote;
    else if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    visit(i, c, depth, quote);
  }
}

export function split(css) {
  const parts = [];
  let start = 0;
  walk(css, (i, c, depth, quote) => {
    if (c === ',' && depth === 0 && !quote) {
      parts.push(css.slice(start, i));
      start = i + 1;
    }
  });
  parts.push(css.slice(start));
  return parts;
}

/**
 * cheerio's find() reads a selector as relative to each element: in find('div p') the div has to
 * be inside it too. A selector with no combinator means the same either way, and is left alone.
 */
function scoped(css) {
  if (!/[\s>+~,]/.test(css.trim())) return css;
  // an empty part is left empty, so that it is still refused
  return split(css)
    .map((p) => (p.trim() === '' || p.includes(':scope') ? p : `:scope ${p.trim()}`))
    .join(',');
}

/** Where the first combinator of `css` is, or its length. */
function compoundEnd(css) {
  let end = css.length;
  walk(css, (i, c, depth, quote) => {
    if (end === css.length && depth === 0 && !quote && /[\s>+~]/.test(c) && css[i - 1] !== '\\') end = i;
  });
  return end;
}

/** The first positional pseudo-class outside brackets, as `{head, apply, rest}`. */
function positional(css) {
  let found;
  walk(css, (i, c, depth, quote) => {
    if (found || c !== ':' || depth !== 0 || quote) return;
    const match = /^:(first|last|eq)(?![-\w])(?:\(\s*([+-]?\d+)\s*\))?/.exec(css.slice(i));
    if (!match) return;
    const [all, name, argument] = match;
    if ((name === 'eq') !== (argument !== undefined)) throw new SelectorError(`bad :${name} in: ${css}`);
    const at = name === 'first' ? 0 : name === 'last' ? -1 : Number(argument);
    found = { before: css.slice(0, i), head: css.slice(0, i), at, rest: css.slice(i + all.length) };
  });
  if (!found) {
    // it is there, but inside :not() or :has(), where position has nothing to count
    if (POSITIONAL.test(css.replace(/\[[^\]]*\]|"[^"]*"|'[^']*'/g, ''))) {
      throw new SelectorError(`:first, :last and :eq are not supported inside brackets: ${css}`);
    }
    return undefined;
  }
  const head = found.head.trimEnd();
  if (head === '' || /[>+~]$/.test(head)) found.head += '*';
  return found;
}

const pick = (rows, at) => {
  const row = rows.at(at);
  return row === undefined ? [] : [row];
};

const union = (lists) => [...new Set(lists.flat())].sort((a, b) => a - b);

/** Matches of one complex selector under any of `contexts` (the whole document if none). */
function matches(source, css, contexts) {
  if (contexts === undefined) return select(source, css);
  const relative = scoped(css);
  if (contexts.length === 1) return select(source, relative, contexts[0]);
  return union(contexts.map((row) => select(source, relative, row)));
}

/** Apply what follows a positional pseudo-class to the rows it picked. */
function after(source, rows, rest) {
  // first, whatever is left of the same compound: conditions on the rows themselves
  const cut = compoundEnd(rest);
  const compound = rest.slice(0, cut);
  const tail = rest.slice(cut);
  if (compound !== '') {
    const next = positional(compound);
    const condition = next ? next.before : compound;
    let kept = rows;
    if (condition !== '') {
      const all = new Set(select(source, `*${condition}`));
      kept = rows.filter((row) => all.has(row));
    }
    return next ? after(source, pick(kept, next.at), next.rest + tail) : after(source, kept, tail);
  }
  if (tail.trim() === '') return rows;
  if (/^\s*[+~]/.test(tail)) throw new SelectorError('a sibling selector after :first, :last or :eq is not supported');
  const next = positional(tail);
  const inside = `:scope ${next ? next.head : tail}`;
  const found = union(rows.map((row) => select(source, inside, row)));
  return next ? after(source, pick(found, next.at), next.rest) : found;
}

/**
 * Rows matching `css`, as `$(css)` answers, or `find(css)` when `contexts` are given.
 */
export function query(doc, css, contexts) {
  const source = doc.source;
  if (!POSITIONAL.test(css)) return matches(source, css, contexts);
  return union(
    split(css).map((part) => {
      const found = positional(part.trim());
      if (!found) return matches(source, part, contexts);
      return after(source, pick(matches(source, found.head, contexts), found.at), found.rest);
    }),
  );
}

/** Which of `rows` match `css`, for filter(), not() and is(). */
export function among(doc, rows, css) {
  const source = doc.source;
  if (!POSITIONAL.test(css)) {
    const matching = new Set(select(source, css));
    return new Set(rows.filter((row) => matching.has(row)));
  }
  const kept = new Set();
  for (const part of split(css)) {
    const found = positional(part.trim());
    if (found && (compoundEnd(found.head) < found.head.length || compoundEnd(found.rest) < found.rest.length)) {
      throw new SelectorError(`:first, :last and :eq take no combinator here: ${css}`);
    }
    const matching = new Set(select(source, found ? found.head.trim() : part));
    let out = rows.filter((row) => matching.has(row));
    if (found) out = after(source, pick(out, found.at), found.rest);
    for (const row of out) kept.add(row);
  }
  return kept;
}
