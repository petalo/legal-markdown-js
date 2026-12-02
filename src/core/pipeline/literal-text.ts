/**
 * Text no step may interpret: the code of the document and its `\{{ }}` escapes.
 *
 * Before any transformation, every punctuation character of a fence, of an
 * inline code span or of an escape is replaced by a private character, one by
 * one. Nothing looks like a template, a clause or a directive any more, and
 * Markdown still sees the same code in the same place. {@link LiteralText.restoreTree}
 * puts the characters back once every plugin has run.
 *
 * Lines are kept, so the source map of the assembled text stays valid.
 *
 * @module core/pipeline/literal-text
 */

import type { Node } from 'mdast';
import { visit } from 'unist-util-visit';
import { scanMarkdown, type CodeSpan } from '../utils/markdown-scan.js';

const PUNCTUATION = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~';

/** `\{{field}}` and `\{{{field}}}`; with two backslashes the first one is the escaped one. */
const ESCAPED_TEMPLATE = /(?<!\\)\\(\{\{\{[^{}]+\}\}\}|\{\{[^{}]+\}\})/g;

const PRIVATE_USE = /[-]/g;

/** A text with its literal parts masked. */
export interface LiteralText {
  /** The text to transform */
  content: string;
  /** Character that is not in the document, for the marks of other steps */
  mark: string;
  /** Puts the masked characters of a string back */
  restore(text: string): string;
  /**
   * Hides every brace of a text that the template must not read, except the tags
   * of the clauses (`{{#name ...}}` and `{{/name ...}}` for the given helper name).
   */
  hideTemplates(text: string, clauseHelper: string): string;
  /** Puts back the braces that {@link hideTemplates} hid */
  showTemplates(text: string): string;
  /** Puts them back in every string of a Markdown tree */
  restoreTree(tree: Node): void;
}

/**
 * Masks the code and the escapes of a text.
 *
 * @param text - The assembled document
 * @param values - What the templates may print, where the private characters must not be
 */
export function maskLiteralText(text: string, values: unknown = {}): LiteralText {
  const characters = privateCharacters(text, values, PUNCTUATION.length + 3);
  const mark = characters[PUNCTUATION.length];
  const [openBrace, closeBrace] = characters.slice(PUNCTUATION.length + 1);
  const toMask = new Map([...PUNCTUATION].map((char, index) => [char, characters[index]]));
  const toOriginal = new Map([...toMask].map(([char, masked]) => [masked, char]));

  const mask = (part: string, kind: CodeSpan['kind'] | 'escape'): string =>
    // In a table `\|` is a pipe, and in the text after a fence `\` and `&` are escapes
    part.replace(kind === 'inline' ? /\\\||[!-/:-@[-`{-~]/g : /[!-/:-@[-`{-~]/g, char =>
      char === '\\|' || (kind === 'info' && (char === '\\' || char === '&'))
        ? char
        : toMask.get(char)!
    );
  const maskEscapes = (part: string): string =>
    part.replace(ESCAPED_TEMPLATE, (_match, template: string) => mask(template, 'escape'));

  const spans = /`|~~~/.test(text) ? scanMarkdown(text).code : [];
  let content = '';
  let position = 0;
  for (const { kind, start, end } of spans) {
    content += maskEscapes(text.slice(position, start)) + mask(text.slice(start, end), kind);
    position = end;
  }
  content += maskEscapes(text.slice(position));

  const masked = new RegExp(`[${characters.slice(0, PUNCTUATION.length).join('')}]`, 'g');
  const restore = (value: string): string =>
    value.replace(masked, char => toOriginal.get(char) ?? char);

  const hidden = new RegExp(`[${openBrace}${closeBrace}]`, 'g');

  return {
    content,
    mark,
    restore,
    hideTemplates: (text, clauseHelper) =>
      text.replace(
        new RegExp(`(\\{\\{[#/]${clauseHelper}[^}]*\\}\\})|[{}]`, 'g'),
        (match, tag?: string) => tag ?? (match === '{' ? openBrace : closeBrace)
      ),
    showTemplates: text => text.replace(hidden, char => (char === openBrace ? '{' : '}')),
    restoreTree: tree =>
      visit(tree, node => {
        const fields = node as unknown as Record<string, unknown>;
        for (const [key, value] of Object.entries(fields)) {
          if (key !== 'type' && typeof value === 'string') fields[key] = restore(value);
        }
      }),
  };
}

/** Private use characters found neither in the text nor in the values. */
function privateCharacters(text: string, values: unknown, count: number): string[] {
  const used = new Set<string>();
  for (const char of text.match(PRIVATE_USE) ?? []) used.add(char);
  collectPrivateCharacters(values, used, new Set());
  const free: string[] = [];
  for (let code = 0xe000; code <= 0xf8ff && free.length < count; code++) {
    const char = String.fromCharCode(code);
    if (!used.has(char)) free.push(char);
  }
  // A document that uses the whole private area: these are in no valid text
  for (let code = 0xfdd0; free.length < count; code++) free.push(String.fromCharCode(code));
  return free;
}

/** Goes through each object once: aliases can repeat one many times. */
function collectPrivateCharacters(value: unknown, used: Set<string>, seen: Set<object>): void {
  if (typeof value === 'string') {
    for (const char of value.match(PRIVATE_USE) ?? []) used.add(char);
  } else if (value !== null && typeof value === 'object' && !seen.has(value)) {
    seen.add(value);
    for (const item of Object.values(value)) collectPrivateCharacters(item, used, seen);
  }
}
