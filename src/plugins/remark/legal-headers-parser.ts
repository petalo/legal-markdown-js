/**
 * Remark plugin that recognises the legal headers: `l. Title`, `ll. Title`...
 *
 * A line of a paragraph that starts with one to nine `l`, a point and a blank is a
 * header. Its level is how many `l` it has and its title is the rest of the line,
 * with the nodes it already has: links, emphasis, code, images, escapes. The lines
 * around it stay in paragraphs of their own, with their nodes too.
 *
 * Levels 1 to 6 become headings. Markdown and HTML have no more, so levels 7 to 9
 * become paragraphs. Both carry `data.legalHeader`, see {@link LegalHeader}, which
 * is what tells them from any other heading or paragraph.
 *
 * @module plugins/remark/legal-headers-parser
 */

import type { Heading, Paragraph, PhrasingContent, Root } from 'mdast';
import type { Plugin } from 'unified';
import { SKIP, visit } from 'unist-util-visit';
import {
  appendText,
  keepText,
  MAX_HEADING_LEVEL,
  sliceText,
  trimTexts,
  type EscapedText,
  type LegalHeaderNode,
  type TrackedHtml,
} from './nodes.js';

const MARKER = /^(l{1,9})\.[^\S\n]+/;
const NEXT_LINE_MARKER = /\nl{1,9}\.[^\S\n]/;

/** Some inline nodes cut in two. Without `after`, there was no place to cut them. */
interface Cut {
  before: PhrasingContent[];
  after?: PhrasingContent[];
  /** The place was inside a node, such as emphasis: `after` starts with the rest of it */
  isInside?: boolean;
}

/** Recognises the legal headers of a document. */
const remarkLegalHeadersParser: Plugin<[], Root> = () => tree => {
  visit(tree, 'paragraph', (node: Paragraph, index, parent) => {
    const blocks = splitParagraph(node);
    if (!blocks) return;
    parent!.children.splice(index!, 1, ...blocks);
    return [SKIP, index! + blocks.length];
  });
};

/** The headers of a paragraph and what is around them, or undefined without headers. */
function splitParagraph({ children }: Paragraph): (Heading | Paragraph)[] | undefined {
  if (headerLevel(children) === 0 && !hasNextHeader(children)) return undefined;

  const blocks: (Heading | Paragraph)[] = [];
  let hasHeaders = false;
  let pending: PhrasingContent[] = [];
  const endParagraph = (): void => {
    const nodes = trimLine(pending);
    if (nodes.length > 0) blocks.push({ type: 'paragraph', children: nodes });
    pending = [];
  };

  let cut: Cut = { before: [], after: children };
  while (cut.after) {
    const level = headerLevel(cut.after, cut.isInside);
    cut = cutLine(cut.after, level > 0);
    if (level === 0) {
      cut.before.forEach(node => addNode(pending, node));
    } else {
      endParagraph();
      blocks.push(header(level, cut.before));
      hasHeaders = true;
    }
  }
  endParagraph();
  return hasHeaders ? blocks : undefined;
}

/** The content of a node that can be cut in two, such as emphasis or a link. */
function contentOf(node: PhrasingContent | undefined): PhrasingContent[] | undefined {
  return node && 'children' in node ? node.children : undefined;
}

/** Whether there may be a header after the first line of some nodes. */
function hasNextHeader(nodes: PhrasingContent[]): boolean {
  return nodes.some((node, index) => {
    if (node.type === 'text') {
      return (
        NEXT_LINE_MARKER.test(node.value) ||
        (nodes[index - 1]?.type === 'break' && MARKER.test(node.value))
      );
    }
    return hasNextHeader(contentOf(node) ?? []);
  });
}

/**
 * The level of the header that some nodes start with, or 0. Its marker is not inside
 * emphasis or a link, unless they come from the line before (`isInside`).
 */
function headerLevel(nodes: PhrasingContent[], isInside = false): number {
  const [first, second] = nodes;
  const inside = isInside && contentOf(first);
  if (inside) return headerLevel(inside, true);
  if (first?.type !== 'text') return 0;
  const match = MARKER.exec(first.value);
  if (!match) return 0;
  const [title] = first.value.slice(match[0].length).split('\n', 1);
  const isOnlyMarker = first.value.length === match[0].length;
  const hasTitle = title.trim() !== '' || (isOnlyMarker && second && second.type !== 'break');
  return hasTitle ? match[1].length : 0;
}

