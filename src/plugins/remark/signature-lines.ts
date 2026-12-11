/**
 * Remark plugin for signature lines
 *
 * A long sequence of underscores (10 or more consecutive) is a line to sign on. It
 * becomes a node with a CSS class for styling. Alone in its line it is one too, and
 * not a horizontal rule.
 *
 * @example
 * Input:  "Signature: __________________________"
 * Output: "Signature: <span class=\"signature-line\">__________________________</span>"
 *
 * @module plugins/remark/signature-lines
 */

import { visit } from 'unist-util-visit';
import type { Plugin } from 'unified';
import type { Paragraph, PhrasingContent, Root } from 'mdast';
import { SIGNATURE_LENGTH } from '../../core/pipeline/markdown-syntax.js';
import type { PluginFile } from './diagnostics.js';
import {
  signatureLine,
  sliceText,
  type EscapedText,
  type SpanBoundary,
  type SpanData,
} from './nodes.js';

const CLASS_NAME = 'signature-line';
const RUN = `_{${SIGNATURE_LENGTH},}`;
const RUNS = new RegExp(RUN, 'g');
const ALONE = new RegExp(`^${RUN}[ \\t]*$`);

/** Marks the signature lines of a document. */
const remarkSignatureLines: Plugin<[], Root> = () => (tree: Root, file?: PluginFile) => {
  const source = String(file?.value ?? '');

  // Markdown reads a line with nothing else as a rule
  visit(tree, 'thematicBreak', (node, index, parent) => {
    const { start, end } = node.position ?? {};
    const line = source.slice(start?.offset ?? 0, end?.offset ?? 0);
    if (!ALONE.test(line)) return;
    const limits = (node.data as SpanData | undefined)?.boundaries ?? [];
    const children = [withLimits(signatureLine(line.trim(), CLASS_NAME), limits)];
    parent!.children[index!] = { type: 'paragraph', children } satisfies Paragraph;
  });

  visit(tree, 'text', (node: EscapedText, index, parent) => {
    const matches = [...node.value.matchAll(RUNS)];
    if (matches.length === 0 || (parent!.type as string) === 'signatureLine') return;

    const nodes: PhrasingContent[] = [];
    let position = 0;
    for (const { index: start, 0: line } of matches) {
      if (start > position) nodes.push(sliceText(node, position, start));
      position = start + line.length;
      const limits = (node.data?.marks ?? [])
        .filter(({ at }) => at >= start && at <= position)
        // The ones of the texts around it are theirs
        .filter(({ at, boundary: { type } }) =>
          type === 'spanStart' ? at < position : at > start
        );
      nodes.push(
        withLimits(
          signatureLine(line, CLASS_NAME),
          limits.map(({ boundary }) => boundary)
        )
      );
    }
    if (position < node.value.length) nodes.push(sliceText(node, position));
    parent!.children.splice(index!, 1, ...nodes);
    return index! + nodes.length;
  });
};

/** A line with the limits of the tracked stretches that start or end in it. */
function withLimits(line: PhrasingContent, limits: SpanBoundary[]): PhrasingContent {
  if (limits.length === 0) return line;
  const spanBefore = limits.filter(({ type }) => type === 'spanStart');
  const spanAfter = limits.filter(({ type }) => type === 'spanEnd');
  return { ...line, data: { ...line.data, spanBefore, spanAfter } as never };
}

export default remarkSignatureLines;
