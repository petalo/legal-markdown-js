/**
 * @fileoverview Frontmatter parser (F7: C5, C32, C70, U3, P5; F18: C6) through
 * `processLegalMarkdown` and the CLI.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { YamlParsingError } from '../../src/errors/index.js';
import { CalendarDate, generateHtml, processLegalMarkdown } from '../../src/index.js';
import { runCli } from '../unit/cli/helpers/run-cli-in-process.js';

let dir: string;
const write = (name: string, content: string) => fs.writeFileSync(path.join(dir, name), content);
const run = (args: string[], stdin?: string) => runCli(args, { dir, stdin });

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-frontmatter-'));
});

afterEach(() => {
  vi.useRealTimers();
  fs.rmSync(dir, { recursive: true, force: true });
});

const yamlError = async (content: string, basePath = '.') => {
  const error = await processLegalMarkdown(content, { basePath }).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(YamlParsingError);
  return error as YamlParsingError;
};

describe('where frontmatter starts and ends (F7, C5, C70)', () => {
  it.each([
    [
      'opens with a horizontal rule',
      '---\n\nIntro paragraph, important text.\n\n---\n\nBody after second rule.\n',
      ['Intro paragraph, important text.', 'Body after second rule.'],
    ],
    [
      'opens with a horizontal rule, after the frontmatter',
      '---\ntitle: T\n---\n\n---\n\nFirst part.\n\n---\n\nSecond part of {{title}}.\n',
      ['First part.', 'Second part of T.'],
    ],
    [
      'opens with a rule that is a fence pair, after the frontmatter',
      '---\ntitle: T\n---\n\n---\nFirst: part\n---\n\nSecond part of {{title}}.\n',
      ['First: part', 'Second part of T.'],
    ],
    [
      'has an inline --- in a YAML value',
      '---\ntitle: Part A --- Part B\n---\n\nBody of {{title}}.\n',
      ['Body of Part A --- Part B.'],
    ],
    [
      'has a rule with no frontmatter',
      'First part.\n\n---\n\nkey: value\n\n---\n\nLast part.\n',
      ['First part.', 'key: value', 'Last part.'],
    ],
    ['has a single rule at the start', '---\n\nOnly part.\n', ['Only part.']],
  ])('keeps every line of a body that %s', async (_name, content, texts) => {
    write('in.md', content);
    const library = await processLegalMarkdown(content);
    const html = await generateHtml(content);
    const cliMarkdown = await run(['in.md', '--stdout']);
    const cliHtml = await run(['in.md', '--html', '--stdout']);

    for (const text of texts) {
      expect(library.content).toContain(text);
      expect(cliMarkdown.stdout).toContain(text);
    }
    for (const output of [html, cliHtml.stdout]) {
      const plain = output.replace(/<[^>]+>/g, '');
      for (const text of texts) expect(plain).toContain(text);
    }
  });

  it.each([
    ['a BOM', '﻿---\nname: Acme\n---\nHello {{name}}.\n'],
    ['CRLF line endings', '---\r\nname: Acme\r\n---\r\nHello {{name}}.\r\n'],
    ['spaces after the fences', '---  \nname: Acme\n--- \nHello {{name}}.\n'],
    ['one blank line inside', '---\n\nname: Acme\n---\nHello {{name}}.\n'],
  ])('reads the frontmatter with %s', async (_name, content) => {
    const result = await processLegalMarkdown(content);

    expect(result.metadata).toMatchObject({ name: 'Acme' });
    expect(result.content.trim()).toBe('Hello Acme.');
  });

  it('reads a BOM file through the CLI, and --headers adds no second block', async () => {
    write('bom.md', '﻿---\nname: Acme\n---\n\nHello {{name}}.\n');

    expect((await run(['bom.md', '--stdout'])).stdout.trim()).toBe('Hello Acme.');

    const { stdout } = await run(
      ['--stdin', '--headers', '--stdout'],
      fs.readFileSync(path.join(dir, 'bom.md'), 'utf8')
    );
    expect(stdout.match(/^\uFEFF?---$/gm)).toHaveLength(2);
    expect(stdout).toContain('name: Acme');
  });

  it('drops the BOM of a document with no frontmatter', async () => {
    expect((await processLegalMarkdown('﻿Hello.\n')).content).toBe('Hello.\n');
  });

  it('accepts empty frontmatter and frontmatter with only comments', async () => {
    expect((await processLegalMarkdown('---\n---\nBody.\n')).content.trim()).toBe('Body.');
    expect((await processLegalMarkdown('---\n# note\n---\nBody.\n')).content.trim()).toBe('Body.');
  });
});

describe('invalid YAML is fatal (F7, U3, P5, C32)', () => {
  const U3 = '---\ntitle: "unterminated\n---\n\nl. A {{title}}\n';

  it.each([
    ['Markdown', ['--stdout']],
    ['HTML', ['--html', '--stdout']],
    ['an output file', ['out.md']],
    ['--headers', ['--headers', '--stdout']],
    ['--yaml', ['--yaml', '--stdout']],
  ])('exits 5, names the line and writes nothing (%s)', async (_name, args) => {
    write('bad.md', U3);
    const result = await run(['bad.md', ...args]);

    expect(result.exitCode).toBe(5);
    expect(result.stdout).toBe('');
    expect(result.stderr).toMatch(
      /^\[error\] YAML_PARSING_ERROR: Invalid YAML Front Matter in "bad\.md" at line 2: unexpected end/
    );
    expect(fs.readdirSync(dir)).toEqual(['bad.md']);
  });

  it('exits 5 from --stdin', async () => {
    expect((await run(['--stdin', '--stdout'], U3)).exitCode).toBe(5);
  });

  it.each([
    ['a bad third line', '---\na: 1\nb: [x\n---\nBody', 3],
    ['CRLF line endings', '---\r\na: 1\r\nb: "x\r\n---\r\nBody', 3],
    ['leading blank line and BOM', '﻿---\n\na: 1\nb: c: d\n---\nBody', 4],
    ['a scalar', '---\njust some prose\n---\nBody', 2],
    ['a list', '---\n- one\n- two\n---\nBody', 2],
    ['a duplicated key', '---\na: 1\na: 2\n---\nBody', 3],
    ['unquoted text after @today', '---\na: 1\nb: @today and more\n---\nBody', 3],
    ['unquoted @today arithmetic', '---\na: 1\nb: @today+30\n---\nBody', 3],
  ])('reports the line of the document: %s', async (_name, content, line) => {
    const error = await yamlError(content);

    expect(error.code).toBe('YAML_PARSING_ERROR');
    expect(error.context).toMatchObject({ line });
    expect(error.message).toContain(`at line ${line}: `);
  });

  it('names the imported file', async () => {
    write('part.md', '---\na: [x\n---\nPart.\n');
    const error = await yamlError('@import part.md\n', dir);

    expect(error.message).toMatch(/in ".*part\.md" at line 2: /);
  });

  it('rejects frontmatter that contains itself', async () => {
    await yamlError('---\na: &a [*a]\n---\nBody');
  });
});

describe('fences padded with blank lines', () => {
  const padded = (text: string) => `---\n\n${text}\n\n---\n\nBody.\n`;
  const SECRET = padded('internal_note: SECRET');
  const message =
    'there is a blank line next to both "---" lines; remove those blank lines ' +
    'if this is front matter, or use "***" if they are thematic breaks';

  /** Text of every file under the test directory except the sources. */
  const written = () =>
    (fs.readdirSync(dir, { recursive: true }) as string[])
      .filter(name => !['in.md', 'part.md'].includes(name))
      .filter(name => fs.statSync(path.join(dir, name)).isFile());

  it.each([
    ['Markdown', ['--stdout']],
    ['HTML', ['--html', '--stdout']],
    ['an output file', ['out.md']],
    ['HTML and DOCX files', ['out', '--html', '--docx']],
    ['--to-markdown', ['--to-markdown']],
    ['--headers', ['--headers', '--stdout']],
    ['--headers to a file', ['out.md', '--headers']],
    ['--yaml', ['--yaml', '--stdout']],
    ['--export-json', ['out.md', '--export-json']],
    ['no processing', ['--no-headers', '--no-references', '--no-mixins', '--stdout']],
  ])('a mapping exits 5 and reaches neither stdout nor a file (%s)', async (_name, args) => {
    write('in.md', SECRET);
    const result = await run(['in.md', ...args]);

    expect(result.exitCode).toBe(5);
    expect(result.stdout).toBe('');
    expect(result.stderr.trim()).toBe(
      `[error] YAML_PARSING_ERROR: Invalid YAML Front Matter in "in.md" at line 3: ${message}`
    );
    expect(written()).toEqual([]);
  });

  it.each([[[]], [['--headers']]])('also from --stdin %s', async extra => {
    const result = await run(['--stdin', '--stdout', ...extra], SECRET);

    expect(result.exitCode).toBe(5);
    expect(result.stdout).toBe('');
    expect(result.stderr).not.toContain('SECRET');
  });

  it.each([[[]], [['--disable-frontmatter-merge']], [['--html']]])(
    'also in an import, naming it %s',
    async extra => {
      write('part.md', SECRET);
      write('in.md', '@import part.md\n');
      const result = await run(['in.md', '--stdout', ...extra]);

      expect(result.exitCode).toBe(5);
      expect(result.stdout).toBe('');
      expect(result.stderr).toMatch(/Front Matter in ".*part\.md" at line 3: there is a blank/);
      expect(result.stderr).not.toContain('SECRET');
    }
  );

  it('never prints the frontmatter of an import that is not merged', async () => {
    write('part.md', '---\ninternal_note: SECRET\n---\n\nPart.\n');
    write('in.md', '@import part.md\n');
    const { stdout } = await run(['in.md', '--stdout', '--disable-frontmatter-merge']);

    expect(stdout).toContain('Part.');
    expect(stdout).not.toContain('SECRET');
  });

  it.each([
    ['the sentence of C5(a)', 'Intro paragraph: important text.', 3],
    ['an unclosed value', 'title: [unclosed', 3],
    ['an unclosed value after a comment', '# meta\n\ntitle: "x', 3],
    ['a broken second key', 'internal note: a: b\ntitle: [x', 3],
    ['a first key with spaces', 'internal note: a: b', 3],
    ['a stray line before the keys', 'oops\ninternal_note: SECRET', 3],
    ['tabs', 'a:\n\tb: 1', 3],
    ['an unclosed flow mapping', '{ title: x', 3],
    ['a flow mapping', '{ title: x }', 3],
    ['unquoted @today', 'date: @today', 3],
    ['a quoted key', '"title": [x', 3],
    ['several blank lines', '\n\ntitle: x', 5],
    ['a BOM-less CRLF block', 'a: 1\r\nb: [x', 3],
  ])('rejects %s', async (_name, text, line) => {
    const error = await yamlError(padded(text));

    expect(error.message).toContain(`at line ${line}: ${message}`);
  });

  it('rejects a block with a BOM and CRLF line endings', async () => {
    const error = await yamlError('\uFEFF' + SECRET.replace(/\n/g, '\r\n'));

    expect(error.message).toContain('at line 3: ');
  });

  it.each([
    ['a paragraph', 'Intro paragraph, important text.'],
    ['several paragraphs', 'First one.\n\nSecond one.'],
    ['a list', '- one\n- two'],
    ['a heading', '## Recitals'],
    ['a template field', '{{party}}'],
    ['a sentence with a URL and a time', 'See https://example.com at 10:30 today.'],
    ['bold text', '**Parties** agree.'],
    ['fenced code that shows YAML', 'Example.\n\n```yaml\ntitle: x\n```'],
    ['an invalid-YAML sentence', 'The "parties" agree, [as of today.'],
  ])('keeps %s as body', async (_name, text) => {
    const { content } = await processLegalMarkdown(padded(text));
    const words = text
      .replace(/[\[\]*#`_{}-]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

    for (const word of words) expect(content).toContain(word);
    expect(content).toContain('Body.');
  });
});

