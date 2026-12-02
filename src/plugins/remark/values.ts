/**
 * Remark plugin that puts the printed values in place of their markers.
 *
 * It runs after every other plugin, so nothing reads a value as a directive. What
 * a value becomes depends on the node its marker is in:
 *
 * - in text, literal text, inside a tracking span when tracking is on. The value
 *   of `{{{field}}}` is read as inline Markdown: emphasis, links and code. Anything
 *   else in it, such as a heading or HTML, is text too;
 * - in a link destination, a title, an `alt` or code, the text of the value alone;
 * - in HTML, the text escaped, with a span only where there can be one.
 *
 * @module plugins/remark/values
 */

import type { Html, Node, Parent, Paragraph, PhrasingContent, Root, RootContent } from 'mdast';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkStringify, { type Options as StringifyOptions } from 'remark-stringify';
import { unified, type Plugin, type Processor } from 'unified';
import { visit } from 'unist-util-visit';
import { SPAN_TAG, type ValueText } from '../../core/pipeline/markdown-options.js';
import type { ValueEntry, ValueTable } from '../../core/pipeline/value-table.js';
import {
  escapeHtml,
  FIELD_SPAN_END,
  fieldSpanStart,
} from '../../extensions/tracking/field-span.js';
import { splitBlanks } from '../../utils/split-blanks.js';
import { isMarkdownNode } from './markdown-node.js';

/** Options of the plugin. */
export interface ValuesOptions {
  /** The values of the document */
  values: ValueTable;
  /** Wrap the values in tracking spans */
  enableFieldTracking?: boolean;
  /** How the document is written, for the Markdown that other plugins wrote as a string */
  stringifyOptions: StringifyOptions;
}

/** Where a text is. */
interface Place {
  /** A line break would end the node */
  singleLine: boolean;
  inLink: boolean;
}

/** Nodes whose content is a single line of the Markdown. */
const SINGLE_LINE = new Set(['heading', 'tableCell', 'link', 'linkReference']);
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

