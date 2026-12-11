/**
 * Optional clauses: `[text]{condition}` and `[{{key}}text]`.
 *
 * Both become the conditional block of the template, so a clause and `{{#if}}`
 * share one evaluator, and fields, loops and other clauses work inside.
 *
 * The scanner goes through the text once, with a stack of open brackets: a `]`
 * closes the last `[`. It skips template tags and escaped brackets. These are
 * ordinary Markdown and stay as they are:
 *
 * - the label of a reference link (`[text][label]{x}`), and `[label]{x}` when the
 *   document defines `label`;
 * - a footnote (`[^1]{x}`);
 * - the box of a task (`- [ ]{x}`).
 *
 * `[{{key}}text]` takes a simple key, and followed by `(` or `[` it is a link.
 *
 * A `[` that stays open in front of a clause, or a `]{condition}` with no `[` left for
 * it, may have cut it (`unpaired-brackets.ts`).
 *
 * The code and the escapes of the text must be masked before (`literal-text.ts`).
 *
 * @module core/pipeline/optional-clauses
 */

import { TemplateError } from '../../errors/index.js';
import { CLAUSE_HELPER, conditionProblem } from '../../extensions/template-loops.js';
import {
  checkLooseBrackets,
  checkStrayEnds,
  lineCounter,
  type LooseBracket,
  type StrayEnd,
} from './unpaired-brackets.js';
import type { ValueTable } from './value-table.js';

/** Text with its clauses as blocks of the template. */
export interface TranslatedClauses {
  content: string;
  /** In order of appearance: the blocks of the template are in the same order */
  clauses: Clause[];
  /** Clauses that may not be what they seem */
  warnings: string[];
}

/** A clause found in the text. */
export interface Clause {
  condition: string;
  /** Where the condition is, in the text before the translation */
  position: number;
  /** Where the clause starts */
  start: number;
  /** Where the clause ends */
  end: number;
  /** For `[{{key}}text]`, the key */
  key?: string;
}

/** An open `[`. */
interface Bracket {
  position: number;
  /** The key of `[{{key}}`, and where that tag ends */
  key?: { name: string; end: number };
  /** A `]` is right before the `[` */
  afterBracket: boolean;
  lineStart: number;
  /** How many clauses had been found before it */
  clausesBefore: number;
}

/** A stretch of the text to replace. */
interface Edit {
  range: [number, number];
  text: string;
}

const SIMPLE_KEY = /^\{\{\s*(?!(?:else|this)\s*\}\})([\p{L}_][\p{L}\p{N}_-]*)\s*\}\}$/u;
const TASK_PREFIX = /^[ \t>]*(?:[-*+]|\d{1,9}[.)])[ \t]+$/;
const DEFINITION = /^ {0,3}\[((?:[^[\]\\\n]|\\.)+)\]:/gm;

/**
 * Translates the clauses of a text.
 *
 * Every line stays where it is. `mark` surrounds the tags so that the template
 * engine does not swallow the line of a tag, and so that {@link finishClauses}
 * knows which headers had a clause.
 *
 * @param text - Text with its literal parts masked
 * @param mark - Character that is not in the text
 * @param locate - Names a 1-based line of the text
 * @param restore - Puts the literal parts of a text back, for the messages
 * @throws {TemplateError} When a condition cannot be evaluated, or a bracket without
 * pair has cut a clause
 */
export function translateClauses(
  text: string,
  mark: string,
  locate: (line: number) => string,
  restore: (text: string) => string = masked => masked
): TranslatedClauses {
  const labels = definedLabels(text);
  const findEnd = tagFinder(text);
  const open: Bracket[] = [];
  const edits: Edit[] = [];
  const clauses: TranslatedClauses['clauses'] = [];
  const loose: LooseBracket[] = [];
  // The `]` without `[`, and the brackets that another one has closed
  const unopened: number[] = [];
  const strays: StrayEnd[] = [];
  const pairs: number[] = [];
  let lineStart = 0;

  // `open` and `close` are the stretches of the text that become tags
  const addClause = (open: [number, number], close: [number, number], clause: Clause): void => {
    const condition = clause.condition.trim().replace(/\s+/g, ' ');
    const problem = conditionProblem(condition);
    if (problem) throw conditionError(text, { ...clause, condition }, locate, problem);

    const newlines = '\n'.repeat(clause.condition.split('\n').length - 1);
    edits.push(
      { range: open, text: `${mark}{{#${CLAUSE_HELPER} ${condition}}}${mark}` },
      { range: close, text: `${mark}{{/${CLAUSE_HELPER}${newlines}}}` }
    );
    clauses.push({ ...clause, condition });
  };

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '\n') {
      lineStart = i + 1;
    } else if (char === '\\') {
      if (text[i + 1] !== '\n') i++;
    } else if (char === '{' && text[i + 1] === '{') {
      i = findEnd(i) - 1;
    } else if (char === '[') {
      const afterBracket = text[i - 1] === ']' && text[i - 2] !== '\\';
      const key = readKey(text, i + 1, findEnd);
      open.push({ position: i, key, afterBracket, lineStart, clausesBefore: clauses.length });
      if (key) i = key.end - 1;
    } else if (char === ']') {
      const bracket = open.pop();
      if (!bracket) {
        unopened.push(i);
        const condition = readCondition(text, i + 1);
        if (condition !== undefined) {
          strays.push({ position: i, end: i + condition.length + 3, pairsBefore: pairs.length });
        }
        continue;
      }
      if (isMarkdown(text, bracket, i, labels)) continue;

      const { position, key } = bracket;
      pairs.push(position);
      const condition = readCondition(text, i + 1);
      if (condition !== undefined) {
        const end = i + condition.length + 3;
        addClause([position, position + 1], [i, end], {
          condition,
          position: i,
          start: position,
          end,
        });
        i = end - 1;
      } else if (key && key.end < i && text[i + 1] !== '(' && text[i + 1] !== '[') {
        addClause([position, key.end], [i, i + 1], {
          condition: key.name,
          position,
          start: position,
          end: i + 1,
          key: key.name,
        });
      } else if (clauses.length > bracket.clausesBefore) {
        loose.push({ position, close: i });
      }
    }
  }

  clauses.sort((a, b) => a.start - b.start);
  for (const { position } of open) loose.push({ position });
  loose.sort((a, b) => a.position - b.position);
  const warnings = [
    ...checkLooseBrackets(text, loose, clauses, locate, restore),
    ...checkStrayEnds(
      text,
      strays,
      pairs,
      [...unopened, ...open.map(({ position }) => position)],
      locate,
      restore
    ),
  ];
  return { content: applyEdits(text, edits), clauses, warnings };
}

