/**
 * The HTML of a document, from its Markdown tree.
 *
 * The only way from a document to HTML, for the HTML, PDF and DOCX outputs and for
 * the browser bundle. The tree is not written as Markdown and read again: what the
 * plugins decided, such as a signature line or a literal underscore, stays so.
 *
 * Code and text are escaped, whatever they have. The HTML that the document itself
 * writes is kept.
 *
 * @module core/pipeline/html-body
 */

import * as cheerio from 'cheerio';
import type { Node, Parent, PhrasingContent, Root } from 'mdast';
import rehypeStringify from 'rehype-stringify';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import {
  trackedSpan,
  type SpanBoundary,
  type SpanData,
  type TrackedHtml,
} from '../../plugins/remark/nodes.js';
import type { ValueSpan } from './value-table.js';

/** Options of {@link renderHtmlBody}. */
export interface HtmlBodyOptions {
  /** Keep the review markup: what each tracked field printed. Default: the clean document */
  highlight?: boolean;
}

const toHtml = unified()
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeStringify, { allowDangerousHtml: true })
  .freeze();

/** Writes a tree as the content of a HTML `<body>`. */
export function renderHtmlBody(tree: Root, { highlight = false }: HtmlBodyOptions = {}): string {
  const { data, ...clean } = tree;
  const copy = structuredClone((highlight && data?.highlighted) || (clean as Root));
  if (highlight) placeSpans(copy);
  const html = toHtml.stringify(toHtml.runSync(copy));
  const $ = cheerio.load(html, null, false);
  applyDomTransformations($);
  return $.html();
}

const boundariesOf = (node: Node): SpanBoundary[] =>
  node.type === 'spanStart' || node.type === 'spanEnd'
    ? [node as unknown as SpanBoundary]
    : ((node.data as SpanData | undefined)?.boundaries ?? []);

function isBoundary(node: Node): boolean {
  return node.type === 'spanStart' || node.type === 'spanEnd';
}

/**
 * Turns the limits of the tracked stretches into spans. A stretch can start in a
 * block and end in another one, so each block has its own span.
 */
function placeSpans(tree: Root): void {
  const ended = new Set<ValueSpan>();
  visit(tree, node => {
    for (const { type, span } of boundariesOf(node)) if (type === 'spanEnd') ended.add(span);
    if (node.type === 'html') {
      const html = node as TrackedHtml;
      html.value = html.data?.highlighted ?? html.value;
    }
  });

  let open: ValueSpan[] = [];
  const pass = (node: Node): void => {
    for (const { type, span } of boundariesOf(node)) {
      if (type === 'spanEnd') open = open.filter(one => one !== span);
      else if (ended.has(span)) open = [...open, span];
    }
  };

  const inBlock = (block: Parent): void => {
    for (const child of block.children) {
      if (!('children' in child)) pass(child);
      else if (PHRASING_BLOCKS.has(child.type)) inPhrasing(child as Parent);
      else inBlock(child as Parent);
    }
  };
  const inPhrasing = (parent: Parent): void => {
    const pieces: Piece[] = [];
    for (const child of parent.children as PhrasingContent[]) {
      if (isBoundary(child)) {
        pass(child);
      } else if ('children' in child && hasBoundary(child as Parent)) {
        inPhrasing(child as Parent);
        pieces.push({ node: child, spans: [] });
      } else {
        pieces.push({ node: child, spans: open });
        pass(child);
      }
    }
    parent.children = nest(pieces);
  };
  inBlock(tree);
}

const PHRASING_BLOCKS = new Set(['paragraph', 'heading', 'tableCell']);

function hasBoundary(parent: Parent): boolean {
  return parent.children.some(
    child => boundariesOf(child).length > 0 || ('children' in child && hasBoundary(child as Parent))
  );
}

/** A node, and the spans around it from the outside in. */
interface Piece {
  node: PhrasingContent;
  spans: ValueSpan[];
}

/** Puts the spans around the nodes, one for the neighbours that share it. */
function nest(pieces: Piece[]): PhrasingContent[] {
  const nodes: PhrasingContent[] = [];
  for (let index = 0; index < pieces.length; ) {
    const [span] = pieces[index].spans;
    let end = index + 1;
    if (!span) {
      nodes.push(pieces[index].node);
    } else {
      while (end < pieces.length && pieces[end].spans[0] === span) end++;
      const inside = pieces.slice(index, end);
      const children = nest(inside.map(({ node, spans }) => ({ node, spans: spans.slice(1) })));
      nodes.push(trackedSpan(span, children));
    }
    index = end;
  }
  return nodes;
}

/** The longest list that does not break across pages. */
const MAX_LIST_ITEMS_NO_BREAK = 4;

/** Adapts the HTML to a legal document, also the one that the document writes itself. */
export function applyDomTransformations($: cheerio.CheerioAPI): void {
  // Short lists do not break across pages
  $('ul, ol').each((_, element) => {
    const list = $(element);
    if (itemCount($, list) <= MAX_LIST_ITEMS_NO_BREAK) list.addClass('no-break');
  });

  // Items with one paragraph are compact
  $('li > p:only-child').each((_, element) => {
    const item = $(element).parent();
    if (item.text().trim() === $(element).text().trim()) item.empty().append($(element).contents());
  });

  $('table').each((_, element) => {
    const table = $(element);
    if (!table.parent().hasClass('table-responsive')) {
      table.wrap('<div class="table-responsive"></div>');
    }
  });

  $('img:not([alt])').attr('alt', '');
  $('.page-break').addClass('page-break-before');

  // The notes, with no title nor arrows that the document does not have
  $('section[data-footnotes]').each((_, element) => {
    const notes = $(element);
    notes.find('[data-footnote-backref]').each((_index, arrow) => {
      const before = arrow.prev;
      if (before?.type === 'text') before.data = before.data.trimEnd();
    });
    notes.find('#footnote-label, [data-footnote-backref]').remove();
    const block = $('<div class="footnotes"></div>');
    notes.replaceWith(block.append(notes.contents()));
  });
  $('[data-footnote-ref]').removeAttr('aria-describedby');
}

/** The elements of a list: a tracking span is none. */
function itemCount($: cheerio.CheerioAPI, parent: ReturnType<cheerio.CheerioAPI>): number {
  return parent
    .children()
    .toArray()
    .reduce((count, element) => {
      const child = $(element);
      return count + (child.hasClass('legal-field') ? itemCount($, child) : 1);
    }, 0);
}

/** Whether a value is a Markdown tree. */
export function isTree(value: unknown): value is Root {
  return typeof value === 'object' && value !== null && (value as Node).type === 'root';
}
