/**
 * Where each block of a template reads from, so that a field inside `{{#with}}` or
 * `{{#each}}` is known by its path in the data of the document.
 *
 * @module extensions/template-scopes
 */

import { CalendarDate } from '../core/dates/calendar-date.js';

const BLOCKED_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

/** A path of a template, as its parser gives it. */
export interface PathNode {
  type: string;
  original?: unknown;
  parts: string[];
  data?: boolean;
  depth?: number;
  path: { original?: unknown };
  params: PathNode[];
  value?: unknown;
}

/** A value that a block names with `as |name|`. */
interface NamedValue {
  path?: string[];
  value: unknown;
}

/** What `this` is in a block, and how it was reached. */
export interface Scope {
  context: unknown;
  /** Keys from the data of the document; without them, `this` is not part of it */
  path?: string[];
  /** The scope of `../` */
  up?: Scope;
  names: Readonly<Record<string, NamedValue>>;
}

/** A field that a template reads. */
export interface FieldRead {
  path?: string[];
  value: unknown;
}

/** Any element of a list or of an object, in the path of a template that has not run. */
export const ANY = '*';

/** The value at some keys of an object, through its own properties only. */
export function valueAt(scope: unknown, path: string[]): unknown {
  let current = scope;
  for (const key of path) {
    if (
      current === null ||
      typeof current !== 'object' ||
      current instanceof Date ||
      current instanceof CalendarDate ||
      BLOCKED_KEYS.has(key) ||
      (Array.isArray(current) && !/^\d+$/.test(key)) ||
      !Object.hasOwn(current, key)
    ) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

export function rootScope(context: unknown): Scope {
  return { context, path: [], names: {} };
}

/** The scope inside a block. As in Handlebars, `../` is of the last block that changed `this`. */
export function innerScope(
  outer: Scope,
  { context, path, names = {} }: { context: unknown; path?: string[]; names?: Scope['names'] }
): Scope {
  const changes = context != outer.context;
  return {
    context,
    path,
    up: changes ? outer : outer.up,
    names: Object.keys(names).length > 0 ? { ...outer.names, ...names } : outer.names,
  };
}

/** The name of a path that is one of `as |name|`. */
export function namedBy(node: PathNode, scope: Pick<Scope, 'names'>): string | undefined {
  const [first] = node.parts;
  const isScoped = /^(?:this\b|\.)/.test(String(node.original));
  if (node.data || node.depth || isScoped || first === undefined) return undefined;
  return Object.hasOwn(scope.names, first) ? first : undefined;
}

/** What a path reads, or `undefined` when it is not a field (`@index`, a literal). */
export function readPath(node: PathNode, scope: Scope, root: Scope): FieldRead | undefined {
  if (node.type !== 'PathExpression') return undefined;
  if (node.data && node.parts[0] !== 'root') return undefined;

  const name = namedBy(node, scope);
  let from: NamedValue;
  let keys = node.parts;
  if (name !== undefined) {
    from = scope.names[name];
    keys = keys.slice(1);
  } else {
    let start: Scope | undefined = node.data ? root : scope;
    for (let depth = node.depth ?? 0; depth > 0; depth--) start = start?.up;
    if (node.data) keys = keys.slice(1);
    from = { path: start?.path, value: start?.context };
  }
  return {
    path: from.path && [...from.path, ...keys],
    value: valueAt(from.value, keys),
  };
}

/** What an operand reads: a path, or `(lookup object key)`. */
export function readOperand(
  node: PathNode,
  scope: Scope,
  root: Scope,
  variable: (name: string) => unknown = () => undefined
): FieldRead | undefined {
  if (node.type !== 'SubExpression') return readPath(node, scope, root);
  if (node.path.original !== 'lookup' || node.params.length !== 2) return undefined;
  const object = readOperand(node.params[0], scope, root, variable);
  const key = keyOf(node.params[1], scope, root, variable);
  if (!object?.path || key === undefined) return undefined;
  return { path: [...object.path, key], value: valueAt(object.value, [key]) };
}

function keyOf(
  node: PathNode,
  scope: Scope,
  root: Scope,
  variable: (name: string) => unknown
): string | undefined {
  let value: unknown;
  if (node.type.endsWith('Literal')) value = node.value;
  else if (node.data && node.parts[0] !== 'root') value = variable(node.parts[0]);
  else value = readOperand(node, scope, root, variable)?.value;
  return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;
}

/** Whether a path of a template, with {@link ANY} in it, reads a key of the data or is inside it. */
export function readsKey(path: readonly string[], key: string, isList: boolean): boolean {
  const matches = (keys: readonly string[]): boolean => {
    if (!keys.includes(ANY)) return keys.join('.') === key;
    const pattern = keys
      .map(part => (part === ANY ? '[^.]+' : part.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')))
      .join('\\.');
    return new RegExp(`^${pattern}$`).test(key);
  };
  if (matches(path)) return true;
  return isList && path.some((_part, length) => length > 0 && matches(path.slice(0, length)));
}