/** The warnings of the `[{{key}}text]` clauses whose value is not a yes or a no. */
export function droppedValueWarnings(
  text: string,
  clauses: Clause[],
  locate: (line: number) => string
): string[] {
  if (clauses.length === 0) return [];
  const lineAt = lineCounter(text);
  return clauses.map(
    ({ key, start }) =>
      `${locate(lineAt(start))}: "[{{${key}}}text]" is an optional clause and does not print ` +
      `the value of "${key}"; to print it, write "\\[{{${key}}}, text]" or ` +
      `"{{${key}}}[, text]{${key}}"`
  );
}

/**
 * Removes the marks of {@link translateClauses} from the rendered text, and the
 * headers whose whole title was a clause that has been removed.
 */
export function finishClauses(text: string, mark: string, values: ValueTable): string {
  if (!text.includes(mark)) return text;
  return text
    .split('\n')
    .map(line => {
      if (!line.includes(mark)) return line;
      const clean = line.replaceAll(mark, '');
      if (!EMPTY_HEADER.test(values.takeBoundaries(clean).text)) return clean;
      const limits = values.pieces(clean).filter(({ entry }) => entry && entry.type !== 'value');
      return limits.map(({ raw }) => raw).join('');
    })
    .join('\n');
}

/** The error of a clause whose condition cannot be evaluated. */
export function conditionError(
  text: string,
  clause: Clause,
  locate: (line: number) => string,
  problem: string
): TemplateError {
  const line = text.slice(0, clause.position).split('\n').length;
  return new TemplateError(
    `${locate(line)}: cannot evaluate the condition "${clause.condition}" of an optional clause: ${problem}`
  );
}

/** A header without title; a reference key is not part of it. */
const EMPTY_HEADER = /^ {0,3}(?:l{1,9}\.|#{1,6})(?:[ \t]*\|[^|]+\|)?[ \t]*$/;

/** Whether the brackets are a link, a footnote or a task, and not a clause. */
function isMarkdown(text: string, open: Bracket, close: number, labels: Set<string>): boolean {
  if (open.afterBracket || text[open.position + 1] === '^') return true;
  if (close === open.position + 2 && /[ xX]/.test(text[open.position + 1])) {
    const before = text.slice(Math.max(open.lineStart, open.position - 100), open.position);
    if (TASK_PREFIX.test(before)) return true;
  }
  return (
    labels.size > 0 &&
    close - open.position <= 1000 &&
    labels.has(normalizeLabel(text.slice(open.position + 1, close)))
  );
}

/** The key of the tag at a position, when it is a simple one. */
function readKey(text: string, position: number, findEnd: (start: number) => number) {
  if (!text.startsWith('{{', position)) return undefined;
  const end = findEnd(position);
  const name = SIMPLE_KEY.exec(text.slice(position, end))?.[1];
  return name ? { name, end } : undefined;
}

/** The text of `{...}` at a position, unless it is empty or is a template tag. */
function readCondition(text: string, position: number): string | undefined {
  if (text[position] !== '{') return undefined;
  for (let i = position + 1; i < text.length && text[i] !== '{'; i++) {
    if (text[i] !== '}') continue;
    const condition = text.slice(position + 1, i);
    return condition.trim() ? condition : undefined;
  }
  return undefined;
}

/** Labels the document defines (`[label]: url`). */
function definedLabels(text: string): Set<string> {
  return new Set([...text.matchAll(DEFINITION)].map(match => normalizeLabel(match[1])));
}

function normalizeLabel(label: string): string {
  return label.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Finds where the template tag that starts at a position ends. */
function tagFinder(text: string): (start: number) => number {
  // Once a delimiter is not found, it is not searched again
  const missing = new Set<string>();
  const endOf = (delimiter: string, from: number): number => {
    if (missing.has(delimiter)) return -1;
    const found = text.indexOf(delimiter, from);
    if (found < 0) missing.add(delimiter);
    return found < 0 ? -1 : found + delimiter.length;
  };
  return start => {
    let delimiters = ['}}'];
    if (/^\{\{~?!--/.test(text.slice(start, start + 6))) delimiters = ['--}}', '--~}}'];
    else if (text[start + 2] === '{') delimiters = ['}}}'];
    const ends = delimiters.map(delimiter => endOf(delimiter, start + 2)).filter(end => end >= 0);
    return ends.length > 0 ? Math.min(...ends) : start + 2;
  };
}

function applyEdits(text: string, edits: Edit[]): string {
  edits.sort((a, b) => a.range[0] - b.range[0]);
  const pieces: string[] = [];
  let position = 0;
  for (const edit of edits) {
    pieces.push(text.slice(position, edit.range[0]), edit.text);
    position = edit.range[1];
  }
  pieces.push(text.slice(position));
  return pieces.join('');
}
