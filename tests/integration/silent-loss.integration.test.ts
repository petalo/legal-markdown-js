/**
 * T54b: three documents that lost or published text in silence, through
 * `processLegalMarkdown` and the CLI.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { generateDocx, generateHtml, generatePdf, processLegalMarkdown } from '../../src/index.js';
import { runCli } from '../unit/cli/helpers/run-cli-in-process.js';

let dir: string;
const write = (name: string, content: string) => fs.writeFileSync(path.join(dir, name), content);
const run = (args: string[], stdin?: string) => runCli(args, { dir, stdin });
const doc = (metadata: string, body: string) => `---\n${metadata}\n---\n\n${body}\n`;
const process_ = (text: string) => processLegalMarkdown(text, { basePath: dir });
const failure = async (text: string): Promise<{ code: string; message: string }> =>
  process_(text).then(
    () => expect.unreachable('it should have failed'),
    (error: Error & { code: string }) => ({ code: error.code, message: error.message })
  );

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-silent-loss-'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

// The interactive UI: tests/unit/cli/interactive/interactive-flow.unit.test.ts
describe('frontmatter after blank lines', () => {
  const SECRET = '\n---\ninternal_note: SECRET\n---\n\nBody.\n';
  const message =
    'there are blank lines before the first "---" line; remove those blank lines if this is ' +
    'front matter, or use "***" if the "---" lines are thematic breaks';

  it.each([
    ['Markdown', ['--stdout']],
    ['HTML', ['--html', '--stdout']],
    ['an output file', ['out.md']],
    ['HTML and DOCX files', ['out', '--html', '--docx']],
    ['--pdf', ['out', '--pdf']],
    ['--headers', ['--headers', '--stdout']],
    ['--yaml', ['--yaml', '--stdout']],
    ['--export-json', ['out.md', '--export-json']],
    ['no processing', ['--no-headers', '--no-references', '--no-mixins', '--stdout']],
  ])('exits 5 and writes nothing (%s)', async (_name, args) => {
    write('in.md', SECRET);
    const result = await run(['in.md', ...args]);

    expect(result.exitCode).toBe(5);
    expect(result.stdout).toBe('');
    expect(result.stderr.trim()).toBe(
      `[error] YAML_PARSING_ERROR: Invalid YAML Front Matter in "in.md" at line 2: ${message}`
    );
    expect(fs.readdirSync(dir)).toEqual(['in.md']);
  });

  it.each([[[]], [['--headers']], [['--html']]])('also from --stdin %s', async extra => {
    const result = await run(['--stdin', '--stdout', ...extra], SECRET);

    expect(result.exitCode).toBe(5);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('in "stdin" at line 2: ');
    expect(result.stderr).not.toContain('SECRET');
  });

  it('also in an import, naming it', async () => {
    write('part.md', `\n${SECRET}`);
    write('in.md', '@import part.md\n');
    const result = await run(['in.md', '--stdout']);

    expect(result.exitCode).toBe(5);
    expect(result.stdout).toBe('');
    expect(result.stderr).toMatch(/in ".*part\.md" at line 3: there are blank lines/);
  });

  it('also in the wrappers of the library', async () => {
    const code = { code: 'YAML_PARSING_ERROR' };
    await expect(generateHtml(SECRET)).rejects.toMatchObject(code);
    await expect(generatePdf(SECRET, path.join(dir, 'x.pdf'))).rejects.toMatchObject(code);
    await expect(generateDocx(SECRET, path.join(dir, 'x.docx'))).rejects.toMatchObject(code);
    expect(fs.readdirSync(dir)).toEqual([]);
  });

  it.each([
    ['several blank lines', '\n\n\n---\na: 1\n---\nB', 4],
    ['lines of spaces and tabs', '  \n\t\n---\na: 1\n---\nB', 3],
    ['CRLF', '\r\n\r\n---\r\na: 1\r\n---\r\nB', 3],
    ['a BOM', '﻿\n---\na: 1\n---\nB', 2],
    ['a BOM and CRLF', '﻿\r\n---\r\na: 1\r\n---\r\nB', 2],
    ['padded fences', '\n---\n\na: 1\n\n---\nB', 2],
    ['broken YAML', '\n---\na: [x\n---\nB', 2],
    ['@today', '\n---\ndate: @today\n---\nB', 2],
  ])('with %s', async (_name, text, line) => {
    const error = await failure(text);

    expect(error.code).toBe('YAML_PARSING_ERROR');
    expect(error.message).toContain(`at line ${line}: ${message}`);
  });

  it.each([
    ['prose between two rules', '\n---\n\nIntro, text.\n\n---\n\nBody.', ['Intro, text.', 'Body.']],
    ['prose next to the rules', '\n***\nIntro, text.\n***\n\nBody.', ['Intro, text.', 'Body.']],
    ['a single rule', '\n---\n\nkey: value\n', ['key: value']],
    ['a block after text', '\nText.\n\n---\nkey: value\n---\n', ['Text.', 'key: value']],
    ['a block after the frontmatter', '---\nt: T\n---\n\n\n---\nk: v\n---\n\n{{t}}', ['k: v', 'T']],
    ['no rule at all', '\n\nOnly text.', ['Only text.']],
  ])('keeps %s', async (_name, text, parts) => {
    const { content } = await process_(text);

    for (const part of parts) expect(content).toContain(part);
  });
});

describe('[{{key}}text] with a value that is not a yes or a no', () => {
  const warning = (where: string, key: string) =>
    `${where}: "[{{${key}}}text]" is an optional clause and does not print the value of ` +
    `"${key}"; to print it, write "\\[{{${key}}}, text]" or "{{${key}}}[, text]{${key}}"`;

  it.each([
    ['text', 'Acme', 'A , text B'],
    ['a number', '5', 'A , text B'],
    ['zero', '0', 'A  B'],
    ['an empty text', '""', 'A  B'],
    ['a date', '2025-01-15', 'A , text B'],
    ['@today', '@today', 'A , text B'],
    ['a list', '[x]', 'A , text B'],
    ['an empty list', '[]', 'A  B'],
    ['an object', '{ a: 1 }', 'A , text B'],
  ])('warns and prints the same: %s', async (_name, value, printed) => {
    const result = await process_(doc(`k: ${value}`, 'A [{{k}}, text] B'));

    expect(result.content.trim()).toBe(printed);
    expect(result.warnings).toEqual([warning('document:5', 'k')]);
    expect(result.unresolvedFields).toEqual([]);
  });

  it.each([
    ['true', 'k: true'],
    ['false', 'k: false'],
    ['null', 'k: null'],
    ['an absent key', 'other: 1'],
  ])('does not warn with %s', async (_name, metadata) => {
    expect((await process_(doc(metadata, 'A [{{k}}, text] B'))).warnings).toEqual([]);
  });

  it.each([
    '[{{k}}]',
    '[{{k}}](http://x.com)',
    '[{{k}}, text](http://x.com)',
    '[{{k}}, text][ref]',
    '[{{k}}, text]{k}',
    '[text]{k}',
    '\\[{{k}}, text]',
    '{{k}}[, text]{k}',
    '`[{{k}}, text]`',
  ])('does not warn for %s', async body => {
    const text = doc('k: Acme', `A ${body} B\n\n[ref]: http://y.com`);
    expect((await process_(text)).warnings).toEqual([]);
  });

  it('goes to stderr with the file and the line, and --strict does not count it', async () => {
    write('part.md', 'Part.\n\nP [{{k}}, b] Q\n');
    write('in.md', doc('k: Acme', 'A [{{k}}, a] B\n\n@import part.md\n\n@import part.md'));
    const result = await run(['in.md', '--stdout', '--strict']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('A , a B');
    expect(result.stderr.split(warning('in.md:5', 'k'))).toHaveLength(2);
    expect(result.stderr.split(warning('part.md:3', 'k'))).toHaveLength(2);
  });

  it('says it once for a place in a loop, and not for what is not evaluated', async () => {
    const text = doc(
      'no: false\nk: Acme\nlist:\n  - k: x\n  - k: y\n  - k: true',
      '{{#each list}}\n[{{k}}, a]\n{{/each}}\n\n[b [{{k}}, c]]{no}'
    );
    expect((await process_(text)).warnings).toEqual([warning('document:11', 'k')]);
  });

  it('one per place, in order, also with --no-mixins', async () => {
    const body = 'A [{{k}}, a] [{{n}}, b]\n\nC [{{k}}, c] D';
    const expected = [
      warning('document:6', 'k'),
      warning('document:6', 'n'),
      warning('document:8', 'k'),
    ];
    const text = doc('k: Acme\nn: 5', body);
    expect((await process_(text)).warnings).toEqual(expected);
    const noMixins = await processLegalMarkdown(text, { noMixins: true });
    expect(noMixins.warnings).toEqual(expected);
    const noClauses = await processLegalMarkdown(text, { noClauses: true });
    expect(noClauses.warnings).toEqual([]);
  });
});

describe('a bracket without pair in front of a clause', () => {
  const OFF = 'x: false\ny: true';

  it.each(['false', 'true'])('exits 6 and publishes nothing, with %s', async value => {
    write('in.md', doc(`x: ${value}`, 'Text.\n\nA [intervalo [0, 10) y más]{x} B'));
    const result = await run(['in.md', '--stdout']);

    expect(result.exitCode).toBe(6);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain(
      'in.md:7: the bracket of "[intervalo [0, 10) y más]{x} B" has no pair in front of the ' +
        'optional clause "[0, 10) y más]{x} B" (in.md:7)'
    );
    expect(result.stderr).toContain('write "\\[" for a bracket that is plain text');
  });

  it('names the file and the line of both, in an import', async () => {
    write('part.md', 'Part.\n\nA [interval\n[0, 10) and more]{x} B\n');
    write('in.md', doc(OFF, '@import part.md'));
    const result = await run(['in.md', '--stdout']);

    expect(result.exitCode).toBe(6);
    expect(result.stderr).toContain('part.md:3: the bracket of "[interval"');
    expect(result.stderr).toContain('(part.md:4)');
  });

  it.each([
    ['the form [{{key}}text]', 'A [note [{{x}}text] B'],
    ['a header', 'l. A [b [c]{x}'],
    ['a list item', '- A [b [c]{x}'],
    ['a table cell', '| a |\n| - |\n| b [c [d]{x} |'],
    ['a quote', '> A [b\n> [c]{x}'],
    ['HTML', '<div>\nA [b [c]{x}\n</div>'],
    ['a bracket that a later paragraph closes', 'A [b [0, 10) c]{x} D\n\nE (0, 10] F'],
    ['a link next to it', 'A [b [c](http://x.com) [d]{x}'],
    ['a task', '- [ ] A [b [c]{x}'],
    ['code with brackets between', 'A [b `]` [c]{x}'],
    ['a clause of several paragraphs, in the first', '[A [0, 10) b\n\nc]{x}'],
  ])('is an error in %s', async (_name, body) => {
    const error = await failure(doc(OFF, body));
    expect(error.code).toBe('TEMPLATE_ERROR');
    expect(error.message).toContain('has no pair');
  });

  it.each([
    ['escaped', 'A [interval \\[0, 10) and more]{x} B', 'A  B'],
    ['the outer one escaped', 'A \\[interval [0, 10) and more]{x} B', 'A \\[interval  B'],
    ['paired brackets', 'A [b [c] d [e](http://x.com)]{x} F', 'A  F'],
    ['nested clauses', 'A [b [c]{y} d]{x} E', 'A  E'],
    ['in code', 'A `[` [b]{x} C', 'A `[` C'],
    ['in an HTML comment', 'A <!-- [ --> [b]{x} C', 'A <!-- [ --> C'],
    ['in the address of a link', 'A [b](http://x.com?q=[c) [d]{x} E', 'A'],
    ['in a bare address', 'A http://x.com?q=[c [d]{x} E', 'A'],
    ['with no clause after it', 'A [b]{x} C [d', 'A  C [d'],
    ['with no clause at all', 'A [b C', 'A [b C'],
    ['a task', '- [ ] a [b]{x}', '- [ ] a'],
    ['a footnote', 'A[^1] [b]{x}\n\n[^1]: Note.', 'A[^1]'],
    ['a reference', 'A [b][ref] [c]{x}\n\n[ref]: http://x.com', 'A [b][ref]'],
  ])('is fine: %s', async (_name, body, printed) => {
    const result = await process_(doc(OFF, body));
    const plain = (text: string) => text.replace(/\\(?=\[)/g, '').replace(/\s+/g, ' ');
    expect(plain(result.content)).toContain(plain(printed));
    expect(result.warnings).toEqual([]);
  });

  describe('in another block', () => {
    it.each([
      ['paragraphs', '[A clause.\n\nMore text [0, 10) end.]{x}'],
      ['a section', '[l. VIP\n\nSupport [0, 10) all day.]{x}'],
      ['a title', 'l. [VIP\n\nSupport [0, 10) all day.]{x}'],
      ['a list', '[- a\n- b\n- c [0, 10) end]{x}'],
      ['with a clause of its own before', '[A.\n\nB [c]{y} d.\n\nE [0, 10) end.]{x}'],
    ])('a clause of several %s is never published in part', async (_name, body) => {
      const error = await failure(doc(OFF, body));
      expect(error.code).toBe('TEMPLATE_ERROR');
    });

    it.each([
      ['in the middle of a line', 'A note [to finish.\n\nText [optional]{x} end.'],
      ['at the start, with a clause inside a sentence', '[A note.\n\nText [optional]{x} end.'],
      ['at the start, with a whole paragraph', '[A note.\n\n[Optional.]{x}\n\nText.'],
      ['in another item', '- A [b\n- C [d]{x} e'],
      ['in another header line', 'l. A [b\nll. C [d]{x} e'],
      ['around paragraphs', '[A note.\n\nWith [c]{x} inside.\n\nEnd.]'],
      ['in another HTML paragraph', '<p>A [b</p>\n<p>C [d]{x} e</p>'],
    ])('a lone bracket %s is only a warning', async (_name, body) => {
      const result = await process_(doc(OFF, body));
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]).toMatch(/^document:6: the bracket of .* has no pair/);
      expect(result.unresolvedFields).toEqual([]);
    });

    it('does not warn for a closed clause of several paragraphs', async () => {
      const result = await process_(doc(OFF, '[l. VIP\n\nText [c]{y} d.]{x}\n\nEnd [e]{y}.'));
      expect(result.content.trim()).toBe('End e.');
      expect(result.warnings).toEqual([]);
    });

    it('goes to stderr, and --strict does not count it', async () => {
      write('in.md', doc(OFF, 'A note [to finish.\n\nText [optional]{x} end.'));
      const result = await run(['in.md', '--stdout', '--strict']);
      expect(result.exitCode).toBe(0);
      expect(result.stderr).toContain('in.md:6: the bracket of "[to finish."');
      expect(result.stderr).toContain('(in.md:8)');
    });
  });

  it('checks a document in linear time', async () => {
    const { translateClauses } = await import('../../src/core/pipeline/optional-clauses.js');
    const time = (count: number): number => {
      const text = 'A note [to finish.\n\nText [optional]{x} end.\n\n'.repeat(count);
      const start = performance.now();
      expect(translateClauses(text, '', String).warnings.length).toBe(count);
      return performance.now() - start;
    };
    time(200);
    expect(time(5000)).toBeLessThan(Math.max(time(500), 5) * 40);
  }, 30_000);
});