function header(level: number, line: PhrasingContent[]): Heading | Paragraph {
  const children = trimLine(withoutMarker(line)).map(inOneLine);
  const data: LegalHeaderNode['data'] = {
    legalHeader: { level, prefix: '' },
    hProperties: { className: [`legal-header-level-${level}`] },
  };
  return level <= MAX_HEADING_LEVEL
    ? { type: 'heading', depth: level as Heading['depth'], children, data }
    : { type: 'paragraph', children, data };
}

function withoutMarker([first, ...others]: PhrasingContent[]): PhrasingContent[] {
  const content = contentOf(first);
  if (content) return [withContent(first, withoutMarker(content)), ...others];
  const text = first as EscapedText;
  return [keepText(text, MARKER.exec(text.value)![0].length), ...others];
}

function withContent(node: PhrasingContent, children: PhrasingContent[]): PhrasingContent {
  return { ...node, children } as PhrasingContent;
}

/**
 * Cuts some nodes where a line ends.
 *
 * The end of a header is wherever its line ends, also inside emphasis or a link, and
 * it goes away. Any other line keeps its end, and a node of it that goes on in the
 * next one is cut only if that one is a header: the rest of the text stays as it was.
 */
function cutLine(nodes: PhrasingContent[], isHeader: boolean): Cut {
  for (const [index, node] of nodes.entries()) {
    const before = nodes.slice(0, index);
    const after = nodes.slice(index + 1);
    if (node.type === 'break') return { before: isHeader ? before : [...before, node], after };
    if (node.type === 'text') {
      const end = node.value.indexOf('\n');
      if (end < 0) continue;
      const line = sliceText(node, 0, isHeader ? end : end + 1);
      return { before: [...before, line], after: [sliceText(node, end + 1), ...after] };
    }
    const content = contentOf(node);
    if (!content || !(isHeader || hasNextHeader(content))) continue;
    const inside = isHeader ? cutLine(content, true) : cutBeforeHeader(content);
    if (!inside.after) continue;
    // A tracked stretch that starts before the node, or ends after it, does so once
    const part = (children: PhrasingContent[], limit: 'spanBefore' | 'spanAfter') =>
      children.length > 0
        ? [{ ...withContent(node, children), data: { ...node.data, [limit]: undefined } }]
        : [];
    return {
      before: [...before, ...part(inside.before, 'spanAfter')] as PhrasingContent[],
      after: [...part(inside.after, 'spanBefore'), ...after] as PhrasingContent[],
      isInside: inside.after.length > 0,
    };
  }
  return { before: nodes };
}

/** Cuts the content of a node where the first header of it starts, if there is one. */
function cutBeforeHeader(nodes: PhrasingContent[]): Cut {
  const before: PhrasingContent[] = [];
  let cut: Cut = { before: [], after: nodes };
  while (cut.after) {
    cut = cutLine(cut.after, false);
    cut.before.forEach(node => addNode(before, node));
    if (cut.after && headerLevel(cut.after, cut.isInside) > 0) {
      return { before: trimLine(before), after: cut.after };
    }
  }
  return { before: nodes };
}

/** A tag of the document may have line breaks, and a header may not. */
function inOneLine(node: PhrasingContent): PhrasingContent {
  if (node.type === 'html') {
    const fold = (text: string): string => text.replace(/\s*\n\s*/g, ' ');
    const { marks } = (node as TrackedHtml).data ?? {};
    const folded = marks?.map(mark => ({ ...mark, at: fold(node.value.slice(0, mark.at)).length }));
    return { ...node, value: fold(node.value), data: { ...node.data, marks: folded } as never };
  }
  const content = contentOf(node);
  return content ? withContent(node, content.map(inOneLine)) : node;
}

/** Adds a node to others, and a text to the one before it. */
function addNode(nodes: PhrasingContent[], node: PhrasingContent): void {
  const last = nodes[nodes.length - 1];
  if (node.type !== 'text') nodes.push(node);
  else if (last?.type === 'text') appendText(last, node);
  else nodes.push(sliceText(node, 0));
}

/** Nodes without the blanks and line breaks at their ends. */
function trimLine(nodes: PhrasingContent[]): PhrasingContent[] {
  const trimmed = [...nodes];
  if (trimmed[trimmed.length - 1]?.type === 'break') trimmed.pop();
  return trimTexts(trimmed);
}

export default remarkLegalHeadersParser;
export { remarkLegalHeadersParser };