describe('--headers keeps the block that splitFrontMatter finds', () => {
  it.each([
    ['a BOM', '\uFEFF---\nname: Acme # kept\n---\n\nBody.\n'],
    ['spaces after the fences', '---  \nname: Acme # kept\n--- \n\nBody.\n'],
    ['an inline ---', '---\nname: "A --- B" # kept\n---\n\nBody.\n'],
    ['CRLF', '---\r\nname: Acme # kept\r\n---\r\n\r\nBody.\r\n'],
  ])('with %s', async (_name, content) => {
    const { stdout } = await run(['--stdin', '--headers', '--stdout'], content);
    const line = /name: .*# kept\r?\n/.exec(content)![0];

    expect(stdout).toContain(line);
    expect(stdout.match(/^\uFEFF?---\s*$/gm)).toHaveLength(2);
    expect(stdout.startsWith('\uFEFF')).toBe(content.startsWith('\uFEFF'));
    expect(stdout).toMatch(/---\r?\n\r?\nBody\.\r?\n/);
  });

  it('adds a block to a body that opens with a rule, without losing it', async () => {
    const body = '---\n\nIntro, text.\n\n---\n\nBody.\n';
    const { stdout } = await run(['--stdin', '--headers', '--stdout'], body);

    expect(stdout).toContain(body.trimEnd());
    expect(stdout.startsWith('---\n# Structured Headers\n')).toBe(true);
  });
});

