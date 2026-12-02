/**
 * The nodes that the plugins add to the Markdown tree.
 *
 * A plugin never writes tags as a string: it adds one of these nodes, with the
 * properties of its HTML element, and each output writes it its own way.
 *
 * @module plugins/remark/nodes
 */

import type { Heading, Html, Link, Paragraph, Parent, PhrasingContent, Text } from 'mdast';
import type { Node } from 'unist';
import type { ValueSpan } from '../../core/pipeline/value-table.js';
import { fieldSpanProperties } from '../../extensions/tracking/field-span.js';

/** The deepest level that is a heading; the ones below it are paragraphs. */
export const MAX_HEADING_LEVEL = 6;

/** What makes a legal header of a heading (levels 1 to 6) or of a paragraph (7 to 9). */
export interface LegalHeader {
  /** 1 for `l.`, 2 for `ll.`... up to 9 */
  level: number;
  /**
   * The numbering that the header prints before its title, with no blanks at its ends:
   * `Article 1.`. It is '' before `remarkHeaderNumbers` runs, and when the format of
   * the level is empty.
   */
  prefix: string;
  /** The blanks between the prefix and the title */
  gap?: string;
  /** The blanks that the Markdown of a heading has between its `#` and its text */
  indent?: string;
}

declare module 'mdast' {
  interface HeadingData {
    legalHeader?: LegalHeader;
  }
  interface ParagraphData {
    legalHeader?: LegalHeader;
  }
}

/** A legal header, whatever its level. */
export type LegalHeaderNode = (Heading | Paragraph) & {
  data: NonNullable<Heading['data']> & { legalHeader: LegalHeader };
};

/** Whether a node is a legal header. */
export function isLegalHeader(node: Node): node is LegalHeaderNode {
  return (node.data as Heading['data'])?.legalHeader !== undefined;
}

/** Any heading, or a legal header of the levels 7 to 9. */
export type TitleNode = Heading | LegalHeaderNode;

/** Whether a node is a title. */
export function isTitle(node: Node): node is TitleNode {
  return node.type === 'heading' || isLegalHeader(node);
}

/** A text and the positions of its underscores that the Markdown must escape. */
export interface EscapedText extends Text {
  data?: Text['data'] & { escapes?: number[] };
}

/** The address of a link that the document writes as it is, with no brackets. */
export interface LiteralLink extends Link {
  data?: Link['data'] & { literal?: boolean };
}

/** Text inside a tracking span. */
export interface TrackedSpan extends Parent {
  type: 'trackedSpan';
  span: ValueSpan;
  children: PhrasingContent[];
}

/** Where a tracked stretch of the document starts or ends: it can cover several blocks. */
export interface SpanBoundary {
  type: 'spanStart' | 'spanEnd';
  span: ValueSpan;
}

/** A line to sign on. */
export interface SignatureLine extends Parent {
  type: 'signatureLine';
  children: Text[];
}

/** What a node with no children, such as HTML or code, keeps of the spans in its text. */
export interface SpanData {
  /** The HTML without tracking spans, and with the ones that are whole inside it */
  untracked?: string;
  highlighted?: string;
  /** The limits that the text cannot show */
  boundaries?: SpanBoundary[];
}

/** HTML of the document that has values. */
export interface TrackedHtml extends Html {
  data?: Html['data'] & SpanData;
}

/** Text inside a tracking span. */
export function trackedSpan(span: ValueSpan, children: PhrasingContent[]): PhrasingContent {
  return {
    type: 'trackedSpan',
    span,
    children,
    data: { hName: 'span', hProperties: fieldSpanProperties(span) },
  } as unknown as PhrasingContent;
}

/** A line to sign on. */
export function signatureLine(line: string, className: string): PhrasingContent {
  return {
    type: 'signatureLine',
    children: [{ type: 'text', value: line }],
    data: { hName: 'span', hProperties: { className: [className] } },
  } as unknown as PhrasingContent;
}

/** The positions of the escaped underscores of a text, to read or to add to. */
export function escapesOf(text: EscapedText): number[] {
  text.data ??= {};
  return (text.data.escapes ??= []);
}

/** A part of a text, with its escapes. */
export function sliceText(text: EscapedText, start: number, end = text.value.length): EscapedText {
  const part: EscapedText = { type: 'text', value: text.value.slice(start, end) };
  const escapes = (text.data?.escapes ?? [])
    .filter(at => at >= start && at < end)
    .map(at => at - start);
  if (escapes.length > 0) part.data = { escapes };
  return part;
}

/** Adds a text to the end of another one. */
export function appendText(text: EscapedText, added: EscapedText): void {
  const escapes = added.data?.escapes ?? [];
  if (escapes.length > 0) escapesOf(text).push(...escapes.map(at => at + text.value.length));
  text.value += added.value;
}

/** Nodes without the blanks at their ends, and without the texts that only had blanks. */
export function trimTexts(nodes: PhrasingContent[]): PhrasingContent[] {
  const trimmed = [...nodes];
  const [first, last] = [trimmed[0], trimmed[trimmed.length - 1]];
  if (first?.type === 'text') {
    trimmed[0] = sliceText(first, first.value.length - first.value.trimStart().length);
  }
  if (last?.type === 'text') {
    const end = trimmed[trimmed.length - 1] as EscapedText;
    trimmed[trimmed.length - 1] = sliceText(end, 0, end.value.trimEnd().length);
  }
  return trimmed.filter(node => node.type !== 'text' || node.value !== '');
}
