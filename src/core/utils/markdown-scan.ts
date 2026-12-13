/**
 * Where the code of a Markdown text is, according to the Markdown parser.
 *
 * @module core/utils/markdown-scan
 */

import type { Root } from 'mdast';
import type { Extension } from 'mdast-util-from-markdown';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified, type Processor } from 'unified';

/** A stretch of code, without its delimiters and without the marks of its container. */
export interface CodeSpan {
  /** `info` is the text after the opening fence */
  kind: 'fence' | 'info' | 'inline';
  start: number;
  end: number;
}

/** Result of {@link scanMarkdown}. */
export interface MarkdownScan {
  /** Only for the types and positions of the nodes: the code ones have no value */
  tree: Root;
  /** Code of the fences (line by line) and of the inline spans, in order */
  code: CodeSpan[];
}

/** Parses a text and records where the code of its fences and inline spans is. */
export function scanMarkdown(text: string): MarkdownScan {
  const code: CodeSpan[] = [];
  const recorder: Extension = { enter: {}, exit: {} };
  const record = (token: string, kind: CodeSpan['kind']): void => {
    recorder.enter![token as 'data'] = function ({ type, start, end }) {
      // Indented code has the same kind of token; here only the fences count
      const isFence = this.tokenStack.at(-1)?.[0].type === 'codeFenced';
      if (type !== 'codeFlowValue' || isFence) {
        code.push({ kind, start: start.offset, end: end.offset });
      }
      // The text after a fence has tokens of its own
      if (kind === 'info') this.buffer();
    };
    recorder.exit![token as 'data'] = function () {
      if (kind === 'info') this.resume();
    };
  };
  record('codeFlowValue', 'fence');
  record('codeFencedFenceInfo', 'info');
  record('codeFencedFenceMeta', 'info');
  record('codeTextData', 'inline');

  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(function (this: Processor) {
      const data = this.data();
      data.fromMarkdownExtensions = [...(data.fromMarkdownExtensions ?? []), recorder];
    });
  return { tree: processor.parse(text), code };
}
