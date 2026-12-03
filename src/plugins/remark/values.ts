/**
 * Remark plugin that puts the printed values in place of their markers.
 *
 * It runs after every other plugin, so nothing reads a value as a directive. With
 * tracking, the tree keeps a second one with the review markup, `data.highlighted`:
 * the tree itself is the same as without tracking. What a value becomes depends on the node its marker is in:
 *
 * - in text, literal text, inside a tracking span when tracking is on. The value
 *   of `{{{field}}}` is read as inline Markdown: emphasis, links and code. Anything
 *   else in it, such as a heading or HTML, is text too;
 * - in a link destination, a title, an `alt` or code, the text of the value alone;
 * - in HTML, the text escaped, with a span only where there can be one.
 *
 * @module plugins/remark/values
 */

import type {
  ListItem,
  Node,
  Parent,
  Paragraph,
  PhrasingContent,
  Root,
  RootContent,
  Text,
} from 'mdast';
import remarkParse from 'remark-parse';
import { unified, type Plugin, type Processor } from 'unified';
import { visit } from 'unist-util-visit';
import { legalMarkdownSyntax } from '../../core/pipeline/markdown-syntax.js';
import type { ValueEntry, ValueSpan, ValueTable } from '../../core/pipeline/value-table.js';
import {
  escapeHtml,
  FIELD_SPAN_END,
  fieldSpanStart,
} from '../../extensions/tracking/field-span.js';
import { splitBlanks } from '../../utils/split-blanks.js';
import {
  appendText,
  escapesOf,
  isTitle,
  sliceText,
  trackedSpan,
  type EscapedText,
  type LiteralLink,
  type SpanBoundary,
  type SpanData,
  type TrackedHtml,
} from './nodes.js';

/** Options of the plugin. */
export interface ValuesOptions {
  /** The values of the document */
  values: ValueTable;
  /** Wrap the values in tracking spans */
  enableFieldTracking?: boolean;
}

/** Where a text is. */
interface Place {
  /** A line break would end the node */
  singleLine: boolean;
  inLink: boolean;
}

/** Nodes whose content is a single line of the Markdown. */
const SINGLE_LINE = new Set(['tableCell', 'link', 'linkReference']);
const FORMATTING = new Set(['emphasis', 'strong', 'delete']);

/** Everything that is not inline, or that is HTML. */
const NOT_INLINE = [
  'blockQuote',
  'codeFenced',
  'codeIndented',
  'definition',
  'gfmFootnoteCall',
  'gfmFootnoteDefinition',
  'gfmPotentialFootnoteCall',
  'headingAtx',
  'htmlFlow',
  'htmlText',
  'labelStartImage',
  'list',
  'setextUnderline',
  'table',
  'thematicBreak',
];

const BLANK_LINES = /\n[ \t]*(?:\n[ \t]*)+/g;

/** Elements whose content is not HTML. */
const RAW_TEXT =
  /^(?:script|style|title|textarea|xmp|iframe|noembed|noframes|noscript|plaintext)$/i;

const inlineParser = unified()
  .use(remarkParse)
  .use(legalMarkdownSyntax)
  .use(function (this: Processor) {
    const data = this.data();
    data.micromarkExtensions = [
      ...(data.micromarkExtensions ?? []),
      { disable: { null: NOT_INLINE } },
    ];
  })
  .freeze();

/** Text of a value: its underscores are literal, whatever is next to them. */
interface ValueText extends Text {
  data?: Text['data'] & { escapes?: number[]; isValue?: boolean };
}

/** Where a value has a blank line: the limit of a paragraph. */
const PARAGRAPH_LIMIT = 'paragraphLimit';

/** Puts the values in a Markdown tree. */
const remarkValues: Plugin<[ValuesOptions], Root> = ({ values, enableFieldTracking = false }) => {
  return tree => {
    const tracked = enableFieldTracking ? structuredClone(tree) : undefined;
    putValues(tree, values, false);
    if (!tracked) return;
    putValues(tracked, values, true);
    pairBoundaries(tracked);
    escapeNextToSpans(tracked);
    tree.data = { ...tree.data, highlighted: tracked };
  };
};

