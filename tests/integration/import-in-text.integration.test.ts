/**
 * @fileoverview T68: an `@import` that is not a directive is text, with a warning
 * that says where it is.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { processLegalMarkdown } from '../../src/index';
import { runCli } from '../unit/cli/helpers/run-cli-in-process.js';

let dir: string;
const write = (name: string, text: string) => fs.writeFileSync(path.join(dir, name), text);
beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lm-import-text-')));
  write('x.md', 'Imported.\n');
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const process = (text: string, options = {}) =>
  processLegalMarkdown(text, { basePath: dir, ...options });
const line = (n: number, text = '@import x.md', file = 'document') =>
  `${file}:${n}: "${text}" is not alone on its line: it is text, and nothing is imported`;

describe('a directive that is not alone', () => {
  it.each([
    ['a sentence', 'See @import x.md here.'],
    ['the end of a sentence', 'See @import x.md.'],
    ['parentheses', 'See (@import x.md) here.'],
    ['a list', '- @import x.md'],
    ['a quote', '> @import x.md'],
    ['a table', '| a |\n| --- |\n| @import x.md |', 3],
    ['a clause', '[@import x.md]{on}'],
    ['a block', '{{#if on}}@import x.md{{/if}}'],
    ['a line with code', '`code` and @import x.md'],
    ['HTML', '<b>@import x.md</b>'],
    ['the second line of a paragraph', 'One\ntwo @import x.md', 2],
  ])('%s: text, with a warning', async (_name, text, at = 1) => {
    const { content, warnings, unresolvedFields } = await process(`---\non: true\n---\n${text}\n`);
    expect(content).toContain('@import x.md');
    expect(content).not.toContain('Imported');
    expect(warnings).toEqual([line(3 + (at as number))]);
    expect(unresolvedFields).toEqual([]);
  });

  it.each([
    ['See @import "my file.md" here', '@import "my file.md"'],
    ['See @import a/b here', '@import a/b'],
    ['See @import ../a.md#Fees, here', '@import ../a.md#Fees'],
    ['See @import "x.md"#Fees, here', '@import "x.md"#Fees'],
  ])('%s', async (text, directive) => {
    expect((await process(text)).warnings).toEqual([line(1, directive)]);
  });

  it('there is one warning for each place', async () => {
    const { warnings } = await process('a @import x.md b @import y.md\n\nc @import x.md');
    expect(warnings).toEqual([line(1), line(1, '@import y.md'), line(3)]);
    expect((await process('a @import x.md b @import x.md')).warnings).toHaveLength(2);
  });

  it('in an imported file, once, with its file and line', async () => {
    write('p.md', '---\nz: 1\n---\n\nSee @import x.md here.\n');
    const { warnings } = await process('@import p.md\n\n@import p.md\n');
    expect(warnings).toEqual([line(5, '@import x.md', 'p.md')]);
  });

  it.each([
    ['inline code', 'See `@import x.md` here'],
    ['a fence', '```\nSee @import x.md\n```'],
    ['indented code', 'a\n\n    see @import x.md'],
    ['a comment', 'a <!-- see @import x.md --> b'],
    ['a template comment', 'a {{! see @import x.md }} b'],
    ['a style', '<style>\na { } @import x.css;\n</style>'],
    ['escaped', 'See \\@import x.md here'],
    ['another word', 'See @importante x.md and @imports x.md'],
    ['an address', 'me@import x.md and a@import.com'],
    ['prose', 'The @import directive and @import is. An @import, too.'],
    ['nothing after it', 'See @import'],
    ['a directive', '@import x.md'],
  ])('%s: no warning', async (_name, text) => {
    expect((await process(text)).warnings).toEqual([]);
  });

  it('without imports there is nothing to warn about', async () => {
    expect((await process('See @import x.md', { noImports: true })).warnings).toEqual([]);
  });

  it.each([[[]], [['--html']]])(
    'the CLI says it on stderr, and --strict passes (%s)',
    async flags => {
      write('doc.md', 'See @import x.md here.\n');
      const { exitCode, stderr } = await runCli(['doc.md', '--strict', ...flags], { dir });
      expect(exitCode).toBe(0);
      expect(stderr.split('\n').filter(l => l.includes('[WARN]'))).toEqual([
        `[WARN] ${line(1, '@import x.md', 'doc.md')}`,
      ]);
    }
  );
});
