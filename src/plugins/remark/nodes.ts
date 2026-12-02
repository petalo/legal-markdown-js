/**
 * The nodes that the plugins add to the Markdown tree.
 *
 * A plugin never writes tags as a string: it adds one of these nodes, with the
 * properties of its HTML element, and each output writes it its own way.
 *
 * @module plugins/remark/nodes
 */

import type { Html, Link, Parent, PhrasingContent, Text } from 'mdast';
import type { ValueSpan } from '../../core/pipeline/value-table.js';
import { fieldSpanProperties } from '../../extensions/tracking/field-span.js';

declare module 'mdast' {
  interface HeadingData {
    /** It comes from `l.`, `ll.`... */
    isLegalHeader?: boolean;
    /** The blanks that its Markdown has before the text */
    legalIndent?: string;
  }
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
