/**
 * Remark plugin that puts the limits of the tracked stretches in the tree.
 *
 * The template marks where a branch or a `{{#trackField}}` starts and ends, and those
 * marks are taken out before the Markdown is read: a mark next to an underscore, or at
 * the start of a line, would change what the document says. Here each one goes back to
 * the place that its offset has in the tree, as data that no other plugin reads: inside
 * the value of a node, or before or after one. `remarkValues` turns them into spans.
 *
 * @module plugins/remark/span-boundaries
 */

import type { Node, Parent, Root, Text } from 'mdast';
import type { Plugin } from 'unified';
import { visit } from 'unist-util-visit';
import { parseMarkdown } from '../../core/pipeline/markdown-syntax.js';
import type { BoundaryAt } from '../../core/pipeline/value-table.js';
import type { EscapedText, SpanBoundary, SpanData, TrackedHtml } from './nodes.js';

/** Options of the plugin. */
export interface SpanBoundariesOptions {
  boundaries: BoundaryAt[];
}

/** Nodes whose content is inline. */
const PHRASING_PARENTS = new Set(['paragraph', 'heading', 'tableCell']);
/** Blocks with no content of their own in the tree. */
const LEAVES = new Set(['code', 'html', 'definition', 'thematicBreak']);

const startOf = (node: Node): number => node.position?.start.offset ?? 0;
const endOf = (node: Node): number => node.position?.end.offset ?? 0;

/** Puts the limits of the tracked stretches in a tree that has just been read. */
const remarkSpanBoundaries: Plugin<[SpanBoundariesOptions], Root> =
  ({ boundaries }) =>
  (tree, file) => {
    if (boundaries.length === 0) return;
    const source = String(file.value);
    const blocks = blocksOf(tree);
    const offsets = new Map<Node, number[]>();

    /** The place in the value of a node of an offset of the document. */
    const placeIn = (node: Text | TrackedHtml, offset: number): number => {
      let places = offsets.get(node);
      if (!places) {
        places = valueOffsets(source.slice(startOf(node), endOf(node)), node);
        offsets.set(node, places);
      }
      return places[Math.min(Math.max(offset - startOf(node), 0), places.length - 1)];
    };

    const addMark = (node: Text | TrackedHtml, at: number, boundary: SpanBoundary): void => {
      const data = ((node as EscapedText).data ??= {});
      (data.marks ??= []).push({ at, boundary });
    };
    const addTo = (
      node: Node,
      key: 'spanBefore' | 'spanAfter' | 'boundaries',
      boundary: SpanBoundary
    ): void => {
      const data = (node.data ??= {}) as SpanData;
      (data[key] ??= []).push(boundary);
    };

    /** Puts a limit in an inline node, or next to it. */
    const place = (node: Node, offset: number, boundary: SpanBoundary): void => {
      if (node.type === 'text') {
        addMark(node as Text, placeIn(node as Text, offset), boundary);
      } else if (offset <= startOf(node)) {
        addTo(node, 'spanBefore', boundary);
      } else if (offset >= endOf(node)) {
        addTo(node, 'spanAfter', boundary);
      } else if (node.type === 'html') {
        addMark(node as TrackedHtml, placeIn(node as TrackedHtml, offset), boundary);
      } else if (contentOf(node).length === 0 || offset > endOf(contentOf(node).at(-1)!)) {
        // In code, an address or the end of some emphasis
        const isAddress = node.type === 'link' || node.type === 'linkReference';
        const last = isAddress ? undefined : contentOf(node).at(-1);
        if (last) place(last, offset, boundary);
        else addTo(node, 'boundaries', boundary);
      } else {
        placeAmong(contentOf(node), offset, boundary);
      }
    };

    const placeAmong = (nodes: Node[], offset: number, boundary: SpanBoundary): void => {
      place(choose(nodes, offset, boundary) ?? nodes[0], offset, boundary);
    };

    for (const { offset, entry } of boundaries) {
      const boundary: SpanBoundary = {
        type: entry.type === 'start' ? 'spanStart' : 'spanEnd',
        span: entry.span,
      };
      const block = choose(blocks, offset, boundary);
      if (!block) continue;
      if (PHRASING_PARENTS.has(block.type)) placeAmong(contentOf(block), offset, boundary);
      else if (block.type !== 'html') addTo(block, 'boundaries', boundary);
      else addMark(block as TrackedHtml, placeIn(block as TrackedHtml, offset), boundary);
    }
  };

const contentOf = (node: Node): Node[] => ('children' in node ? (node as Parent).children : []);

/** The blocks of a document that print something, in order. */
function blocksOf(tree: Root): Node[] {
  const blocks: Node[] = [];
  visit(tree, node => {
    if (PHRASING_PARENTS.has(node.type)) {
      if (contentOf(node).length > 0) blocks.push(node);
      return 'skip';
    }
    if (LEAVES.has(node.type)) blocks.push(node);
    return undefined;
  });
  return blocks;
}

/**
 * The node of a limit: of a start, the first one with something after it; of an end,
 * the last one with something before it. The nodes are in order.
 */
function choose(nodes: Node[], offset: number, { type }: SpanBoundary): Node | undefined {
  const isBefore = (node: Node): boolean =>
    type === 'spanStart' ? endOf(node) <= offset : startOf(node) < offset;
  let [low, high] = [0, nodes.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (isBefore(nodes[middle])) low = middle + 1;
    else high = middle;
  }
  return nodes[type === 'spanStart' ? low : low - 1];
}

const CHARACTER_REFERENCE = /^&(?:#[xX][0-9a-fA-F]+|#\d+|\w+);/;
const ESCAPABLE = /[!-/:-@[-`{-~]/;

/**
 * Where each character of the Markdown of a node is in its value. The value has no
 * escapes, no character references, and no marks of the containers of its lines.
 */
function valueOffsets(source: string, { type, value }: Text | TrackedHtml): number[] {
  const offsets: number[] = [];
  let at = 0;
  for (let index = 0; index < source.length; ) {
    let [read, written] = [1, 1];
    const reference = type === 'text' && CHARACTER_REFERENCE.exec(source.slice(index, index + 40));
    if (type === 'text' && source[index] === '\\' && ESCAPABLE.test(source[index + 1] ?? '')) {
      read = 2;
    } else if (reference && decode(reference[0]) !== reference[0]) {
      read = reference[0].length;
      written = decode(reference[0]).length;
    } else if (source[index] !== value[at]) {
      written = 0;
    } else if (source[index] === '\n') {
      // A blank of the value is never a mark of the next line
      const marks = /^[ \t>]*/.exec(source.slice(index + 1))![0];
      const kept = /^[ \t>]*/.exec(value.slice(at + 1))![0];
      read = 1 + Math.max(marks.length - kept.length, 0);
    }
    for (let count = 0; count < read; count++) offsets.push(at + (count === 0 ? 0 : written));
    index += read;
    at += written;
  }
  return [...offsets, value.length];
}

/** The text of a character reference. */
function decode(reference: string): string {
  const [paragraph] = parseMarkdown(reference).children;
  const [text] = contentOf(paragraph ?? { type: 'text' });
  return (text as Text | undefined)?.value ?? reference;
}

export default remarkSpanBoundaries;
