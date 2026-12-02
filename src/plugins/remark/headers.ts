/**
 * Remark plugins that number the legal headers.
 *
 * `remarkHeaderNumbers` computes the numbering of every header, the only one that a
 * document has, and leaves it in `data.legalHeader.prefix` (see {@link LegalHeader}):
 * what cites a header reads it from there. `remarkHeaders` writes it before the title.
 *
 * A `l.` is a request for a number, so every legal header takes one, whatever its
 * title says and whatever the output is. Any other heading takes none.
 *
 * The format of a level is its `level-1`, `level-one` or `level_one` in the
 * frontmatter, `%n.` by default, where:
 *
 * - `%n` and `%o` are the number of the header; `%a` and `%c`, a lowercase letter;
 *   `%A`, an uppercase one; `%r` and `%R`, a Roman numeral;
 * - tokens of those written together are consecutive levels, the last one that of
 *   the header: `%n%a%r` in level 5 is the number of level 3, the letter of level 4
 *   and the Roman numeral of level 5;
 * - `%l1` to `%l9` are the number of that level; `%s`, `%t`, `%f` and `%i`, the one of
 *   1, 2, 3 and 4 levels above, and stay as written when there is no such level;
 * - `%02n` and `%02l1` have leading zeros.
 *
 * @module plugins/remark/headers
 */

import type { Paragraph, PhrasingContent, Root } from 'mdast';
import type { Plugin } from 'unified';
import { visit } from 'unist-util-visit';
import { DEFAULT_HEADER_PATTERNS } from '../../constants/headers.js';
import type { YamlValue } from '../../types.js';
import { getAlphaLabel, getRomanNumeral } from '../../utils/number-utilities.js';
import {
  appendText,
  isLegalHeader,
  sliceText,
  trimTexts,
  type EscapedText,
  type LegalHeaderNode,
} from './nodes.js';

/** Options of {@link remarkHeaderNumbers}. */
export interface HeaderNumbersOptions {
  /** The formats of the levels are here */
  metadata: Record<string, YamlValue>;

  /** A header does not restart the numbering of the levels below it */
  noReset?: boolean;

  /** The Markdown headings have no blanks for their level */
  noIndent?: boolean;
}

const LEVEL_WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

/** The numbers of the levels 1 to 9. */
type Counters = number[];

/** Computes the numbering of the legal headers. */
export const remarkHeaderNumbers: Plugin<[HeaderNumbersOptions], Root> = ({
  metadata,
  noReset = false,
  noIndent = false,
}) => {
  return tree => {
    const counters: Counters = LEVEL_WORDS.map(() => 0);
    visit(tree, isLegalHeader, (node: LegalHeaderNode) => {
      const header = node.data.legalHeader;
      advance(counters, header.level, noReset);
      const numbering = `${formatNumber(formatOf(header.level, metadata), header.level, counters)} `;
      const text = numbering.trimStart();
      header.prefix = text.trimEnd();
      header.gap = text.slice(header.prefix.length);
      if (node.type !== 'heading') return;
      const blanks = numbering.length - text.length;
      header.indent = ' '.repeat(blanks + (noIndent ? 0 : 2 * (header.level - 1)));
    });
  };
};

/** Writes the numbering of the legal headers before their titles. */
export const remarkHeaders: Plugin<[], Root> = () => tree => {
  visit(tree, isLegalHeader, (node: LegalHeaderNode) => {
    const title = withoutKey(node.children);
    const { prefix, gap = ' ' } = node.data.legalHeader;
    const text: EscapedText = { type: 'text', value: prefix && prefix + gap };
    if (title[0]?.type === 'text') appendText(text, title.shift() as EscapedText);
    (node as Paragraph).children = text.value ? [text, ...title] : title;
  });
};

/** A title without the `|key|` at its end, unless it is the whole title. */
function withoutKey(title: PhrasingContent[]): PhrasingContent[] {
  const last = title[title.length - 1];
  const key = last?.type === 'text' ? /\s*\|[\w.-]+\|\s*$/.exec(last.value) : null;
  if (!key || (title.length === 1 && key.index === 0)) return [...title];
  return trimTexts([...title.slice(0, -1), sliceText(last as EscapedText, 0, key.index)]);
}

/** Counts a header, and restarts the levels below it. */
export function advance(counters: Counters, level: number, noReset: boolean): void {
  counters[level - 1]++;
  if (!noReset) counters.fill(0, level);
}

/** The format of a level. */
export function formatOf(level: number, metadata: Record<string, YamlValue>): string {
  const word = LEVEL_WORDS[level - 1];
  const key = [`level-${level}`, `level-${word}`, `level_${word}`].find(name => name in metadata);
  const format = key === undefined ? undefined : metadata[key];
  if (typeof format === 'string') return format.replace(/\s*\n\s*/g, ' ');
  return DEFAULT_HEADER_PATTERNS[`level-${level}` as keyof typeof DEFAULT_HEADER_PATTERNS];
}

/** Widest zero padding of a number; the format comes from the document. */
const MAX_PADDING = 20;

/** Tokens written together, or the one of a level. */
const TOKENS = /(?:%0\d+n|%[nocaArR])+|%0\d+l[1-9]|%l[1-9]|%[stfi]/g;
const TOKEN = /%(?:0(\d+))?([a-zA-Z])/g;

/** How many levels above is the one of each token. */
const ABOVE: Record<string, number> = { s: 1, t: 2, f: 3, i: 4 };

/** Puts the numbers in the format of a level. */
export function formatNumber(format: string, level: number, counters: Counters): string {
  return format.replace(TOKENS, tokens => {
    const absolute = /^%(?:0(\d+))?l(\d)$/.exec(tokens);
    if (absolute) return pad(counters[Number(absolute[2]) - 1], absolute[1]);
    const above = ABOVE[tokens[1]];
    if (above) return level > above ? String(counters[level - above - 1]) : tokens;

    const parts = [...tokens.matchAll(TOKEN)];
    return parts
      .map(([, digits, kind], index) => {
        const levelOfPart = level - (parts.length - 1 - index);
        return print(kind, counters[(levelOfPart < 1 ? level : levelOfPart) - 1], digits);
      })
      .join('');
  });
}

function print(kind: string, number: number, digits?: string): string {
  // A level that the document has skipped
  if (number === 0) return '0';
  if (kind === 'a' || kind === 'c') return getAlphaLabel(number);
  if (kind === 'A') return getAlphaLabel(number).toUpperCase();
  if (kind === 'r' || kind === 'R') return getRomanNumeral(number, kind === 'r');
  return pad(number, digits);
}

function pad(number: number, digits = '0'): string {
  return String(number).padStart(Math.min(Number(digits), MAX_PADDING), '0');
}