const OPEN_TAG = /^<\/?[a-z](?:[^"'>]|"[^"]*"|'[^']*')*(?:"[^"]*|'[^']*)?$/i;
const RAW_TEXT_ELEMENT = /<(script|style|title|textarea)\b/gi;

const inlineParser = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(function (this: Processor) {
    const data = this.data();
    data.micromarkExtensions = [
      ...(data.micromarkExtensions ?? []),
      { disable: { null: NOT_INLINE } },
    ];
  })
  .freeze();

/** Puts the values in a Markdown tree. */
const remarkValues: Plugin<[ValuesOptions], Root> = ({
  values,
  enableFieldTracking = false,
  stringifyOptions,
}) => {
  const tracked = (entry: ValueEntry): boolean =>
    enableFieldTracking && (entry.type !== 'value' || entry.span !== undefined);
  const start = (entry: ValueEntry): string =>
    tracked(entry) && entry.type !== 'end' ? fieldSpanStart(entry.span!) : '';
  const end = (entry: ValueEntry): string =>
    tracked(entry) && entry.type !== 'start' ? FIELD_SPAN_END : '';

  const writer = unified().use(remarkGfm).use(remarkStringify, stringifyOptions).freeze();
  const toMarkdown = (nodes: PhrasingContent[]): string =>
    nodes.length === 0
      ? ''
      : writer
          .stringify({ type: 'root', children: [{ type: 'paragraph', children: nodes }] })
          .replace(/\n$/, '');

  /** The nodes of an entry. A span never covers a line break around its text. */
  const entryNodes = (entry: ValueEntry, place: Place): PhrasingContent[] => {
    if (entry.type !== 'value') return spanTag(start(entry) + end(entry));
    let text = entry.text.replace(/\r\n?/g, '\n');
    if (place.singleLine && text.includes('\n')) {
      const lines = text.split('\n').map(line => line.trim());
      text = lines.filter(line => line !== '').join(' ');
    }

    // The odd pieces are blank lines, the limits of a paragraph
    return text.split(/(\n[ \t]*\n\s*)/).flatMap((piece, index): PhrasingContent[] => {
      if (index % 2 === 1) return [valueText(piece)];
      const [before, content, after] = splitBlanks(piece);
      // The literal `{{field}}` of a missing value is not a value
      const missing = entry.span?.kind === 'missing';
      const plain = missing ? ({ type: 'text', value: content } as const) : valueText(content);
      const nodes = entry.markdown && !missing ? inlineNodes(content, place) : [plain];
      const spanned = content ? [...spanTag(start(entry)), ...nodes, ...spanTag(end(entry))] : [];
      return [valueText(before), ...spanned, valueText(after)];
    });
  };

  const textNodes = (text: string, place: Place): PhrasingContent[] =>
    joinTexts(
      values
        .split(text)
        .flatMap(piece =>
          typeof piece === 'string'
            ? [{ type: 'text', value: piece } as PhrasingContent]
            : entryNodes(piece, place)
        )
    );

  /** Puts the values in a string of Markdown or of HTML. */
  const inString = (
    text: string,
    inText: (entry: ValueEntry) => string,
    inDestination?: (value: string) => string
  ): string => {
    let written = '';
    for (const piece of values.split(text)) {
      if (typeof piece === 'string') {
        written += piece;
        continue;
      }
      const value = piece.type === 'value' ? piece.text : '';
      if (insideComment(written)) {
        written += value.replace(/--(!?)>/g, '--$1&gt;');
      } else if (inDestination && /\]\([^()\s]*$/.test(written)) {
        written += inDestination(value);
      } else if (insideTag(written) || insideRawText(written)) {
        written += escapeHtml(value);
      } else {
        written += inText(piece);
      }
    }
    return written;
  };

  const inHtml = (text: string): string =>
    inString(text, entry =>
      entry.type === 'value'
        ? start(entry) + escapeHtml(entry.text) + end(entry)
        : start(entry) + end(entry)
    );
  const inMarkdown = (text: string): string =>
    inString(
      text,
      entry => toMarkdown(joinTexts(entryNodes(entry, { singleLine: true, inLink: false }))),
      value => value.replace(/[\s()<>\\]/g, char => encodeURIComponent(char).replace(/[()]/g, hex))
    );

  const resolve = (node: Node, place: Place): void => {
    if (node.type === 'html') {
      const htmlNode = node as Html;
      const write = isMarkdownNode(htmlNode) ? inMarkdown : inHtml;
      htmlNode.value = write(htmlNode.value);
      return;
    }

    // Destinations, titles, labels and code
    const fields = node as unknown as Record<string, unknown>;
    for (const [key, value] of Object.entries(fields)) {
      if (key !== 'type' && typeof value === 'string') fields[key] = values.toText(value);
    }

    if (!('children' in node)) return;
    const inside: Place = {
      singleLine: place.singleLine || SINGLE_LINE.has(node.type) || FORMATTING.has(node.type),
      inLink: place.inLink || node.type === 'link' || node.type === 'linkReference',
    };
    const parent = node as Parent;
    parent.children = parent.children.flatMap((child): RootContent[] => {
      if (child.type === 'text') {
        return values.split(child.value).some(piece => typeof piece !== 'string')
          ? textNodes(child.value, inside)
          : [child];
      }
      resolve(child, inside);
      return [child];
    });
  };

  return tree => resolve(tree, { singleLine: false, inLink: false });
};

/**
 * A tag of a tracking span. It is not an `html` node because `remark-stringify`
 * joins to the previous line the ones that start a line.
 */
function spanTag(value: string): PhrasingContent[] {
  return value ? [{ type: SPAN_TAG, value } as unknown as PhrasingContent] : [];
}

const hex = (char: string): string => `%${char.charCodeAt(0).toString(16)}`;

/** Text of a value: all its underscores are literal. */
function valueText(value: string): ValueText {
  const literalUnderscores = [...value.matchAll(/_/g)].map(match => match.index);
  return { type: 'text', value, data: { literalUnderscores } };
}

/** The inline Markdown of a value. */
function inlineNodes(text: string, place: Place): PhrasingContent[] {
  const tree = inlineParser.runSync(inlineParser.parse(text)) as Root;
  visit(tree, 'text', (node: ValueText) => {
    node.data = valueText(node.value).data;
  });
  if (place.inLink) {
    // A link cannot have another one inside
    visit(tree, 'link', (node, index, parent) => {
      parent!.children.splice(index!, 1, ...node.children);
      return index;
    });
  }
  return tree.children.flatMap(node => (node as Paragraph).children);
}

/**
 * Joins the texts that are together, so that what they form (`1` and `. Title`) is
 * escaped as a whole, and keeps only the literal underscores that Markdown could
 * read as emphasis: not `snake_case`, nor the ones of a signature line.
 */
function joinTexts(nodes: PhrasingContent[]): PhrasingContent[] {
  const joined: PhrasingContent[] = [];
  for (const node of nodes) {
    const last = joined.at(-1);
    if (node.type === 'text' && node.value === '') continue;
    if (node.type !== 'text' || last?.type !== 'text') {
      joined.push(node);
      continue;
    }
    const shifted = literalUnderscores(node as ValueText).map(at => at + last.value.length);
    literalUnderscores(last as ValueText).push(...shifted);
    last.value += node.value;
  }
  for (const node of joined) {
    if (node.type !== 'text') continue;
    const positions = literalUnderscores(node as ValueText);
    if (positions.length === 0) continue;
    const literal = new Set(positions);
    (node as ValueText).data!.literalUnderscores = [...node.value.matchAll(/_+/g)]
      .filter(run => mayBeEmphasis(node.value, run.index, run.index + run[0].length))
      .flatMap(run => Array.from(run[0], (_, offset) => run.index + offset))
      .filter(position => literal.has(position));
  }
  return joined;
}

/** The literal underscores of a text, to read or to add to. */
function literalUnderscores(text: ValueText): number[] {
  text.data ??= {};
  return (text.data.literalUnderscores ??= []);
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

function insideComment(written: string): boolean {
  return written.lastIndexOf('<!--') > written.lastIndexOf('-->');
}

function insideTag(written: string): boolean {
  const open = written.lastIndexOf('<');
  return open >= 0 && OPEN_TAG.test(written.slice(open));
}

/** Whether the text belongs to an element whose content is not HTML. */
function insideRawText(written: string): boolean {
  const element = [...written.matchAll(RAW_TEXT_ELEMENT)].at(-1)?.[1].toLowerCase();
  return element !== undefined && !written.toLowerCase().includes(`</${element}`);
}

export default remarkValues;