function putValues(tree: Root, values: ValueTable, enableFieldTracking: boolean): void {
  const spanOf = (entry: ValueEntry): ValueSpan | undefined =>
    enableFieldTracking ? entry.span : undefined;

  const boundary = (entry: ValueEntry): SpanBoundary[] => {
    const span = spanOf(entry);
    if (!span || entry.type === 'value') return [];
    return [{ type: entry.type === 'start' ? 'spanStart' : 'spanEnd', span }];
  };

  /** The nodes of an entry. A span never covers a line break around its text. */
  const entryNodes = (entry: ValueEntry, place: Place): PhrasingContent[] => {
    if (entry.type !== 'value') return boundary(entry) as unknown as PhrasingContent[];
    const span = spanOf(entry);
    let text = entry.text.replace(/\r\n?/g, '\n');
    if (place.singleLine && text.includes('\n')) {
      const lines = text.split('\n').map(line => line.trim());
      text = lines.filter(line => line !== '').join(' ');
    }

    // The odd pieces are blank lines, the limits of a paragraph
    return text.split(/(\n[ \t]*\n\s*)/).flatMap((piece, index): PhrasingContent[] => {
      if (index % 2 === 1) return [{ type: PARAGRAPH_LIMIT } as unknown as PhrasingContent];
      const [before, content, after] = splitBlanks(piece);
      // The literal `{{field}}` of a missing value is not a value
      const missing = entry.span?.kind === 'missing';
      const plain = missing ? ({ type: 'text', value: content } as const) : valueText(content);
      const nodes = entry.markdown && !missing ? inlineNodes(content, place) : [plain];
      const spanned = span && content ? [trackedSpan(span, joinTexts(nodes))] : nodes;
      return [valueText(before), ...spanned, valueText(after)];
    });
  };

  /** A text with a marker in the place of each limit that it has. */
  const withMarkers = (text: EscapedText): EscapedText => {
    const marks = [...(text.data?.marks ?? [])].sort((a, b) => a.at - b.at);
    const marked: EscapedText = { type: 'text', value: '', position: text.position };
    let position = 0;
    const add = (end: number): void => {
      const part = sliceText(text, position, end);
      delete part.data?.marks;
      appendText(marked, part);
      position = end;
    };
    if (enableFieldTracking) {
      for (const { at, boundary: limit } of marks) {
        add(at);
        marked.value += values.add({
          type: limit.type === 'spanStart' ? 'start' : 'end',
          span: limit.span,
        });
      }
    }
    add(text.value.length);
    return marked;
  };

  const textNodes = (text: EscapedText, place: Place): PhrasingContent[] => {
    let position = 0;
    const nodes = values.split(text.value).flatMap((piece): PhrasingContent[] => {
      if (typeof piece !== 'string') return entryNodes(piece, place);
      const start = text.value.indexOf(piece, position);
      position = start + piece.length;
      return [sliceText(text, start, position)];
    });
    return joinTexts(nodes);
  };

  /** Puts the values in HTML of the document, with the spans that `isShown` accepts. */
  const inHtml = (text: string, isShown: (entry: ValueEntry) => boolean): string => {
    let written = '';
    for (const piece of values.split(text)) {
      if (typeof piece === 'string') {
        written += piece;
        continue;
      }
      const value = piece.type === 'value' ? piece.text.replace(/\r\n?/g, '\n') : '';
      const place = placeInHtml(written);
      if (place === 'comment') {
        // Nothing that could be the end of the comment, nor of the HTML
        written += value.replace(/(^|[-!])>/g, '$1&gt;').replace(BLANK_LINES, '\n');
      } else if (place === 'raw') {
        written += escapeHtml(value);
      } else if (place === 'tag') {
        written += escapeUnquoted(value);
      } else {
        // A limit may also be where a tag has just started
        const isInTag = piece.type !== 'value' && /<[/!?]?$/.test(written);
        const isText = place === 'text' && !isInTag;
        const span = isText && isShown(piece) ? spanOf(piece) : undefined;
        if (span && piece.type !== 'end') written += fieldSpanStart(span);
        // In Markdown, a blank line would be the end of the HTML
        written += escapeHtml(value).replace(BLANK_LINES, lines => lines.replace(/\n/g, '&#10;'));
        if (span && piece.type !== 'start') written += FIELD_SPAN_END;
      }
    }
    return written;
  };

  const resolveHtml = (node: TrackedHtml): void => {
    const marks = node.data?.marks;
    const { value } = marks
      ? withMarkers({ type: 'text', value: node.value, data: { marks } })
      : node;
    removeLimits(node, ['marks']);
    node.value = inHtml(value, () => true);
    if (!enableFieldTracking || node.value === value) return;
    const entries = entriesOf(value);
    const isWhole = ({ type, span }: ValueEntry): boolean =>
      type === 'value' || entries.filter(entry => entry.span === span).length === 2;
    node.data = {
      ...node.data,
      highlighted: inHtml(value, isWhole),
      boundaries: entries.filter(entry => !isWhole(entry)).flatMap(boundary),
    };
  };

  const entriesOf = (text: string): ValueEntry[] =>
    values.split(text).filter(piece => typeof piece !== 'string');

  const resolve = (node: Node, place: Place): void => {
    if (!enableFieldTracking && node.data) removeLimits(node);
    if (node.type === 'html') return resolveHtml(node as TrackedHtml);

    // Destinations, titles, labels and code
    const fields = node as unknown as Record<string, unknown>;
    for (const [key, value] of Object.entries(fields)) {
      if (key === 'type' || typeof value !== 'string') continue;
      const entries = entriesOf(value);
      if (entries.length === 0) continue;
      fields[key] = values.toText(value);
      const boundaries = entries.flatMap(boundary);
      if (boundaries.length > 0) {
        const data = (node.data ??= {}) as SpanData;
        data.boundaries = [...(data.boundaries ?? []), ...boundaries];
      }
      // What it shows is no longer what the document wrote
      if (node.type === 'link') delete (node as LiteralLink).data?.literal;
    }

    if (!('children' in node)) return;
    const inside: Place = {
      singleLine:
        place.singleLine ||
        isTitle(node) ||
        SINGLE_LINE.has(node.type) ||
        FORMATTING.has(node.type),
      inLink: place.inLink || node.type === 'link' || node.type === 'linkReference',
    };
    const parent = node as Parent;
    parent.children = parent.children.flatMap((child): RootContent[] => {
      if (child.type === 'text') {
        const text = child.data && 'marks' in child.data ? withMarkers(child) : child;
        return entriesOf(text.value).length > 0 ? textNodes(text, inside) : [text];
      }
      const { spanBefore = [], spanAfter = [] } = (child.data ?? {}) as SpanData;
      resolve(child, inside);
      if (spanBefore.length + spanAfter.length > 0) {
        const limits = [spanBefore, spanAfter] as unknown as RootContent[][];
        return enableFieldTracking ? [...limits[0], child, ...limits[1]] : [child];
      }
      const parts = child.type === 'paragraph' ? paragraphs(child) : [child];
      // An item with several paragraphs is not compact
      if (parts.length > 1 && node.type === 'listItem') (node as ListItem).spread = true;
      return parts;
    });
  };

  resolve(tree, { singleLine: false, inLink: false });
}

