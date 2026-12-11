/**
 * Brackets that may have cut an optional clause.
 *
 * A `]` closes the last `[`, so in `A [interval [0, 10) and more]{x} B` the condition
 * takes the inner bracket, and a clause that is excluded would be printed in part.
 * A bracket that stays open in front of a clause is therefore:
 *
 * - an error, when the clause starts in the same block (paragraph, header, item, cell);
 * - an error, when it opens a block and a later clause ends another one that it did not
 *   start: that is how a clause of several blocks is written;
 * - a warning, with any other clause of a later block. Those two texts cannot be told
 *   apart, and a lone bracket must not stop a document that is right:
 *   `A note [to finish.` + `Text [optional]{x}.` is read as it is written.
 *
 * A bracket that a `]` of another block closes, with no condition, is an error with a
 * clause of its own block, unless the bracket opens it; the rest is a warning.
 *
 * The mirror of it is `A [one ] two]{x} B`: the first `]` closes the bracket, and the
 * `]{x}` that has no `[` left applies its condition to nothing. It is an error when a
 * bracket, or a clause, that has been closed before starts in the same block; an error
 * too when one opens a block and the `]{x}` ends a later one; and a warning with any
 * other of an earlier block. Links, references, notes and tasks are not such brackets.
 *
 * Brackets in code, in HTML tags and comments, and in the address of a link do not count.
 *
 * @module core/pipeline/unpaired-brackets
 */

import { visit } from 'unist-util-visit';
import { TemplateError } from '../../errors/index.js';
import { parseMarkdown } from './markdown-syntax.js';

/** A `[` that no clause has used. */
export interface LooseBracket {
  position: number;
  /** Where the `]` that closes it is, if there is one */
  close?: number;
}

/** A `]{condition}` without `[`. */
export interface StrayEnd {
  /** Where the `]` is */
  position: number;
  /** Where the condition ends */
  end: number;
  /** How many brackets had been closed before it */
  pairsBefore: number;
}

/** Where a clause starts, and where its last character ends. */
interface ClauseRange {
  start: number;
  end: number;
}

/**
 * Checks the brackets in front of the clauses.
 *
 * @param text - Text with its literal parts masked
 * @param brackets - In order of position
 * @param clauses - In order of start
 * @param locate - Names a 1-based line of the text
 * @param restore - Puts the literal parts of a text back
 * @returns The warnings, in order
 * @throws {TemplateError} When a clause has certainly been cut
 */
export function checkLooseBrackets(
  text: string,
  brackets: LooseBracket[],
  clauses: ClauseRange[],
  locate: (line: number) => string,
  restore: (text: string) => string
): string[] {
  const lastStart = clauses.at(-1)?.start ?? -1;
  const candidates = brackets.filter(bracket => bracket.position < lastStart);
  if (candidates.length === 0) return [];

  const blocks = new Blocks(
    text,
    candidates.map(({ position }) => [position, 'x'])
  );
  const lineAt = lineCounter(text);
  const warnings: string[] = [];
  const next = follower(clauses);
  const nextTail = follower(
    clauses.filter(({ start, end }) => !blocks.isStart(start) && blocks.isEnd(end))
  );

  for (const { position, close } of candidates) {
    if (blocks.isIgnored(position)) continue;
    const block = blocks.at(position);
    if (close !== undefined && blocks.at(close) === block) continue;

    let clause = next(position)!;
    const isSame = blocks.at(clause.start) === block;
    let isError = isSame;
    if (blocks.isStart(position)) {
      if (close !== undefined) {
        isError = false;
      } else if (!isSame) {
        const tail = nextTail(position);
        isError = tail !== undefined;
        clause = tail ?? clause;
      }
    }

    const at = (offset: number): string => show(text, offset, restore);
    const message =
      `${locate(lineAt(position))}: the bracket of ${at(position)} has no pair` +
      (close === undefined ? '' : ' in its paragraph') +
      ` in front of the optional clause ${at(clause.start)} (${locate(lineAt(clause.start))})` +
      `, which may have taken the condition of a longer one; ` +
      'write "\\[" for a bracket that is plain text';
    if (isError) throw new TemplateError(message);
    warnings.push(message);
  }
  return warnings;
}

