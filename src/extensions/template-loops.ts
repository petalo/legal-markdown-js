/**
 * The template pass: one run of Handlebars over the assembled document.
 *
 * The template is parsed, checked and rewritten as a tree before it runs:
 *
 * - every expression that prints becomes a call of the renderer, which keeps the
 *   value in the {@link ValueTable} of the document and prints a marker. The
 *   result of the pass has no values in it;
 * - what cannot be evaluated (a condition that is not one expression, a helper
 *   that does not exist) is an error, also in a branch that does not run;
 * - an error carries the line of the template it comes from.
 *
 * Everything that belongs to one document travels in the arguments: two documents
 * can be rendered at once.
 *
 * @module extensions/template-loops
 */

import type Handlebars from 'handlebars';
import { CalendarDate, documentDateFormat } from '../core/dates/calendar-date.js';
import {
  isMissing,
  renderValue,
  Unresolved,
  type ValueRules,
} from '../core/pipeline/render-value.js';
import type { ValueSpan, ValueTable } from '../core/pipeline/value-table.js';
import { LegalMarkdownError, TemplateError } from '../errors/index.js';
import type { YamlValue } from '../types.js';
import { splitBlanks } from '../utils/split-blanks.js';
import { BLOCK_HELPERS, CLAUSE_HELPER, handlebarsInstance } from './handlebars-engine.js';
import {
  ANY,
  innerScope,
  namedBy,
  readOperand,
  rootScope,
  valueAt,
  type PathNode,
  type Scope,
} from './template-scopes.js';
import type { FieldTracker } from './tracking/field-tracker.js';

/** Iterations that all the loops of a document may add up to. */
export const MAX_LOOP_ITERATIONS = 100_000;

/** The helper that prints, and the block that tracks its content. */
const PRINT_HELPER = '__lmPrint';
const TRACK_HELPER = 'trackField';
/** The scope of a block, among the data of Handlebars. */
const SCOPE = '__lmScope';

export { valueAt };

export { CLAUSE_HELPER };

/** What a render needs besides the template. */
export interface RenderContext {
  /** The data of the template */
  metadata: Record<string, YamlValue>;
  /** Keeps the values that are printed */
  values: ValueTable;
  /** Records the fields that are printed */
  tracker?: FieldTracker;
  /** Receives the path of each field the template reads, printed or not, with `*` for any item */
  onRead?: (path: string[]) => void;
  /** Receives each expression without a value, as written between its braces */
  onUnresolved?: (expression: string) => void;
  /** Receives the value of the condition of each optional clause that is evaluated */
  onClause?: (clause: number, value: unknown) => void;
  /** How values are read */
  valueRules?: ValueRules;
  /** Surround what `{{#if}}` and `{{#unless}}` print with a tracking span */
  highlightBranches?: boolean;
}

/** An error of a template, with the place it comes from. */
export class LocatedTemplateError extends TemplateError {
  constructor(
    message: string,
    /** 1-based line of the template */
    readonly line: number,
    /** For the condition of an optional clause, its position among the clauses */
    readonly clause?: number,
    options?: ErrorOptions
  ) {
    super(message, { line }, options);
  }
}

/** A node of the template, with the properties this module uses. */
interface TemplateNode {
  type: string;
  loc: { start: { line: number; column: number } };
  path: TemplateNode;
  params: TemplateNode[];
  hash?: { pairs: { key: string; value: TemplateNode }[] };
  body: TemplateNode[];
  program?: TemplateNode;
  inverse?: TemplateNode;
  blockParams?: string[];
  escaped?: boolean;
  original?: unknown;
  parts: string[];
  data?: boolean;
  depth?: number;
}

/** An expression that prints. */
interface Print {
  kind: 'field' | 'path' | 'helper';
  /** The field or the helper */
  name: string;
  /** For a helper, the place of the call in the template */
  loc?: TemplateNode['loc'];
  markdown: boolean;
  /** Name of the field in the tracking span; without it there is no span */
  field?: string;
  /** For a field, its keys */
  keys: string[];
  /** The fields it reads, as written */
  reads: Read[];
  /** A helper that only reads loop data, as in `{{add @index 1}}` */
  isLoopData?: boolean;
}

type BlockOptions = Handlebars.HelperOptions & { loc?: TemplateNode['loc'] };

/** A field that an expression reads. */
interface Read {
  name: string;
  node: TemplateNode;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Helper = (this: any, ...args: any[]) => unknown;

/**
 * Renders a template. The result has a marker in place of each value.
 *
 * @throws {LocatedTemplateError} When the template is not valid or a helper fails
 */
export function renderTemplate(template: string, context: RenderContext): string {
  const content = preprocessConditionalComparisons(
    normalizeTodayVariable(normalizeIndexes(template), documentDateFormat(context.metadata))
  );
  const source = new TemplateSource(template, content);
  rejectLegacySyntax(source);
  rejectChainedComparisons(source);
  const prepared = new TemplatePreparation(parseTemplate(content, source), source);
  const run = new TemplateRun(prepared, context);
  if (context.onRead) prepared.reads.forEach(context.onRead);

  return handlebarsInstance.compile(prepared.program, { noEscape: true })(context.metadata, {
    helpers: run.helpers(),
    data: { [SCOPE]: run.root },
  });
}

/** The tags of a template as they are written, to name the one that fails. */
class TemplateSource {
  private tags?: { line: number; text: string }[];
  /** Where the tags and the lines of the parsed text start */
  private parsedTags?: number[];
  private parsedLines: number[] = [];

  constructor(
    readonly text: string,
    /** The text that is parsed, with the same tags */
    private readonly parsed: string
  ) {}

  error(
    line: number,
    reason: string,
    details: { clause?: number; tag?: string; cause?: unknown } = {}
  ): LocatedTemplateError {
    const tag = details.tag ? `${shorten(details.tag)}: ` : '';
    return new LocatedTemplateError(`${tag}${reason}`, line, details.clause, {
      cause: details.cause,
    });
  }