/** Where a node keeps the limits of the tracked stretches. */
const LIMITS = ['boundaries', 'marks', 'spanBefore', 'spanAfter'] as const;

function removeLimits(node: Node, keys: readonly (keyof SpanData)[] = LIMITS): void {
  const data = node.data as SpanData | undefined;
  if (!data) return;
  for (const key of keys) delete data[key];
  if (Object.keys(data).length === 0) delete node.data;
}

/** Leaves the first start of each stretch, and the first end after it. */
function pairBoundaries(tree: Root): void {
  const ends = new Map<ValueSpan, unknown>();
  const open = new Set<ValueSpan>();
  const kept = new Set<unknown>();
  visit(tree, node => {
    const own = node as unknown as SpanBoundary;
    const limits = LIMIT_NODES.has(node.type)
      ? [own]
      : ((node.data as SpanData | undefined)?.boundaries ?? []);
    for (const limit of limits) {
      if (limit.type === 'spanEnd') {
        if (!open.has(limit.span) || ends.has(limit.span)) continue;
        ends.set(limit.span, limit);
      } else if (open.has(limit.span)) {
        continue;
      } else {
        open.add(limit.span);
      }
      kept.add(limit);
    }
  });
  const isKept = (limit: SpanBoundary): boolean => kept.has(limit) && ends.has(limit.span);
  visit(tree, node => {
    const data = node.data as SpanData | undefined;
    if (data?.boundaries) data.boundaries = data.boundaries.filter(isKept);
    if (!('children' in node)) return;
    node.children = (node.children as Node[]).filter(
      child => !LIMIT_NODES.has(child.type) || isKept(child as unknown as SpanBoundary)
    ) as never;
  });
}