describe('@today in frontmatter (F18, C6)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 2, 4, 12) });
  });

  const metadata = async (yaml: string) =>
    (await processLegalMarkdown(`---\n${yaml}\n---\nBody`)).metadata;

  it.each(['@today', '"@today"', "'@today'"])('prints the ISO date for date: %s', async value => {
    const result = await processLegalMarkdown(
      `---\nparty: Acme\ndate: ${value}\nemail: bob@today.com\n---\n\nHello {{party}} on {{date}}`
    );

    expect(result.content.trim()).toBe('Hello Acme on 2026-03-04');
    expect(result.metadata).toMatchObject({ email: 'bob@today.com' });
  });

  it.each(['@today[long]', '"@today[long]"', "'@today[legal]'"])(
    'recognises a format: %s',
    async value => {
      expect(await metadata(`date: ${value}`)).toMatchObject({
        date: expect.toSatisfy(value => String(value) === 'March 4, 2026'),
      });
    }
  );

  it('recognises it nested, in lists, in flow collections and before a comment', async () => {
    const date = new CalendarDate(2026, 3, 4);
    expect(
      await metadata(
        [
          'a:',
          '  b: @today',
          'c:',
          '  - @today # signature',
          '  - "@today"',
          'd: [@today, @today[MMMM D, YYYY], x]',
          'e: {f: @today}',
          'g: @today\t',
        ].join('\n')
      )
    ).toMatchObject({
      a: { b: date },
      c: [date, date],
      d: [date, expect.toSatisfy(value => String(value) === 'March 4, 2026'), 'x'],
      e: { f: date },
      g: date,
    });
  });

  it('is plain text anywhere but as a full value', async () => {
    expect(
      await metadata(
        [
          'email: bob@today.com',
          'sentence: as of @today',
          'quoted: "as of @today, or later"',
          'list: "[@today, x]"',
          'arithmetic: "@today+30"',
          'handle: "@todayish"',
          'block: |',
          '  first @today',
          '  - @today # kept',
          '"a, @today, key": 1',
          'after: x',
          '# a comment about @today',
        ].join('\n')
      )
    ).toMatchObject({
      email: 'bob@today.com',
      sentence: 'as of @today',
      quoted: 'as of @today, or later',
      list: '[@today, x]',
      arithmetic: '@today+30',
      handle: '@todayish',
      block: 'first @today\n- @today # kept\n',
      'a, @today, key': 1,
      after: 'x',
    });
  });

  it('keeps private-use characters of the document', async () => {
    expect(await metadata('icon: "0"\ndate: @today')).toMatchObject({
      icon: '0',
      date: new CalendarDate(2026, 3, 4),
    });
  });

  it('visits nested aliases once', async () => {
    const levels = Array.from(
      { length: 9 },
      (_, i) => `a${i + 1}: &a${i + 1} [${Array(10).fill(`*a${i}`).join(', ')}]`
    );
    const data = await metadata(['a0: &a0 ["@today"]', ...levels].join('\n'));

    expect(data).toMatchObject({ a0: [new CalendarDate(2026, 3, 4)] });
  });
});