/**
 * Checks the ends of a clause that have no bracket left.
 *
 * @param text - Text with its literal parts masked
 * @param strays - In order
 * @param pairs - Where the closed brackets start, in the order they are closed
 * @param unpaired - Where every bracket without pair is
 * @param locate - Names a 1-based line of the text
 * @param restore - Puts the literal parts of a text back
 * @returns The warnings, in order
 * @throws {TemplateError} When a condition has certainly lost its clause
 */
export function checkStrayEnds(
  text: string,
  strays: StrayEnd[],
  pairs: number[],
  unpaired: number[],
  locate: (line: number) => string,
  restore: (text: string) => string
): string[] {
  const candidates = strays.filter(({ pairsBefore }) => pairsBefore > 0);
  if (candidates.length === 0) return [];

  const ends = new Set(candidates.map(({ position }) => position));
  const blocks = new Blocks(
    text,
    // An address in the text ends at a `<`, as it does at the end of a clause
    unpaired.sort((a, b) => a - b).map(position => [position, ends.has(position) ? '<' : 'x']),
    true
  );
  const lineAt = lineCounter(text);
  const warnings: string[] = [];
  // The last bracket of each block, the last one that opens a block, and the last one
  const lastOf = new Map<number, number>();
  let lastStart: number | undefined;
  let last: number | undefined;
  let read = 0;

  for (const { position, end, pairsBefore } of candidates) {
    for (; read < pairsBefore; read++) {
      const pair = pairs[read];
      if (blocks.isIgnored(pair)) continue;
      last = pair;
      lastOf.set(blocks.at(pair), pair);
      if (blocks.isStart(pair)) lastStart = pair;
    }
    if (blocks.isIgnored(position)) continue;

    const cut = lastOf.get(blocks.at(position)) ?? (blocks.isEnd(end) ? lastStart : undefined);
    const pair = cut ?? last;
    if (pair === undefined) continue;

    const message =
      `${locate(lineAt(position))}: the bracket of ${show(text, position, restore)} has no pair: ` +
      `another "]" closes the bracket of ${show(text, pair, restore)} ` +
      `(${locate(lineAt(pair))}) before it, so the condition applies to nothing; ` +
      'write "\\]" for a bracket that is plain text';
    if (cut !== undefined) throw new TemplateError(message);
    warnings.push(message);
  }
  return warnings;
}

const SHOWN = 30;

/** The text at a position, for a message. */
function show(text: string, position: number, restore: (text: string) => string): string {
  const end = text.indexOf('\n', position);
  const line = text.slice(position, end < 0 ? undefined : Math.min(end, position + SHOWN + 1));
  const shown = line.length > SHOWN ? `${line.slice(0, SHOWN)}...` : line;
  return `"${restore(shown)}"`;
}

/** Finds the first range that starts after a position; the positions go up. */
function follower(ranges: ClauseRange[]): (position: number) => ClauseRange | undefined {
  let index = 0;
  return position => {
    while (index < ranges.length && ranges[index].start <= position) index++;
    return ranges[index];
  };
}

/** Tells the line of a position, going on from the last one when it can. */
export function lineCounter(text: string): (position: number) => number {
  const lines: number[] = [0];
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) lines.push(at + 1);
  return position => countUpTo(lines, position);
}

/** How many of the sorted numbers are not over a limit. */
function countUpTo(sorted: number[], limit: number): number {
  let [low, high] = [0, sorted.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (sorted[middle] <= limit) low = middle + 1;
    else high = middle;
  }
  return low;
}

const FLOW = new Set([
  ...['paragraph', 'heading', 'tableCell', 'code', 'html', 'definition', 'thematicBreak'],
  ...['listItem', 'blockquote', 'footnoteDefinition'],
]);
const IGNORED = new Set(['code', 'inlineCode', 'definition', 'image']);
const LINKS = new Set(['link', 'linkReference', 'imageReference']);
const TEXT_BLOCKS = new Set(['paragraph', 'heading', 'tableCell']);