/**
 * Escapes the underscores next to a tag, where the Markdown could read them as emphasis:
 * with a letter in the place of the tag, as in `{{field}}_x_`, they are text.
 */
function escapeNextToSpans(tree: Root): void {
  const isTag = (node: Node | undefined, parent: Parent): boolean =>
    node === undefined
      ? (parent.type as string) === 'trackedSpan'
      : LIMIT_NODES.has(node.type) || (node.type as string) === 'trackedSpan';
  visit(tree, 'text', (node: EscapedText, index, parent) => {
    for (const { index: start, 0: run } of node.value.matchAll(/^_+|_+$/g)) {
      const end = start + run.length;
      const before = start === 0 && isTag(parent!.children[index! - 1], parent!);
      const after = end === node.value.length && isTag(parent!.children[index! + 1], parent!);
      if (!(before && /^\S|^$/.test(node.value.slice(end)))) {
        if (!(after && /\S$|^$/.test(node.value.slice(0, start)))) continue;
      }
      escapesOf(node).push(...underscoresOf(run).map(at => at + start));
    }
  });
}

const LIMIT_NODES = new Set(['spanStart', 'spanEnd']);

/** The paragraphs of one whose values have blank lines. */
function paragraphs(paragraph: Paragraph): Paragraph[] {
  const isLimit = (node: Node): boolean => node.type === PARAGRAPH_LIMIT;
  if (!paragraph.children.some(isLimit)) return [paragraph];
  const parts: PhrasingContent[][] = [[]];
  for (const child of paragraph.children) {
    if (isLimit(child)) parts.push([]);
    else parts[parts.length - 1].push(child);
  }
  return parts
    .map((children, index) => {
      const [first, last] = [children[0], children[children.length - 1]];
      if (index > 0 && first?.type === 'text') trimText(first, /^\s+/);
      if (index < parts.length - 1 && last?.type === 'text') trimText(last, /\s+$/);
      return children.filter(node => node.type !== 'text' || node.value !== '');
    })
    .filter(children => children.length > 0)
    .map(children => ({ type: 'paragraph', children }));
}

function trimText(text: EscapedText, blanks: RegExp): void {
  const match = blanks.exec(text.value);
  if (!match) return;
  const start = match.index === 0 ? match[0].length : 0;
  const end = match.index === 0 ? text.value.length : match.index;
  Object.assign(text, { data: undefined }, sliceText(text, start, end));
}

/** Text of a value. */
function valueText(value: string): ValueText {
  return { type: 'text', value, data: { isValue: true } };
}

