/**
 * How the Markdown of a document is written.
 *
 * @module core/pipeline/markdown-options
 */

import type { Heading, Node, Parent, Root, RootContent, Text } from 'mdast';
import type { Attention, Handle, State, Unsafe } from 'mdast-util-to-markdown';
import { toString } from 'mdast-util-to-string';
import remarkGfm from 'remark-gfm';
import remarkStringify, { type Options } from 'remark-stringify';
import { unified } from 'unified';
import { FIELD_SPAN_END, fieldSpanStart } from '../../extensions/tracking/field-span.js';
import {
  sliceText,
  type EscapedText,
  type LiteralLink,
  type SignatureLine,
  type SpanBoundary,
  type TrackedSpan,
} from '../../plugins/remark/nodes.js';

type Peekable = Handle & { peek: () => string };

/** Inline HTML, so that the text before it knows what comes next. */
const tag = (handle: Handle): Peekable => Object.assign(handle, { peek: () => '<' });

/**
 * The underscores of a text are written as they were: the escaped ones are in the
 * tree, and any other is not emphasis where it is. An address in prose is not a
 * mention. mdast-util-to-markdown escapes both, with rules that depend on its version.
 */
const isNotOurs = ({ character }: Unsafe): boolean => character === '_' || character === '@';

/**
 * Nested emphasis has asterisks too. mdast-util-to-markdown would write some of it with
 * underscores, which the text next to them and the addresses, not escaped, would take.
 */
function onlyAsterisks({ handlers }: State): void {
  for (const [type, size] of [
    ['emphasis', 1],
    ['strong', 2],
  ] as const) {
    const attention: Attention = () => ({ construct: type, markers: ['*'], sizes: [size] });
    const handle = handlers[type] as Peekable;
    const asterisks: Handle = (...args) => handle(...args);
    handlers[type] = Object.assign(asterisks, { peek: handle.peek, attention });
  }
}

const root: Handle = (node: Root, _parent, state, info) => {
  onlyAsterisks(state);
  state.unsafe = state.unsafe.filter(pattern => !isNotOurs(pattern));
  return state.containerFlow(node, info);
};

const raw: Handle = (node: { value: string }) => node.value;

const legalHeading: Handle = (node: Heading, _parent, state, info) => {
  const marks = '#'.repeat(node.depth) + ' ' + node.data!.legalHeader!.indent;
  const tracker = state.createTracker(info);
  const exits = [state.enter('headingAtx'), state.enter('phrasing')];
  tracker.move(marks);
  const text = state.containerPhrasing(node, {
    before: marks,
    after: '\n',
    ...tracker.current(),
  });
  exits.forEach(exit => exit());
  return marks + text;
};

const trackedSpan = tag((node: TrackedSpan, _parent, state, info) => {
  const tracker = state.createTracker(info);
  const start = tracker.move(fieldSpanStart(node.span));
  const text = state.containerPhrasing(node as never, {
    before: '>',
    after: '<',
    ...tracker.current(),
  });
  return start + text + FIELD_SPAN_END;
});

const signatureLine = tag((node: SignatureLine) => {
  const { className } = node.data!.hProperties as { className: string[] };
  return `<span class="${className.join(' ')}">${toString(node)}</span>`;
});

const options: Options = {
  emphasis: '*', // Use * for _italic_
  strong: '*', // Use ** for __bold__ (asterisks, not underscores)
  bullet: '-', // Use - for bullets
  fence: '`', // Use ` for code blocks
  fences: true, // Use fenced code blocks
  incrementListMarker: true, // Increment list markers (1. 2. 3.)
  rule: '-', // Use --- for horizontal rules (not ***)
  ruleRepetition: 3, // Use exactly 3 dashes for horizontal rules
  handlers: {
    root,
    raw,
    legalHeading,
    trackedSpan,
    signatureLine,
    spanStart: tag((node: SpanBoundary) => fieldSpanStart(node.span)),
    spanEnd: tag(() => FIELD_SPAN_END),
  } as Options['handlers'],
};

const writer = unified().use(remarkGfm).use(remarkStringify, options).freeze();

/** The nodes that write what the document wrote in the place of a node. */
function written(node: Node): Node[] {
  if (node.type === 'text') return writtenText(node as EscapedText);
  if (node.type === 'link' && (node as LiteralLink).data?.literal) {
    return [{ type: 'raw', value: toString(node) } as Node];
  }
  if (!('children' in node)) return [node];
  const children = (node as Parent).children.flatMap(written) as RootContent[];
  const isIndented = node.type === 'heading' && (node as Heading).data?.legalHeader?.indent;
  const type = isIndented ? 'legalHeading' : node.type;
  return [{ ...node, type, children } as Node];
}

function writtenText(text: EscapedText): Node[] {
  const escapes = text.data?.escapes ?? [];
  if (escapes.length === 0) return [text];
  const limits = [...new Set(escapes)].sort((a, b) => a - b);
  return limits
    .flatMap((at, index): Node[] => [
      sliceText(text, index === 0 ? 0 : limits[index - 1] + 1, at),
      { type: 'raw', value: '\\_' } as Node,
    ])
    .concat(sliceText(text, limits[limits.length - 1] + 1))
    .filter(node => (node as Text).value !== '')
    .map(node => ({ ...node, data: undefined }));
}

/** Writes a tree as Markdown. */
export function stringifyMarkdown(tree: Root): string {
  return writer.stringify(written(tree)[0] as Root);
}