  /** The tag a node of the parsed template belongs to. */
  tagAt({ start }: TemplateNode['loc']): string | undefined {
    if (!this.parsedTags) {
      this.parsedTags = Array.from(this.parsed.matchAll(TAG), match => match.index);
      this.parsedLines = [0];
      for (let at = this.parsed.indexOf('\n'); at >= 0; at = this.parsed.indexOf('\n', at + 1)) {
        this.parsedLines.push(at + 1);
      }
    }
    const position = this.parsedLines[start.line - 1] + start.column;
    // The last tag that starts there or before
    let [low, high] = [0, this.parsedTags.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (this.parsedTags[middle] <= position) low = middle + 1;
      else high = middle;
    }
    return this.list()[low - 1]?.text;
  }

  lineAt(position: number): number {
    return this.text.slice(0, position).split('\n').length;
  }

  list(): { line: number; text: string }[] {
    if (!this.tags) {
      this.tags = [];
      let line = 1;
      let position = 0;
      for (const match of this.text.matchAll(TAG)) {
        line += countLines(this.text.slice(position, match.index));
        position = match.index;
        this.tags.push({ line, text: match[0] });
      }
    }
    return this.tags;
  }
}

/** Tags are one to one before and after the preprocessing. */
const TAG = /\{\{~?!--[^]*?--~?\}\}|\{\{\{[^]*?\}\}\}|\{\{[^]*?\}\}/g;
const SHOWN_TAG = 60;

function countLines(text: string): number {
  let lines = 0;
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) lines++;
  return lines;
}

function shorten(tag: string): string {
  const line = tag.replace(/\s+/g, ' ');
  return line.length > SHOWN_TAG ? `${line.slice(0, SHOWN_TAG)}...` : line;
}

/** A replacement of a tag, with as many lines as it had. */
function keepLines(tag: string, replacement: string): string {
  const missing = countLines(tag) - countLines(replacement);
  return missing > 0 ? replacement.replace(/\}\}$/, `${'\n'.repeat(missing)}}}`) : replacement;
}

function rejectLegacySyntax(source: TemplateSource): void {
  for (const pattern of LEGACY_SYNTAX) {
    const match = pattern.exec(source.text);
    if (!match) continue;
    const line = source.lineAt(match.index);
    throw source.error(
      line,
      'Legacy template syntax detected. Please migrate to Handlebars syntax.\n' +
        '  {{helper(arg1, arg2)}} → {{helper arg1 arg2}}\n' +
        '  {{price * quantity}} → {{multiply price quantity}}\n' +
        '  {{"$" + price}} → {{concat "$" price}}',
      { tag: source.list().find(tag => tag.line >= line)?.text }
    );
  }
}

