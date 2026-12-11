/**
 * How the Markdown of a document is read.
 *
 * GitHub Flavored Markdown, where:
 *
 * - a long run of underscores is a line to sign on, and never emphasis;
 * - an e-mail address or a URL in prose is a link that keeps the way it was written;
 * - the text remembers which of its underscores were escaped.
 *
 * @module core/pipeline/markdown-syntax
 */

import type { Parent, Root } from 'mdast';
import type { CompileContext, Extension as FromMarkdown, Token } from 'mdast-util-from-markdown';
import type { Code, Construct, Effects, State } from 'micromark-util-types';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified, type Processor } from 'unified';
import { visit, SKIP } from 'unist-util-visit';
import {
  appendText,
  escapesOf,
  type EscapedText,
  type LiteralLink,
} from '../../plugins/remark/nodes.js';

/** How many underscores make a line to sign on. */
export const SIGNATURE_LENGTH = 10;

const UNDERSCORE = 95;

const signatureRun: Construct = {
  name: 'signatureRun',
  tokenize(effects: Effects, ok: State, nok: State): State {
    let size = 0;
    return code => {
      effects.enter('data');
      return run(code);
    };

    function run(code: Code): State | undefined {
      if (code === UNDERSCORE) {
        size++;
        effects.consume(code);
        return run;
      }
      if (size < SIGNATURE_LENGTH) return nok(code);
      effects.exit('data');
      return ok(code);
    }
  },
};

const fromMarkdown: FromMarkdown = {
  enter: {
    literalAutolink(this: CompileContext, token: Token) {
      const link: LiteralLink = { type: 'link', url: '', children: [], data: { literal: true } };
      this.enter(link, token);
    },
  },
  exit: {
    characterEscapeValue(this: CompileContext, token: Token) {
      const text = this.stack[this.stack.length - 1] as EscapedText;
      if (text.type === 'text' && this.sliceSerialize(token) === '_') {
        escapesOf(text).push(text.value.length);
      }
      this.config.exit.data.call(this, token);
    },
  },
  transforms: [plainPieces],
};

/** The end of a word, or a value that is printed there: the address is a piece of something else. */
const JOINED_BEFORE = /[\p{L}\p{N}\p{Co}_.+-]$/u;

/** Whether an address is inside braces, or is a piece of a longer text. */
function isPiece(before: string): boolean {
  return JOINED_BEFORE.test(before) || before.lastIndexOf('{') > before.lastIndexOf('}');
}

/** Turns what only looks like an e-mail address back into text. */
function plainPieces(tree: Root): void {
  visit(tree, 'link', (node: LiteralLink, index, parent) => {
    if (!node.data?.literal || !node.url.startsWith('mailto:')) return;
    const previous = parent!.children[index! - 1];
    if (previous?.type !== 'text' || !isPiece(previous.value)) return;
    parent!.children.splice(index!, 1, ...node.children);
    joinTexts(parent!, index!);
    return [SKIP, Math.max(index! - 1, 0)];
  });
}

/** Joins a text to the ones next to it. */
function joinTexts(parent: Parent, index: number): void {
  for (const at of [index + 1, index]) {
    const [text, next] = [parent.children[at - 1], parent.children[at]];
    if (text?.type !== 'text' || next?.type !== 'text') continue;
    appendText(text, next);
    if (text.position && next.position) text.position.end = next.position.end;
    parent.children.splice(at, 1);
  }
}

/** Adds the syntax to a processor. */
export function legalMarkdownSyntax(this: Processor): void {
  const data = this.data();
  remarkGfm.call(this);
  // The transforms of GFM look for more addresses in the text that is already read
  const extensions = (data.fromMarkdownExtensions ?? []).flat() as FromMarkdown[];
  data.fromMarkdownExtensions = [
    ...extensions.map(extension => ({ ...extension, transforms: undefined })),
    fromMarkdown,
  ];
  data.micromarkExtensions = [
    ...(data.micromarkExtensions ?? []),
    { text: { [UNDERSCORE]: signatureRun } },
  ];
}

const parser = unified().use(remarkParse).use(legalMarkdownSyntax).freeze();

/** Reads plain Markdown: no template, clause or directive of Legal Markdown. */
export function parseMarkdown(text: string): Root {
  return parser.runSync(parser.parse(text)) as Root;
}
