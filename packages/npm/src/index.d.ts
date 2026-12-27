/** A read-only node, with the property names of cheerio's (domhandler) nodes. */
export interface Node {
  readonly type: 'root' | 'tag' | 'script' | 'style' | 'text' | 'comment' | 'directive';
  /** Elements only. */
  readonly name: string | undefined;
  readonly tagName: string | undefined;
  readonly namespace: string;
  /** Text, comment and doctype nodes only. */
  readonly data: string | undefined;
  /** Elements only. A fresh object on every read. */
  readonly attribs: Record<string, string> | undefined;
  readonly parent: Node | null;
  readonly children: Node[];
  readonly firstChild: Node | null;
  readonly next: Node | null;
  readonly prev: Node | null;
  readonly nextSibling: Node | null;
  readonly previousSibling: Node | null;
}

export interface Mapped<T> {
  readonly length: number;
  get(): T[];
  get(i: number): T | undefined;
  toArray(): T[];
}

export interface Selection extends Iterable<Node> {
  readonly length: number;
  readonly [index: number]: Node;

  /** Text of every element and everything under it. */
  text(): string;
  /** An attribute of the first element. Read-only. */
  attr(name: string): string | undefined;
  attr(): Record<string, string> | undefined;
  /** Inner HTML of the first element. */
  html(): string | null;
  /** Outer HTML of every element. */
  toString(): string;
  hasClass(name: string): boolean;

  find(selector: string): Selection;
  filter(selector: string): Selection;
  filter(test: (this: Node, index: number, node: Node) => boolean): Selection;
  is(selector: string): boolean;
  closest(selector: string): Selection;
  children(selector?: string): Selection;
  parent(selector?: string): Selection;
  next(selector?: string): Selection;
  prev(selector?: string): Selection;
  eq(index: number): Selection;
  first(): Selection;
  last(): Selection;

  each(fn: (this: Node, index: number, node: Node) => unknown): this;
  map<T>(fn: (this: Node, index: number, node: Node) => T | T[] | null | undefined): Mapped<T>;
  get(): Node[];
  get(index: number): Node | undefined;
  toArray(): Node[];
}

/** The flat node table: see `STRIDE` words per row in document order. */
export interface Table {
  count: number;
  nodes: Uint32Array;
  attrs: Uint32Array;
  text: string;
  other: string;
  names: string[];
}

export interface Root {
  (selector?: string | Node | Iterable<Node> | Selection | null, context?: string | Node | Selection): Selection;
  root(): Selection;
  text(selection?: Selection): string;
  /** The whole document, or the outer HTML of what `target` selects. */
  html(target?: string | Node | Selection): string;
  table(): Table;
}

/**
 * Parse a document. Text is taken as it is; for bytes the encoding is sniffed. Nothing needs
 * freeing.
 */
export function load(input: string | Uint8Array | ArrayBuffer, options?: null, isDocument?: boolean): Root;

/** The parser itself failed; it has already been replaced and later calls work. */
export class ParserError extends Error {}
/** The selector is invalid or uses something this engine does not have. */
export class SelectorError extends Error {}