/** The inline Markdown of a value. */
function inlineNodes(text: string, place: Place): PhrasingContent[] {
  const tree = inlineParser.runSync(inlineParser.parse(text)) as Root;
  visit(tree, 'text', (node: ValueText, _index, parent) => {
    const isTop = parent!.type === 'paragraph';
    node.data = isTop ? { isValue: true } : { escapes: underscoresOf(node.value) };
  });
  visit(tree, 'link', (node: LiteralLink, index, parent) => {
    delete node.data;
    if (!place.inLink) return;
    // A link cannot have another one inside
    parent!.children.splice(index!, 1, ...node.children);
    return index;
  });
  return tree.children.flatMap(node => (node as Paragraph).children);
}

function underscoresOf(text: string): number[] {
  return [...text.matchAll(/_/g)].map(match => match.index);
}

/**
 * Joins the texts that are together, so that what they form (`1` and `. Title`) is
 * escaped as a whole. Of the underscores of a value, the ones that Markdown could
 * read as emphasis are escaped: not `snake_case`, nor the ones of a signature line.
 */
function joinTexts(nodes: PhrasingContent[]): PhrasingContent[] {
  const joined: PhrasingContent[] = [];
  const fromValues = new Map<PhrasingContent, Set<number>>();
  for (const node of nodes) {
    if (node.type === 'text' && node.value === '') continue;
    let last = joined.at(-1);
    if (node.type !== 'text' || last?.type !== 'text') {
      if (node.type !== 'text') {
        joined.push(node);
        continue;
      }
      last = { type: 'text', value: '' };
      joined.push(last);
      fromValues.set(last, new Set());
    }
    if ((node as ValueText).data?.isValue) {
      const start = last.value.length;
      for (const at of underscoresOf(node.value)) fromValues.get(last)?.add(start + at);
    }
    appendText(last, node as EscapedText);
  }
  for (const [node, positions] of fromValues) {
    const { value } = node as Text;
    for (const run of value.matchAll(/_+/g)) {
      const end = run.index + run[0].length;
      if (!mayBeEmphasis(value, run.index, end)) continue;
      for (let at = run.index; at < end; at++) {
        if (positions.has(at)) escapesOf(node as EscapedText).push(at);
      }
    }
  }
  return joined;
}

/** Whether Markdown could read a run of underscores as emphasis. */
function mayBeEmphasis(text: string, start: number, end: number): boolean {
  const isWord = (char: string | undefined): boolean =>
    char !== undefined && /[\p{L}\p{N}]/u.test(char);
  const isBlank = (char: string | undefined): boolean => char === ' ' || char === '\t';
  const before = text[start - 1];
  const after = text[end];
  if (isWord(before) && isWord(after)) return false;
  return !(isBlank(before) && (isBlank(after) || after === undefined));
}

/** What comes after some HTML: a quoted value, another part of a tag, raw text... */
function placeInHtml(html: string): 'text' | 'comment' | 'tag' | 'quoted' | 'raw' {
  let at = 0;
  while ((at = html.indexOf('<', at)) >= 0) {
    if (html.startsWith('<!--', at)) {
      const end = /--!?>|^>|^->/.exec(html.slice(at + 4));
      if (!end) return 'comment';
      at += 4 + end.index + end[0].length;
      continue;
    }
    const name = /^<(?:\/?([a-z][^\s/>]*)|[!?/])/i.exec(html.slice(at));
    if (!name) {
      at++;
      continue;
    }
    const isOpening = html[at + 1] !== '/';
    at += name[0].length;
    for (; html[at] !== '>'; at++) {
      if (at >= html.length) return 'tag';
      if (!/["']/.test(html[at]) || !/=\s*$/.test(html.slice(0, at))) continue;
      at = html.indexOf(html[at], at + 1);
      if (at < 0) return 'quoted';
    }
    if (isOpening && RAW_TEXT.test(name[1] ?? '')) {
      const end = html.slice(at).search(new RegExp(`</${name[1]}`, 'i'));
      if (end < 0) return 'raw';
      at += end;
    }
  }
  return 'text';
}

/** Escapes a text for a part of a tag with no quotes, which a blank would end. */
function escapeUnquoted(text: string): string {
  return escapeHtml(text).replace(/[\s=`/]/g, char => `&#${char.charCodeAt(0)};`);
}

export default remarkValues;