/** A line with a legal header; its clause may start before it. */
const HEADER_LINE = /^[ \t]{0,3}\[?l{1,9}\.[ \t].*$/gm;

const HTML_MARKUP = /<!--[^]*?(?:-->|$)|<[^<>]*>/g;
const BLOCK_TAG =
  /^<\/?(?:address|article|aside|blockquote|body|center|dd|details|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|summary|table|tbody|td|tfoot|th|thead|tr|ul)\b/i;

/** What may be before the first character of a block: it prints nothing of its own. */
const BLOCK_PREFIX =
  /^(?:[\s*_]|\{\{[#/^][^{}]*\}\}|\{\{else[^{}]*\}\}|#{1,6}[ \t]|l{1,9}\.[ \t]|\|[^|\n]+\|)*$/;
const MAX_PREFIX = 200;

/** Brackets without pair are no Markdown, and reading many of them is slow. */
function withoutBrackets(text: string, brackets: [position: number, instead: string][]): string {
  const pieces: string[] = [];
  let position = 0;
  for (const [bracket, instead] of brackets) {
    pieces.push(text.slice(position, bracket), instead);
    position = bracket + 1;
  }
  pieces.push(text.slice(position));
  return pieces.join('');
}

/** The blocks of a text. */
class Blocks {
  /** Where one starts or ends */
  private readonly edges: number[];
  /** Stretches without text, in order: where they start, and where they end */
  private readonly ignored: number[] = [];
  private readonly ignoredEnds: number[] = [];

  constructor(
    private readonly text: string,
    /** The brackets that are no Markdown, in order, and what to read instead */
    brackets: [position: number, instead: string][],
    /** Whether the text of the links and the references is ignored too */
    ignoreLinks = false
  ) {
    const edges = new Set<number>();
    const ignored: [number, number][] = [];

    visit(parseMarkdown(withoutBrackets(text, brackets)), (node, _index, parent) => {
      const start = node.position?.start.offset;
      const end = node.position?.end.offset;
      if (start === undefined || end === undefined) return;
      const isFlow = FLOW.has(node.type) && !(parent && TEXT_BLOCKS.has(parent.type));
      if (isFlow) edges.add(start).add(end);

      if (IGNORED.has(node.type) || (ignoreLinks && LINKS.has(node.type))) {
        ignored.push([start, end]);
      } else if (node.type === 'html') {
        for (const { 0: markup, index } of text.slice(start, end).matchAll(HTML_MARKUP)) {
          const range: [number, number] = [start + index, start + index + markup.length];
          ignored.push(range);
          if (BLOCK_TAG.test(markup)) edges.add(range[0]).add(range[1]);
        }
      } else if (node.type === 'link') {
        const textEnd = text[start] === '[' ? node.children.at(-1)?.position?.end.offset : start;
        if (textEnd !== undefined) ignored.push([textEnd, end]);
      }
    });
    for (const match of text.matchAll(HEADER_LINE)) {
      edges.add(match.index).add(match.index + match[0].length);
    }

    this.edges = [...edges].sort((a, b) => a - b);
    for (const [start, end] of ignored.sort((a, b) => a[0] - b[0])) {
      if (start < (this.ignoredEnds.at(-1) ?? 0)) continue;
      this.ignored.push(start);
      this.ignoredEnds.push(end);
    }
  }

  /** The number of the block of a position. */
  at(position: number): number {
    return countUpTo(this.edges, position);
  }

  isIgnored(position: number): boolean {
    const index = countUpTo(this.ignored, position) - 1;
    return index >= 0 && position < this.ignoredEnds[index];
  }

  /** Whether the text of a block starts at a position. */
  isStart(position: number): boolean {
    const start = this.edges[this.at(position) - 1] ?? 0;
    return position - start <= MAX_PREFIX && BLOCK_PREFIX.test(this.text.slice(start, position));
  }

  /** Whether the text of a block ends right before a position. */
  isEnd(position: number): boolean {
    let next = position;
    while (next < this.text.length && /[\s*_]/.test(this.text[next])) next++;
    return next === this.text.length || this.at(next) !== this.at(position - 1);
  }
}
