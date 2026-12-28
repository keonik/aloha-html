export interface Node {
  readonly type: 'root' | 'tag' | 'script' | 'style' | 'text' | 'comment' | 'directive';
  readonly name: string | undefined;
  readonly tagName: string | undefined;
  readonly namespace: string;
  readonly data: string | undefined;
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

  text(): string;
  attr(name: string): string | undefined;
  attr(): Record<string, string> | undefined;
  html(): string | null;
  toString(): string;
  hasClass(name: string): boolean;

  find(selector: string): Selection;
  filter(match: string | Node | Selection): Selection;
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

  siblings(selector?: string): Selection;
  parents(selector?: string): Selection;
  parentsUntil(until?: string | Node | Selection | ((this: Node, index: number, node: Node) => boolean), filter?: string): Selection;
  nextAll(selector?: string): Selection;
  prevAll(selector?: string): Selection;
  contents(): Selection;
  not(match: string | Node | Selection | ((this: Node, index: number, node: Node) => boolean)): Selection;
  has(selectorOrNode: string | Node | Selection): Selection;
  slice(start?: number, end?: number): Selection;
  add(what: string | Node | Selection | Node[], context?: string | Node | Selection): Selection;
  end(): Selection;
  index(what?: string | Node | Selection): number;
  data(): Record<string, unknown> | undefined;
  data(name: string): unknown;
  val(): string | string[] | undefined;

  each(fn: (this: Node, index: number, node: Node) => unknown): this;
  map<T>(fn: (this: Node, index: number, node: Node) => T | T[] | null | undefined): Mapped<T>;
  get(): Node[];
  get(index: number): Node | undefined;
  toArray(): Node[];
}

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
  html(target?: string | Node | Selection): string;
  table(): Table;
}

export function load(input: string | Uint8Array | ArrayBuffer, options?: null, isDocument?: boolean): Root;

export class ParserError extends Error {}
export class ReadOnlyError extends Error {}
export class SelectorError extends Error {}