const LEGACY_SYNTAX = [
  // Functions, mathematics and concatenation of strings
  /\{\{\s*\w+\(/,
  /\{\{\s*[\w.]+\s+[+\-*/]\s+[\w.]+\s*\}\}/,
  /\{\{\s*["'][^"']*["']\s*[+\-*/]\s*[\w.]+\s*\}\}/,
  /\{\{\s*[\w.]+\s*[+\-*/]\s*["'][^"']*["']\s*\}\}/,
];

function rejectChainedComparisons(source: TemplateSource): void {
  for (const { line, text } of source.list()) {
    const condition = CONDITION_TAG.exec(text)?.[1];
    const problem = condition && chainedComparison(condition);
    if (problem) throw source.error(line, problem, { tag: text });
  }
}

/** A tag whose condition may have operators; the clauses are checked before. */
const CONDITION_TAG = /^\{\{\s*(?:#if|#unless|else\s+if)\s+([^}]+)\}\}$/;

function parseTemplate(content: string, source: TemplateSource): TemplateNode {
  try {
    return handlebarsInstance.parseWithoutProcessing(content) as unknown as TemplateNode;
  } catch (cause) {
    throw syntaxError(source, cause);
  }
}

/** Finds the tag a template does not parse for. */
function syntaxError(source: TemplateSource, cause: unknown): LocatedTemplateError {
  const open: { line: number; text: string; name: string }[] = [];
  for (const tag of source.list()) {
    const [, kind, name] = /^\{\{~?\s*([#^/]?)>?\s*([^\s}~]*)/.exec(tag.text)!;
    const isElse = kind === '' && /^else\b/.test(name);
    if (kind === '/') {
      const block = open.pop();
      if (block?.name !== name) {
        const reason = block
          ? `it closes ${shorten(block.text)} of line ${block.line}, which is not a "${name}"`
          : 'there is no open block for it';
        return source.error(tag.line, reason, { tag: tag.text, cause });
      }
      continue;
    }
    // `{{^}}` is an else
    if (kind === '^' && name === '') continue;
    const complete = kind
      ? `${tag.text}{{/${name}}}`
      : isElse
        ? `{{#if x}}${tag.text}{{/if}}`
        : tag.text;
    if (!parses(complete)) {
      return source.error(tag.line, 'it is not a valid expression', { tag: tag.text, cause });
    }
    if (kind) open.push({ line: tag.line, text: tag.text, name });
  }

  const position = source.text.replace(TAG, tag => ' '.repeat(tag.length)).indexOf('{{');
  if (position >= 0) {
    const tag = source.text.slice(position).split('\n')[0];
    return source.error(source.lineAt(position), 'there is no }} for it', { tag, cause });
  }
  const unclosedBlock = open.at(-1);
  if (unclosedBlock) {
    return source.error(unclosedBlock.line, `there is no {{/${unclosedBlock.name}}} for it`, {
      tag: unclosedBlock.text,
      cause,
    });
  }
  const message = cause instanceof Error ? cause.message : String(cause);
  const line = Number(/on line (\d+)|- (\d+):\d+$/.exec(message)?.slice(1).find(Boolean) ?? 1);
  return source.error(line, 'the template is not valid', { cause });
}

/** `{{list.0.name}}`, as Handlebars writes it: `{{list.[0].name}}`. */
function normalizeIndexes(template: string): string {
  return template.replace(/\{\{~?\s*[\p{L}_][\p{L}\p{N}_.-]*\s*~?\}\}/gu, tag =>
    tag.replace(/\.(\d+)(?=[.\s~}])/g, '.[$1]')
  );
}

function parses(template: string): boolean {
  try {
    handlebarsInstance.parseWithoutProcessing(
      preprocessConditionalComparisons(
        normalizeTodayVariable(normalizeIndexes(template), undefined)
      )
    );
    return true;
  } catch {
    return false;
  }
}

/** Checks a parsed template and rewrites its printing expressions. */
class TemplatePreparation {
  readonly prints: Print[] = [];
  /** The clause each helper call of a condition belongs to, by its place */
  readonly clauseOf = new Map<string, number>();
  /** The operands of each helper call that are literals, by its place */
  readonly literalsOf = new Map<string, Set<number>>();
  /** The blocks, by their place */
  readonly blocks = new Map<string, TemplateNode>();
  /** The paths of the fields that the template reads */
  readonly reads: string[][] = [];
  private readonly root: Scope = rootScope(undefined);
  private clauses = 0;

  constructor(
    readonly program: TemplateNode,
    readonly source: TemplateSource
  ) {
    this.prepareProgram(program, this.root);
  }

  private prepareProgram(program: TemplateNode | undefined, scope: Scope): void {
    if (!program) return;
    for (const node of program.body) {
      switch (node.type) {
        case 'MustacheStatement':
          this.prepareMustache(node, scope);
          break;
        case 'BlockStatement':
          this.prepareBlock(node, scope);
          break;
        case 'ContentStatement':
        case 'CommentStatement':
          break;
        default:
          throw this.error(
            node,
            node.type.startsWith('Partial')
              ? 'partials are not supported; use @import'
              : 'this syntax is not supported'
          );
      }
    }
  }

  private prepareBlock(node: TemplateNode, scope: Scope): void {
    const name = String(node.path.original);
    const clause = name === CLAUSE_HELPER ? this.clauses++ : undefined;
    const takesOne = BLOCK_HELPERS.has(name) || name === TRACK_HELPER;
    const operands = node.params.length + (node.hash?.pairs.length ?? 0);
    const optionPairs = node.hash?.pairs.filter(pair => pair.key === 'includeZero').length ?? 0;

    if (takesOne) {
      if (node.params.length !== 1 || operands !== 1 + optionPairs) {
        throw this.error(node, CONDITION_HELPERS.has(name) ? ONE_CONDITION : ONE_OPERAND, clause);
      }
    } else if (hasHelper(name)) {
      throw this.error(node, `"${name}" is not a block; write it as {{${name} ...}}`);
    } else if (operands > 0) {
      throw this.error(node, `there is no block "${name}"`);
    }
    this.checkOperands(node, node, CONDITION_HELPERS.has(name), clause);

    this.blocks.set(placeOf(node.loc), node);
    const operand = blockOperand(node);
    this.addReads(operandReads([operand]), scope);
    this.prepareProgram(node.program, this.scopeIn(node, operand, name, scope));
    this.prepareProgram(node.inverse, scope);
  }

  /** The scope of a block that has not run. */
  private scopeIn(node: TemplateNode, operand: TemplateNode, name: string, scope: Scope): Scope {
    if (takesOneOf(name) && name !== 'each' && name !== 'with') return scope;
    const path = readOperand(operand as PathNode, scope, this.root)?.path;
    // Whether the block of a field goes through a list is not known until it runs
    const inner = path && name === 'each' ? [...path, ANY] : path;
    return innerScope(scope, { context: {}, path: inner, names: namesOf(node, inner) });
  }

  private addReads(reads: Read[], scope: Scope): void {
    for (const { node } of reads) {
      const path = readOperand(node as PathNode, scope, this.root)?.path;
      if (path && path.length > 0) this.reads.push(path);
    }
  }

  /** Checks that every operand can be evaluated. */
  private checkOperands(
    node: TemplateNode,
    tag: TemplateNode,
    inCondition: boolean,
    clause?: number
  ): void {
    if (clause !== undefined) this.clauseOf.set(placeOf(node.loc), clause);
    // `null` or `undefined` is a literal when it skips an option, not as the value itself
    const literals = node.params.flatMap(({ type }, index) =>
      VALUE_LITERALS.has(type) || (index > 0 && type.endsWith('Literal')) ? [index] : []
    );
    if (literals.length > 0) this.literalsOf.set(placeOf(node.loc), new Set(literals));
    const operands = [...node.params, ...(node.hash?.pairs.map(pair => pair.value) ?? [])];
    for (const operand of operands) {
      if (operand.type !== 'SubExpression') continue;
      const name = String(operand.path.original);
      if (!isHelperCall(operand)) {
        const hint = inCondition ? `; ${ONE_CONDITION}` : '';
        throw this.error(tag, `there is no helper "${name}"${hint}`, clause);
      }
      this.checkOperands(operand, tag, inCondition, clause);
    }
  }

  private prepareMustache(node: TemplateNode, scope: Scope): void {
    const { path } = node;
    const markdown = node.escaped === false;
    const isCall = node.params.length > 0 || node.hash !== undefined;
    const name = literalName(path).replace(/\.\[(\d+)\]/g, '.$1');

    let print: Print;
    let value: TemplateNode;
    if (isCall) {
      if (!isHelperCall(node)) throw this.error(node, `there is no helper "${name}"`);
      this.checkOperands(node, node, false);
      const operands = operandsOf(node);
      const names = fieldNames(operands, scope);
      const field = names.length === 1 ? names[0] : name;
      const isLoopData = names.length === 0 && readsLoopData(node);
      const reads = operandReads(
        name === 'lookup' ? [{ ...node, type: 'SubExpression' }] : operands
      );
      print = { kind: 'helper', name, loc: node.loc, markdown, field, keys: [], reads, isLoopData };
      value = { ...node, type: 'SubExpression' };
    } else if (path.type !== 'PathExpression') {
      print = { kind: 'field', name, markdown, field: name, keys: [name], reads: [] };
      value = thisExpression(node);
    } else if (path.parts.length === 0 && !path.data && !path.depth) {
      print = { kind: 'path', name, markdown, field: '.', keys: [], reads: [] };
      value = path;
    } else if (path.data || path.depth || name.startsWith('./') || namedBy(path, scope)) {
      // `@index` and the like are no field
      const isField = !path.data || path.parts[0] === 'root';
      const field = isField ? name.replace(/^(?:\.\.?\/|@root\.)+/, '') : undefined;
      const isLoopData = isLoopVariable(path);
      print = { kind: 'path', name, markdown, field, keys: [], reads: [], isLoopData };
      value = path;
    } else {
      print = { kind: 'field', name, markdown, field: name, keys: path.parts, reads: [] };
      value = thisExpression(node);
    }

    if (!isCall) print.reads = [{ name, node: printedPath(node) }];
    this.addReads(print.reads, scope);

    node.params = [value, numberLiteral(node, this.prints.push(print) - 1)];
    node.hash = undefined;
    node.path = pathExpression(node, PRINT_HELPER, [PRINT_HELPER]);
  }

  private error(node: TemplateNode, reason: string, clause?: number): LocatedTemplateError {
    const { line } = node.loc.start;
    const tag = clause === undefined ? this.source.tagAt(node.loc) : undefined;
    return this.source.error(line, reason, { clause, tag });
  }
}

function literalName({ original, type }: TemplateNode): string {
  if (original !== undefined) return String(original);
  return type === 'NullLiteral' ? 'null' : 'undefined';
}

const VALUE_LITERALS = new Set(['StringLiteral', 'NumberLiteral', 'BooleanLiteral']);
const CONDITION_HELPERS = new Set(['if', 'unless', CLAUSE_HELPER]);
const ONE_CONDITION =
  'a condition is a single expression: join two with && or ||, negate with !, ' +
  'and write a helper call in parentheses, as in (and a b)';
const ONE_OPERAND = 'it takes one operand; a helper call goes in parentheses';

function placeOf(loc: TemplateNode['loc'] | undefined): string {
  return loc ? `${loc.start.line}:${loc.start.column}` : '';
}

function hasHelper(name: string): boolean {
  return Object.hasOwn(handlebarsInstance.helpers, name) && !HOOKS.has(name);
}

/** Handlebars keeps these among its helpers. */
const HOOKS = new Set(['helperMissing', 'blockHelperMissing']);

function isHelperCall({ path }: TemplateNode): boolean {
  const name = String(path.original);
  return (
    path.type === 'PathExpression' && !path.data && hasHelper(name) && !BLOCK_HELPERS.has(name)
  );
}

/** Operands a helper needs, when it is not one. */
const REQUIRED_OPERANDS: Record<string, number> = {
  ...Object.fromEntries(['today', 'concat', 'and', 'or', 'log'].map(name => [name, 0])),
  ...Object.fromEntries(
    [
      ...['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'lookup'],
      ...['add', 'subtract', 'multiply', 'divide', 'modulo', 'power', 'max', 'min'],
      ...['addDays', 'addMonths', 'addYears'],
      ...['contains', 'padEnd', 'padStart', 'pluralize', 'replaceAll', 'truncate'],
    ].map(name => [name, 2])
  ),
};

/** Helpers that print each operand. */
const JOINING_HELPERS = new Set(['concat', 'join']);

/** Helpers that a condition can ask about a value that is not there. */
const PREDICATES = new Set([
  ...['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'and', 'or', 'not'],
  ...['contains', 'length'],
]);

function operandsOf(node: TemplateNode): TemplateNode[] {
  return [...node.params, ...(node.hash?.pairs.map(pair => pair.value) ?? [])];
}

/** What a block is about: its operand or, in a block of a field, the field. */
function blockOperand(node: TemplateNode): TemplateNode {
  return node.params[0] ?? node.path;
}

function takesOneOf(name: string): boolean {
  return BLOCK_HELPERS.has(name) || name === TRACK_HELPER;
}

/** The values that a block names with `as |value key|`. */
function namesOf(
  node: TemplateNode,
  path: string[] | undefined,
  value?: unknown,
  key?: unknown
): Scope['names'] {
  const [first, second] = node.program?.blockParams ?? [];
  return {
    ...(first !== undefined && { [first]: { path, value } }),
    // The key is no field
    ...(second !== undefined && { [second]: { value: key } }),
  };
}

/** The path an expression without operands prints, also when it is written as a literal. */
function printedPath(node: TemplateNode): TemplateNode {
  const { path } = node;
  if (path.type === 'PathExpression') return path;
  const name = literalName(path);
  return pathExpression(node, name, [name]);
}

/** The fields some operands read: one for each way it is written. */
function operandReads(operands: TemplateNode[]): Read[] {
  const reads = new Map<string, TemplateNode>();
  const collect = (operand: TemplateNode): void => {
    if (operand.type === 'SubExpression') {
      const [object, key] = operand.params;
      // Of a `lookup`, the field is the one it finds
      if (String(operand.path.original) === 'lookup' && key) {
        reads.set(`lookup ${placeOf(operand.loc)}`, operand);
        collect(key);
        if (object.type === 'SubExpression') collect(object);
      } else {
        operandsOf(operand).forEach(collect);
      }
    } else if (operand.type === 'PathExpression') {
      if (!operand.data || operand.parts[0] === 'root') reads.set(literalName(operand), operand);
    }
  };
  operands.forEach(collect);
  return Array.from(reads, ([name, node]) => ({ name, node }));
}

/** The names of the fields of some operands, for the tracking span of a helper. */
function fieldNames(operands: TemplateNode[], scope: Scope): string[] {
  const names = new Set<string>();
  const collect = (operand: TemplateNode): void => {
    if (operand.type === 'SubExpression') {
      operandsOf(operand).forEach(collect);
    } else if (
      operand.type === 'PathExpression' &&
      !operand.data &&
      !operand.depth &&
      operand.parts.length > 0 &&
      !namedBy(operand as PathNode, scope)
    ) {
      names.add(String(operand.original));
    }
  };
  operands.forEach(collect);
  return [...names];
}

/** Whether an expression reads `@index` or another variable of a loop. */
function readsLoopData(node: TemplateNode): boolean {
  return [...node.params, ...(node.hash?.pairs.map(pair => pair.value) ?? [])].some(operand =>
    operand.type === 'SubExpression' ? readsLoopData(operand) : isLoopVariable(operand)
  );
}

function isLoopVariable({ data, parts }: TemplateNode): boolean {
  return data === true && ['index', 'first', 'last'].includes(parts[0]);
}

function pathExpression(node: TemplateNode, original: string, parts: string[]): TemplateNode {
  const { loc } = node;
  return { type: 'PathExpression', data: false, depth: 0, parts, original, loc } as TemplateNode;
}

function thisExpression(node: TemplateNode): TemplateNode {
  return pathExpression(node, 'this', []);
}

function numberLiteral(node: TemplateNode, value: number): TemplateNode {
  return {
    type: 'NumberLiteral',
    value,
    original: value,
    loc: node.loc,
  } as unknown as TemplateNode;
}

/** One run of a template: the helpers that know the document. */
class TemplateRun {
  private iterations = 0;
  private branches = 0;
  private readonly rules: ValueRules;
  readonly root: Scope;

  constructor(
    private readonly prepared: TemplatePreparation,
    private readonly context: RenderContext
  ) {
    this.root = rootScope(context.metadata);
    this.rules = context.valueRules ?? {};
  }

  helpers(): Record<string, Handlebars.HelperDelegate> {
    const { each, with: withHelper, blockHelperMissing } = handlebarsInstance.helpers;
    const all: Record<string, Helper> = {
      ...handlebarsInstance.helpers,
      each: this.scoping(this.counting(each), () => true),
      with: this.scoping(withHelper, () => false),
      blockHelperMissing: this.scoping(this.counting(blockHelperMissing), Array.isArray),
    };
    const { values, highlightBranches, onClause } = this.context;
    const { clauseOf } = this.prepared;
    const print = this.print.bind(this);
    const { prints } = this.prepared;
    if (highlightBranches) {
      all.if = this.highlighting('if', all.if);
      all.unless = this.highlighting('unless', all.unless);
    }
    for (const [name, helper] of Object.entries(all)) {
      all[name] = BLOCK_HELPERS.has(name) ? this.deciding(helper) : this.resolving(name, helper);
    }
    const decideClause = all[CLAUSE_HELPER];
    all[CLAUSE_HELPER] = function (value: unknown, options: { loc?: TemplateNode['loc'] }) {
      const clause = clauseOf.get(placeOf(options.loc));
      if (clause !== undefined) onClause?.(clause, value);
      return decideClause.call(this, value, options);
    };
    all[PRINT_HELPER] = function (value: unknown, id: number, options: Handlebars.HelperOptions) {
      return print(prints[id], value, this, options.data);
    };
    all[TRACK_HELPER] = function (name: unknown, options: Handlebars.HelperOptions) {
      if (isMissing(name)) return options.fn(this);
      const span: ValueSpan = { field: String(name), kind: 'imported' };
      return (
        values.add({ type: 'start', span }) + options.fn(this) + values.add({ type: 'end', span })
      );
    };
    return Object.fromEntries(
      Object.entries(all).map(([name, helper]) => [name, this.locating(name, helper)])
    );
  }

  /** A block whose operand may be a call without a value. */
  private deciding(helper: Helper): Helper {
    const noteReads = this.noteReads.bind(this);
    return function (this: unknown, ...operands: unknown[]) {
      noteReads(operands.at(-1) as BlockOptions);
      return helper.apply(this, operands.map(inCondition));
    };
  }

  /** A helper whose call is unresolved when one of its operands has no value. */
  private resolving(name: string, helper: Helper): Helper {
    const { rules } = this;
    const { literalsOf } = this.prepared;
    if (HOOKS.has(name) || name === 'log') return helper;

    return function (this: unknown, ...args: unknown[]) {
      const options = args.at(-1) as Handlebars.HelperOptions & { loc?: TemplateNode['loc'] };
      const literals = literalsOf.get(placeOf(options.loc));
      const operands = args.slice(0, -1);
      const missing = operands.map((value, index) =>
        literals?.has(index)
          ? false
          : JOINING_HELPERS.has(name)
            ? renderValue(value, rules) === undefined
            : isMissing(value, rules)
      );
      const call = (values: unknown[]): unknown =>
        helper.apply(this, [...values.map(inCondition), options]);

      if (name === 'default') {
        // The value or, without one, the other
        const [value, fallback] = operands;
        const hasFallback = operands.length > 1 && !missing[1];
        if (missing[0]) return hasFallback ? call([undefined, fallback]) : new Unresolved();
        return hasFallback ? call(operands) : value;
      }
      if (
        operands.length < (REQUIRED_OPERANDS[name] ?? 1) ||
        missing.includes(true) ||
        Object.values(options.hash).some(value => isMissing(value, rules))
      ) {
        return new Unresolved(PREDICATES.has(name) ? call(operands) : undefined);
      }
      return call(operands);
    };
  }

  /** Gives the errors of a helper the place of the call. */
  private locating(name: string, helper: Helper): Handlebars.HelperDelegate {
    const { source, clauseOf } = this.prepared;
    return function (this: unknown, ...args: unknown[]) {
      try {
        return helper.apply(this, args);
      } catch (cause) {
        if (cause instanceof LocatedTemplateError) throw cause;
        const { loc } = args.at(-1) as { loc?: TemplateNode['loc'] };
        const isMessage = cause instanceof Error && !(cause instanceof TypeError);
        const isOurs = cause instanceof LegalMarkdownError;
        const operands = args.slice(0, -1).map(describe).join(', ') || 'no operand';
        const reason = isOurs
          ? cause.message
          : `it cannot work with ${operands}${isMessage ? ` (${cause.message})` : ''}`;
        const line = loc?.start.line ?? 1;
        const clause = clauseOf.get(placeOf(loc));
        const isBlock = BLOCK_HELPERS.has(name);
        throw source.error(line, isBlock ? reason : `error in the helper "${name}": ${reason}`, {
          clause,
          tag: clause === undefined && loc ? source.tagAt(loc) : undefined,
          cause,
        });
      }
    };
  }

  /** The fields that decide a block: in the block of a field, they are known when it runs. */
  private noteReads({ loc, data }: BlockOptions): void {
    const { onRead } = this.context;
    const block = onRead && this.prepared.blocks.get(placeOf(loc));
    if (!block) return;
    const scope = scopeOf(data, this.root);
    for (const { node } of operandReads([blockOperand(block)])) {
      const read = readOperand(node as PathNode, scope, this.root, variableOf(data));
      if (read?.path) onRead(read.path);
    }
  }

  /** Keeps where the content of a block reads from. */
  private scoping(helper: Helper, iterates: (context: unknown) => boolean): Helper {
    const { root } = this;
    const { blocks } = this.prepared;
    return function (context: unknown, options: BlockOptions) {
      const block = blocks.get(placeOf(options.loc));
      const outer = scopeOf(options.data, root);
      const path =
        block &&
        readOperand(blockOperand(block) as PathNode, outer, root, variableOf(options.data))?.path;
      const isLoop = iterates(context);
      const fn: Handlebars.TemplateDelegate = (item, inner) => {
        // Only a block that changes `this` brings data of its own
        if (!block || !inner?.data) return options.fn(item, inner);
        const itemPath = path && isLoop ? [...path, String(inner.data.key)] : path;
        inner.data[SCOPE] = innerScope(outer, {
          context: item,
          path: itemPath,
          names: namesOf(block, itemPath, item, inner.data.key),
        });
        return options.fn(item, inner);
      };
      return helper.call(this, context, { ...options, fn });
    };
  }

  /** Counts the iterations of a block. */
  private counting(helper: Helper): Helper {
    const count = (): void => {
      if (++this.iterations > MAX_LOOP_ITERATIONS) {
        throw new TemplateError(
          `the loops of the document add up to more than ${MAX_LOOP_ITERATIONS} iterations`
        );
      }
    };
    return function (context: unknown, options: Handlebars.HelperOptions) {
      const fn: Handlebars.TemplateDelegate = (...args) => {
        count();
        return options.fn(...args);
      };
      return helper.call(this, context, { ...options, fn });
    };
  }

  /** Surrounds the branch that `{{#if}}` or `{{#unless}}` prints with a tracking span. */
  private highlighting(name: 'if' | 'unless', helper: Helper): Helper {
    const highlight = (text: string, result: boolean): string => this.highlight(text, name, result);
    return function (condition: unknown, options: Handlebars.HelperOptions) {
      // As the helper of Handlebars decides it
      const isFalsy = !condition && !options.hash.includeZero;
      const isTruthy = !isFalsy && !handlebarsInstance.Utils.isEmpty(condition);
      const rendered = String(helper.call(this, condition, options) ?? '');
      return highlight(rendered, name === 'if' ? isTruthy : !isTruthy);
    };
  }

  private highlight(rendered: string, helper: string, result: boolean): string {
    const [before, text, after] = splitBlanks(rendered);
    if (!text) return rendered;

    const { values } = this.context;
    this.branches += 1;
    const span: ValueSpan = {
      field: `logic.branch.${this.branches}`,
      kind: 'highlight',
      attributes: { 'data-logic-helper': helper, 'data-logic-result': String(result) },
    };
    const wrap = (content: string): string => {
      // Each stretch has its own limits
      const own = { ...span };
      return (
        values.add({ type: 'start', span: own }) + content + values.add({ type: 'end', span: own })
      );
    };

    if (!STRUCTURE.test(text)) return before + wrap(text) + after;

    // Line by line, after what gives the line its structure
    let fence = '';
    const lines = text.split('\n').map(line => {
      const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1] ?? '';
      if (fence) {
        if (marker.startsWith(fence)) fence = '';
        return line;
      }
      if (marker) {
        fence = marker;
        return line;
      }
      if (!line.trim() || /^\s*\||^\s*[-*_]{3,}\s*$/.test(line)) return line;
      const prefix = LINE_PREFIX.exec(line)?.[0] ?? '';
      const body = line.slice(prefix.length);
      return body.trim() ? prefix + wrap(body) : line;
    });
    return before + lines.join('\n') + after;
  }

  private print(
    print: Print,
    value: unknown,
    context: unknown,
    data: Record<string, unknown> | undefined
  ): string {
    if (print.kind === 'field') value = valueAt(context, print.keys);
    if (print.kind === 'helper' && print.name === 'log') return '';

    // Of a helper, the operands are what may be pending: `{{concat "[" field "]"}}` is not
    const isComputed = print.kind === 'helper' && print.name !== 'lookup';
    const text = renderValue(value, isComputed ? {} : this.rules);
    this.trackReads(print, text, value, data);

    if (text === undefined) return this.writeUnresolved(print);
    // The number of an item is part of the text: `{{add @index 1}}. Title` is a list
    if (print.isLoopData && (print.kind === 'path' || typeof value === 'number')) return text;
    return this.write(print, text, print.kind === 'helper' ? 'highlight' : 'imported');
  }

  /** Records the fields an expression reads, by their path in the data of the document. */
  private trackReads(
    print: Print,
    text: string | undefined,
    value: unknown,
    data: Record<string, unknown> | undefined
  ): void {
    if (!this.context.tracker) return;
    const scope = scopeOf(data, this.root);
    for (const { name, node } of print.reads) {
      const read = readOperand(node as PathNode, scope, this.root, variableOf(data));
      // What a helper returns, and the document itself, are no field
      if (!read?.path || read.path.length === 0) continue;
      let missing = text === undefined;
      if (print.kind === 'helper') {
        missing = isMissing(read.value, this.rules);
        // `{{default field "..."}}` prints without its field
        if (missing && text !== undefined) continue;
      }
      const found = print.kind === 'helper' ? read.value : value;
      this.context.tracker.trackField(read.path.join('.'), {
        value: (missing ? undefined : found) as YamlValue,
        originalValue: `{{${node.type === 'SubExpression' ? this.expressionOf(print) : name}}}`,
      });
    }
  }

  /** Leaves an expression without a value as written. */
  private writeUnresolved(print: Print): string {
    const expression = this.expressionOf(print);
    this.context.onUnresolved?.(expression);
    const literal = print.markdown ? `{{{${expression}}}}` : `{{${expression}}}`;
    return this.write({ ...print, field: print.field ?? expression }, literal, 'missing');
  }

  /** What an expression has between its braces, on one line. */
  private expressionOf(print: Print): string {
    if (!print.loc) return print.name;
    const tag = this.prepared.source.tagAt(print.loc) ?? print.name;
    return tag
      .replace(/^\{+~?&?|~?\}+$/g, '')
      .trim()
      .replace(/\s*\n\s*/g, ' ');
  }

  /** Keeps a value and returns its marker. */
  private write(print: Print, text: string, kind: ValueSpan['kind']): string {
    if (text === '') return '';
    const span = print.field === undefined ? undefined : { field: print.field, kind };
    return this.context.values.add({ type: 'value', text, markdown: print.markdown, span });
  }
}

/** The scope of the block that is running. */
function scopeOf(data: Record<string, unknown> | undefined, root: Scope): Scope {
  return (data?.[SCOPE] as Scope | undefined) ?? root;
}

/** Reads `@key` and the other variables of a loop. */
function variableOf(data: Record<string, unknown> | undefined) {
  return (name: string): unknown => data?.[name];
}

/** What an operand is worth to what decides with it. */
function inCondition(operand: unknown): unknown {
  return operand instanceof Unresolved ? operand.inCondition : operand;
}

/** What gives a line its structure, when it is at the start. */
const LINE_PREFIX = /^(?:\s{0,3}#{1,6}\s+|\s*l{1,9}\.\s+|\s*[-*+]\s+|\s*\d+\.\s+|\s*>\s?)/;
const STRUCTURE = new RegExp(`${LINE_PREFIX.source}|^\\s*(?:\`{3}|~{3}|\\|)`, 'm');

/** A value, for an error message. */
function describe(value: unknown): string {
  if (isMissing(value)) return 'a missing value';
  if (value instanceof CalendarDate) return value.toISO();
  const text = JSON.stringify(value) ?? String(value);
  return text.length > SHOWN_TAG ? `${text.slice(0, SHOWN_TAG)}...` : text;
}

/**
 * Why a condition cannot be evaluated, or `undefined` when it can.
 *
 * The condition is read as `{{#if}}` reads it. A field that does not exist is
 * false, so it is not a problem; a syntax error or an unknown helper is.
 */
export function conditionProblem(condition: string): string | undefined {
  const chained = chainedComparison(condition);
  if (chained) return chained;
  const template = preprocessConditionalComparisons(
    normalizeTodayVariable(`{{#${CLAUSE_HELPER} ${condition}}}{{/${CLAUSE_HELPER}}}`, undefined)
  );
  let block: TemplateNode;
  try {
    block = handlebarsInstance.parse(template).body[0] as unknown as TemplateNode;
  } catch {
    return 'it is not a valid expression';
  }
  if (block.params?.length !== 1 || block.hash || block.program?.blockParams) {
    return 'it is not a single expression; a helper call goes in parentheses';
  }
  return unknownHelper(block.params[0]);
}

function unknownHelper(operand: TemplateNode): string | undefined {
  if (operand.type !== 'SubExpression') return undefined;
  if (!isHelperCall(operand)) return `there is no helper "${String(operand.path.original)}"`;
  return operand.params.map(unknownHelper).find(problem => problem !== undefined);
}

function preprocessConditionalComparisons(content: string): string {
  const tagPattern = /\{\{\s*(#if|#unless|#__lmClause|else\s+if)\s+([^}]+?)\s*\}\}/g;

  return content.replace(tagPattern, (match, tagPrefix, rawExpression) => {
    const expression = String(rawExpression).trim();

    const preprocessedExpression = preprocessConditionalExpression(expression);
    if (!preprocessedExpression) {
      return match;
    }

    return keepLines(match, `{{${tagPrefix} ${preprocessedExpression}}}`);
  });
}

/** The operators of a comparison and their helpers; the long ones go first. */
const COMPARATORS: Array<[string, string]> = [
  ['>=', 'gte'],
  ['<=', 'lte'],
  ['==', 'eq'],
  ['!=', 'neq'],
  ['>', 'gt'],
  ['<', 'lt'],
];

/**
 * The problem of a condition with `a > b > c` in it: it would compare `b > c`, which is
 * true or false, and not `b`. With parentheses, `(a > b) == c`, it is what is written.
 */
function chainedComparison(condition: string): string | undefined {
  const expression = stripOuterParentheses(condition);
  for (const operator of ['||', '&&']) {
    const split = splitAtTopLevelOperator(expression, operator);
    if (split) return chainedComparison(split[0]) ?? chainedComparison(split[1]);
  }

  const parts = comparisonParts(expression);
  if (parts.length > 3) {
    const pairs: string[] = [];
    for (let i = 0; i + 2 < parts.length; i += 2) pairs.push(parts.slice(i, i + 3).join(' '));
    return `comparisons cannot be chained; write "${pairs.join(' && ')}"`;
  }
  if (parts.length === 3) return chainedComparison(parts[0]) ?? chainedComparison(parts[2]);
  return expression.startsWith('!') ? chainedComparison(expression.slice(1)) : undefined;
}

/** The operands of a comparison, with the operators between them. */
function comparisonParts(expression: string): string[] {
  for (const [operator] of COMPARATORS) {
    const split = splitAtTopLevelOperator(expression, operator);
    if (split) return [...comparisonParts(split[0]), operator, ...comparisonParts(split[1])];
  }
  return [expression];
}

function preprocessConditionalExpression(expression: string): string | null {
  const normalized = stripOuterParentheses(expression.trim());
  if (!normalized) return null;

  const orSplit = splitAtTopLevelOperator(normalized, '||');
  if (orSplit) {
    const [left, right] = orSplit;
    return `(or ${toConditionalOperand(left)} ${toConditionalOperand(right)})`;
  }

  const andSplit = splitAtTopLevelOperator(normalized, '&&');
  if (andSplit) {
    const [left, right] = andSplit;
    return `(and ${toConditionalOperand(left)} ${toConditionalOperand(right)})`;
  }

  for (const [operator, helper] of COMPARATORS) {
    const split = splitAtTopLevelOperator(normalized, operator);
    if (!split) continue;

    const [left, right] = split;
    return `(${helper} ${toConditionalOperand(left)} ${toConditionalOperand(right)})`;
  }

  if (normalized.startsWith('!')) {
    return `(not ${toConditionalOperand(normalized.slice(1))})`;
  }

  return null;
}

function toConditionalOperand(operand: string): string {
  const trimmed = stripOuterParentheses(operand.trim());
  const nested = preprocessConditionalExpression(trimmed);
  if (nested) return nested;

  // `(helper arg)` and `(today)` are calls: without the parentheses they are not
  const isCall = /\s/.test(trimmed.replace(/"[^"]*"|'[^']*'/g, '')) || trimmed === 'today';
  return isCall ? `(${trimmed})` : trimmed;
}

function stripOuterParentheses(value: string): string {
  let current = value.trim();

  while (current.startsWith('(') && current.endsWith(')')) {
    let depth = 0;
    let inSingleQuote = false;
    let inDoubleQuote = false;
    let isBalancedWrapper = true;

    for (let i = 0; i < current.length; i++) {
      const char = current[i];
      const previous = i > 0 ? current[i - 1] : '';

      if (char === "'" && previous !== '\\' && !inDoubleQuote) {
        inSingleQuote = !inSingleQuote;
        continue;
      }

      if (char === '"' && previous !== '\\' && !inSingleQuote) {
        inDoubleQuote = !inDoubleQuote;
        continue;
      }

      if (inSingleQuote || inDoubleQuote) continue;

      if (char === '(') depth += 1;
      if (char === ')') {
        depth -= 1;
        if (depth === 0 && i < current.length - 1) {
          isBalancedWrapper = false;
          break;
        }
      }
    }

    if (!isBalancedWrapper || depth !== 0) {
      break;
    }

    current = current.slice(1, -1).trim();
  }

  return current;
}

function splitAtTopLevelOperator(expression: string, operator: string): [string, string] | null {
  let depth = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;

  for (let i = 0; i <= expression.length - operator.length; i++) {
    const char = expression[i];
    const previous = i > 0 ? expression[i - 1] : '';

    if (char === "'" && previous !== '\\' && !inDoubleQuote) {
      inSingleQuote = !inSingleQuote;
      continue;
    }

    if (char === '"' && previous !== '\\' && !inSingleQuote) {
      inDoubleQuote = !inDoubleQuote;
      continue;
    }

    if (inSingleQuote || inDoubleQuote) continue;

    if (char === '(') {
      depth += 1;
      continue;
    }

    if (char === ')') {
      depth = Math.max(0, depth - 1);
      continue;
    }

    if (depth === 0 && expression.slice(i, i + operator.length) === operator) {
      const left = expression.slice(0, i).trim();
      const right = expression.slice(i + operator.length).trim();
      if (!left || !right) return null;
      return [left, right];
    }
  }

  return null;
}

function normalizeWrappedTodayExpression(
  expression: string,
  dateFormat: string | undefined
): string | null {
  // Without a format of its own, the date prints in the document's format
  const formatArgument = (format: string | undefined): string => {
    const chosen = format ?? dateFormat;
    return chosen ? ` "${chosen.replace(/"/g, '\\"')}"` : '';
  };

  const trimmed = expression.trim();
  const arithmeticMatch = trimmed.match(/^@today((?:[+-]\d+[dmy]?)+)(?:\[([^\]]+)\])?$/);
  if (arithmeticMatch) {
    const [, arithmeticPart, formatOverride] = arithmeticMatch;
    const opPattern = /([+-])(\d+)([dmy]?)/g;
    let opMatch: RegExpExecArray | null;
    let currentExpr = '(today)';

    while ((opMatch = opPattern.exec(arithmeticPart)) !== null) {
      const [, sign, amountRaw, unitRaw] = opMatch;
      const amount = `${sign === '-' ? '-' : ''}${amountRaw}`;
      const unit = unitRaw || 'd';
      const helperName = unit === 'm' ? 'addMonths' : unit === 'y' ? 'addYears' : 'addDays';
      currentExpr = `(${helperName} ${currentExpr} ${amount})`;
    }

    return `formatDate ${currentExpr}${formatArgument(formatOverride)}`;
  }

  const simpleMatch = trimmed.match(/^@today(?:\[([^\]]+)\])?$/);
  if (!simpleMatch) return null;

  return `formatDate (today)${formatArgument(simpleMatch[1])}`;
}

function normalizeTodayVariable(content: string, dateFormat: string | undefined): string {
  return content.replace(/\{\{([^{}]+)\}\}/g, (match, expression) => {
    const wrappedTodayExpression = normalizeWrappedTodayExpression(expression, dateFormat);
    if (wrappedTodayExpression) {
      return keepLines(match, `{{${wrappedTodayExpression}}}`);
    }

    const trimmed = expression.trim();
    if (trimmed === 'today') {
      return match;
    }

    const normalized = expression.replace(/(^|\s)@?today(?=\s|$)/g, '$1(today)');
    return `{{${normalized}}}`;
  });
}

// Exported for testing - not part of public API
export {
  preprocessConditionalComparisons as _preprocessConditionalComparisons,
  preprocessConditionalExpression as _preprocessConditionalExpression,
  stripOuterParentheses as _stripOuterParentheses,
  splitAtTopLevelOperator as _splitAtTopLevelOperator,
};
