/**
 * How the Markdown of a document is written.
 *
 * @module core/pipeline/markdown-options
 */

import type { Text } from 'mdast';
import type { Handle, Unsafe } from 'mdast-util-to-markdown';
import type { Options } from 'remark-stringify';

/**
 * Unsafe patterns for markdown serialization, excluding underscore patterns.
 *
 * Based on mdast-util-to-markdown@2.1.2 default unsafe patterns, with
 * underscore patterns removed since we use asterisks for emphasis/strong.
 *
 * Why hardcoded instead of imported:
 * - The lib/unsafe.js file is not exported in package.json exports
 * - Dynamic import would fail in ESM environments
 * - These patterns are stable across mdast-util-to-markdown versions
 *
 * According to CommonMark spec 0.31.2, underscores between alphanumeric
 * characters or between other underscores cannot create emphasis (they are
 * both left-flanking AND right-flanking), so they don't need to be escaped.
 *
 * Source: https://github.com/syntax-tree/mdast-util-to-markdown/blob/2.1.2/lib/unsafe.js
 * Last reviewed: 2025-01-02 (mdast-util-to-markdown@2.1.2)
 *
 * Excluded patterns:
 * - {atBreak: true, character: '_'}
 * - {character: '_', inConstruct: 'phrasing', notInConstruct: ['autolink', 'destinationLiteral', ...]}
 */
const unsafeWithoutUnderscores: Array<Unsafe> = [
  { character: '\t', after: '[\\r\\n]', inConstruct: 'phrasing' },
  { character: '\t', before: '[\\r\\n]', inConstruct: 'phrasing' },
  { character: '\t', inConstruct: ['codeFencedLangGraveAccent', 'codeFencedLangTilde'] },
  {
    character: '\r',
    inConstruct: [
      'codeFencedLangGraveAccent',
      'codeFencedLangTilde',
      'codeFencedMetaGraveAccent',
      'codeFencedMetaTilde',
      'destinationLiteral',
      'headingAtx',
    ],
  },
  {
    character: '\n',
    inConstruct: [
      'codeFencedLangGraveAccent',
      'codeFencedLangTilde',
      'codeFencedMetaGraveAccent',
      'codeFencedMetaTilde',
      'destinationLiteral',
      'headingAtx',
    ],
  },
  { character: ' ', after: '[\\r\\n]', inConstruct: 'phrasing' },
  { character: ' ', before: '[\\r\\n]', inConstruct: 'phrasing' },
  { character: ' ', inConstruct: ['codeFencedLangGraveAccent', 'codeFencedLangTilde'] },
  {
    character: '!',
    after: '\\[',
    inConstruct: 'phrasing',
    notInConstruct: [
      'autolink',
      'destinationLiteral',
      'destinationRaw',
      'reference',
      'titleQuote',
      'titleApostrophe',
    ],
  },
  { character: '"', inConstruct: 'titleQuote' },
  { atBreak: true, character: '#' },
  { character: '#', inConstruct: 'headingAtx', after: '(?:[\r\n]|$)' },
  { character: '&', after: '[#A-Za-z]', inConstruct: 'phrasing' },
  { character: "'", inConstruct: 'titleApostrophe' },
  { character: '(', inConstruct: 'destinationRaw' },
  {
    before: '\\]',
    character: '(',
    inConstruct: 'phrasing',
    notInConstruct: [
      'autolink',
      'destinationLiteral',
      'destinationRaw',
      'reference',
      'titleQuote',
      'titleApostrophe',
    ],
  },
  { atBreak: true, before: '\\d+', character: ')' },
  { character: ')', inConstruct: 'destinationRaw' },
  { atBreak: true, character: '*', after: '(?:[ \t\r\n*])' },
  {
    character: '*',
    inConstruct: 'phrasing',
    notInConstruct: [
      'autolink',
      'destinationLiteral',
      'destinationRaw',
      'reference',
      'titleQuote',
      'titleApostrophe',
    ],
  },
  { atBreak: true, character: '+', after: '(?:[ \t\r\n])' },
  { atBreak: true, character: '-', after: '(?:[ \t\r\n-])' },
  { atBreak: true, before: '\\d+', character: '.', after: '(?:[ \t\r\n]|$)' },
  { atBreak: true, character: '<', after: '[!/?A-Za-z]' },
  {
    character: '<',
    after: '[!/?A-Za-z]',
    inConstruct: 'phrasing',
    notInConstruct: [
      'autolink',
      'destinationLiteral',
      'destinationRaw',
      'reference',
      'titleQuote',
      'titleApostrophe',
    ],
  },
  { character: '<', inConstruct: 'destinationLiteral' },
  { atBreak: true, character: '=' },
  { atBreak: true, character: '>' },
  { character: '>', inConstruct: 'destinationLiteral' },
  { atBreak: true, character: '[' },
  {
    character: '[',
    inConstruct: 'phrasing',
    notInConstruct: [
      'autolink',
      'destinationLiteral',
      'destinationRaw',
      'reference',
      'titleQuote',
      'titleApostrophe',
    ],
  },
  { character: '[', inConstruct: ['label', 'reference'] },
  { character: '\\', after: '[\\r\\n]', inConstruct: 'phrasing' },
  { character: ']', inConstruct: ['label', 'reference'] },
  // NOTE: Underscore patterns are intentionally excluded here
  // Original patterns were:
  // {atBreak: true, character: '_'},
  // {character: '_', inConstruct: 'phrasing', notInConstruct: fullPhrasingSpans},
  { atBreak: true, character: '`' },
  { character: '`', inConstruct: ['codeFencedLangGraveAccent', 'codeFencedMetaGraveAccent'] },
  {
    character: '`',
    inConstruct: 'phrasing',
    notInConstruct: [
      'autolink',
      'destinationLiteral',
      'destinationRaw',
      'reference',
      'titleQuote',
      'titleApostrophe',
    ],
  },
  { atBreak: true, character: '~' },
];

/** Type of the nodes that `remarkValues` writes for the tags of a tracking span. */
export const SPAN_TAG = 'valueSpanTag';

const spanTag: Handle & { peek?: () => string } = (node: { value: string }) => node.value;
spanTag.peek = () => '<';

/** A text with values in it: where their underscores that must stay literal are. */
export interface ValueText extends Text {
  data?: Text['data'] & { literalUnderscores?: number[] };
}

/**
 * Options of `remark-stringify`.
 *
 * @param mark - Character found neither in the document nor in its values
 */
export function markdownOptions(mark: string): Options {
  // `unsafe` adds to the patterns of mdast-util-to-markdown, which escape every
  // underscore, so the escapes are removed here. The document writes emphasis with
  // asterisks and its underscores are text, but the ones of a value that would open
  // or close emphasis stay escaped.
  const text: Handle = (node: ValueText, _parent, state, info) => {
    const literal = node.data?.literalUnderscores ?? [];
    const chars = node.value.split('');
    for (const position of literal) chars[position] = mark;
    return (
      state
        .safe(chars.join(''), info)
        .replaceAll('\\_', '_')
        // Not a mention: an address in prose is plain text
        .replaceAll('\\@', '@')
        .replaceAll(mark, '\\_')
    );
  };

  return {
    emphasis: '*', // Use * for _italic_
    strong: '*', // Use ** for __bold__ (asterisks, not underscores)
    bullet: '-', // Use - for bullets
    fence: '`', // Use ` for code blocks
    fences: true, // Use fenced code blocks
    incrementListMarker: true, // Increment list markers (1. 2. 3.)
    rule: '-', // Use --- for horizontal rules (not ***)
    ruleRepetition: 3, // Use exactly 3 dashes for horizontal rules
    unsafe: unsafeWithoutUnderscores, // Filtered unsafe patterns (no underscore rules)
    handlers: { text, [SPAN_TAG]: spanTag } as Options['handlers'],
  };
}
