/**
 * @fileoverview Exit contract of the CLI (F10, F11, F54, F107 and the `--strict`
 * part of F7): every row of the exit-code table that the CLI implements, through
 * the real program, plus the typed errors and warnings of the library.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LegalMarkdownError,
  MetadataExportError,
  ProcessingError,
  TemplateError,
  YamlParsingError,
} from '../../../src/errors/index.js';
import { exitCodeFor, formatCliError } from '../../../src/cli/exit-codes.js';
import { processLegalMarkdown } from '../../../src/index.js';
import { runCli } from './helpers/run-cli-in-process.js';

let dir: string;
const file = (name: string) => path.join(dir, name);
const write = (name: string, content: string) => {
  fs.writeFileSync(file(name), content);
  return file(name);
};
const run = (args: string[], stdin?: string) => runCli(args, { dir, stdin });
const errorLines = (stderr: string) => stderr.split('\n').filter(l => l.startsWith('[error]'));

const BAD_YAML = '---\nt: [x\n---\n\nbody\n';

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-exit-'));
  write('ok.md', '---\nname: Acme\n---\n\nHello {{name}}.\n');
  // A regular file used as a directory: not writable for any user, root included
  write('blocker', '');
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('exit codes (F10)', () => {
  it('0: a document that processes, with no error line', async () => {
    const result = await run(['ok.md', '--stdout']);

    expect(result.exitCode).toBe(0);
    expect(result.stderr).toBe('');
  });

  it.each([
    ['an unknown option', ['ok.md', '--bogus']],
    ['an unknown option of a subcommand', ['config', '--bogus']],
    ['a missing input argument', []],
    ['an invalid --pdf-connector', ['ok.md', 'o.pdf', '--pdf', '--pdf-connector', 'nope']],
    ['--docx with --stdout', ['ok.md', '--docx', '--stdout']],
    ['an unknown config action', ['config', 'frobnicate']],
  ])('2: %s', async (_name, args) => {
    expect((await run(args)).exitCode).toBe(2);
  });

  it('2: init without a terminal, --stdin with two positionals', async () => {
    const init = await run(['init']);
    expect(init.exitCode).toBe(2);
    expect(errorLines(init.stderr)).toHaveLength(1);

    const two = await run(['--stdin', 'a.md', 'b.md'], 'x');
    expect(two.exitCode).toBe(2);
    expect(errorLines(two.stderr)).toHaveLength(1);
  });

  it.each([
    ['a missing document', ['missing.md', 'out.md'], 'missing.md'],
    ['a directory as document', ['.', '--stdout'], 'Cannot read file'],
    ['an unreadable --css (HTML)', ['ok.md', 'o.html', '--html', '--css', 'nope.css'], 'nope.css'],
    ['an unreadable --css (DOCX)', ['ok.md', 'o.docx', '--docx', '--css', 'nope.css'], 'nope.css'],
  ])('3: %s', async (_name, args, named) => {
    const result = await run(args);

    expect(result.exitCode).toBe(3);
    expect(errorLines(result.stderr)).toEqual([expect.stringContaining(named)]);
  });

  it.each([
    ['Markdown', ['ok.md', './blocker/out.md']],
    ['HTML', ['ok.md', './blocker/out.html', '--html']],
    ['DOCX', ['ok.md', './blocker/out.docx', '--docx']],
    ['the input as output', ['ok.md', './ok.md']],
  ])('4: an output that cannot be written (%s)', async (_name, args) => {
    const result = await run(args);

    expect(result.exitCode).toBe(4);
    expect(errorLines(result.stderr)).toEqual([expect.stringMatching(/blocker|ok\.md/)]);
    expect(result.stderr).not.toContain('Successfully');
  });

  it('4: an output path that is a directory, also from --stdin', async () => {
    fs.mkdirSync(file('out.html'));
    fs.mkdirSync(file('taken.md'));

    expect((await run(['ok.md', './out.html', '--html'])).exitCode).toBe(4);
    expect((await run(['--stdin', file('taken.md')], 'text')).exitCode).toBe(4);
  });

  it.each([
    ['Markdown', ['--stdout']],
    ['HTML', ['--html', '--stdout']],
  ])('5: invalid YAML with --throwOnYamlError (%s)', async (_name, args) => {
    write('bad.md', BAD_YAML);
    const result = await run(['bad.md', '--throwOnYamlError', ...args]);

    expect(result.exitCode).toBe(5);
    expect(errorLines(result.stderr)).toEqual([expect.stringContaining('YAML_PARSING_ERROR')]);
  });

  it.each([
    ['legacy syntax', '{{upper(name)}}\n'],
    ['an unknown helper', '{{nosuch name}}\n'],
    ['a helper that fails', '{{formatDate when "YYYY"}}\n'],
    ['a block left open', '{{#if name}}\nopen\n'],
  ])('6: %s', async (_name, body) => {
    write('t.md', `---\nname: Acme\nwhen: garbage\n---\n\n${body}`);
    const result = await run(['t.md', '--stdout']);

    expect(result.exitCode).toBe(6);
    expect(errorLines(result.stderr)).toEqual([expect.stringContaining('TEMPLATE_ERROR')]);
  });

  it('1: an error with no row of its own', () => {
    expect(exitCodeFor(new Error('boom'))).toBe(1);
    expect(exitCodeFor(new ProcessingError('boom'))).toBe(1);
    expect(exitCodeFor('boom')).toBe(1);
    expect(formatCliError('boom')).toBe('[error] GENERAL_ERROR: boom');
  });
});

describe('error output (F11, U12)', () => {
  it('is one line with no stack trace', async () => {
    write('bad.md', BAD_YAML);
    const result = await run(['bad.md', '--throwOnYamlError', '--stdout']);

    expect(result.stderr.trim().split('\n')).toHaveLength(1);
    expect(result.stderr).toMatch(/^\[error\] YAML_PARSING_ERROR: /);
  });

  it('adds the error itself with --debug', async () => {
    const result = await run(['missing.md', '--stdout', '--debug']);

    expect(result.exitCode).toBe(3);
    expect(errorLines(result.stderr)).toHaveLength(1);
    expect(result.stderr.trim().split('\n').length).toBeGreaterThan(1);
  });
});

describe('unresolved fields and --strict (F7)', () => {
  const MISSING = 'By {{client.name}}, {{other}} and {{other}}. See |nope|, not a | b | c.\n';
  const SUMMARY = '3 unresolved fields: client.name, other, |nope|';

  it('warns at the end and exits 0 by default', async () => {
    write('m.md', MISSING);
    const logged: string[] = [];
    vi.spyOn(process.stderr, 'write').mockImplementation(chunk => logged.push(String(chunk)) > 0);
    const result = await run(['m.md', './out.md']);

    expect(result.exitCode).toBe(0);
    expect(errorLines(result.stderr)).toEqual([]);
    expect(logged).toEqual([`[WARN] ${SUMMARY}\n`]);
  });

  it.each([
    ['a file', ['m.md', './out.md'], 'out.md'],
    ['HTML', ['m.md', './out.html', '--html'], 'out.html'],
    ['HTML with --highlight', ['m.md', './out.html', '--html', '--highlight'], 'out.html'],
  ])('exits 7 with --strict after writing %s', async (_name, args, out) => {
    write('m.md', MISSING);
    const result = await run([...args, '--strict', '--archive-source', file('archive')]);

    expect(result.exitCode).toBe(7);
    expect(errorLines(result.stderr)).toEqual([`[error] UNRESOLVED_FIELDS: ${SUMMARY}`]);
    expect(fs.readFileSync(file(out), 'utf8')).toContain('{{other}}');
    expect(fs.existsSync(file('archive'))).toBe(false);
  });

  it.each([
    ['--stdout', ['m.md', '--stdout']],
    ['--html --stdout', ['m.md', '--html', '--stdout']],
    ['--stdin', ['--stdin', '--stdout']],
    ['--stdin --html', ['--stdin', '--html', '--stdout']],
  ])('exits 7 with --strict and the document on stdout (%s)', async (_name, args) => {
    write('m.md', MISSING);
    const result = await run([...args, '--strict'], MISSING);

    expect(result.exitCode).toBe(7);
    expect(result.stdout).toContain('{{other}}');
  });

  it('exits 0 with --strict when everything resolves', async () => {
    expect((await run(['ok.md', '--stdout', '--strict'])).exitCode).toBe(0);
  });

  it('counts a missing field inside a loop and in an imported file', async () => {
    write('part.md', 'Part of {{imported}}.\n');
    write(
      'l.md',
      '---\nps:\n  - a: 1\n---\n\n{{#each ps}}\n{{inloop}}\n{{/each}}\n\n@import part.md\n'
    );
    const result = await run(['l.md', '--stdout', '--strict']);

    expect(result.exitCode).toBe(7);
    expect(result.stderr).toContain('inloop');
    expect(result.stderr).toContain('imported');
  });
});

describe('metadata export (F54)', () => {
  it.each(['--export-json', '--export-yaml'])(
    '%s: exits 4 naming the path when it cannot be written',
    async flag => {
      const target = path.join(dir, 'blocker', 'm', flag.includes('json') ? 'm.json' : 'm.yaml');
      const result = await run(['ok.md', './out.md', flag, '-o', target]);

      expect(result.exitCode).toBe(4);
      expect(errorLines(result.stderr)).toEqual([
        expect.stringContaining(path.join(dir, 'blocker', 'm')),
      ]);
      expect(fs.existsSync(file('out.md'))).toBe(false);
    }
  );

  it('exports no key that starts with an underscore', async () => {
    write(
      'x.md',
      '---\ntitle: T\nnested:\n  _hidden: 1\n  shown: 2\n---\n\nl. One\n\nText {{title}}.\n'
    );
    const result = await run(['x.md', './out.md', '--export-json', '-o', dir]);

    expect(result.exitCode).toBe(0);
    const exported = fs.readFileSync(file('metadata.json'), 'utf8');
    expect(JSON.parse(exported)).toMatchObject({ title: 'T', nested: { shown: 2 } });
    expect(exported).not.toMatch(/"_/);
  });
});

describe('messages (F107)', () => {
  it('a missing file suggests no command that changes nothing', async () => {
    const result = await run(['missing.md', '--stdout']);

    expect(result.stderr).not.toContain('config set');
    expect(result.stderr).not.toContain('\\n');
  });

  it('a missing file says where it was looked for when paths.input moves it', async () => {
    write('.legalmdrc.yaml', 'paths:\n  input: ./docs\n');
    const result = await run(['missing.md', '--stdout']);

    expect(result.exitCode).toBe(3);
    expect(errorLines(result.stderr)).toEqual([
      expect.stringContaining(`paths.input: ${path.join(dir, 'docs')}`),
    ]);
  });

  it('no CLI source prints a literal backslash-n', () => {
    const root = path.resolve(__dirname, '../../../src/cli');
    const offenders = (fs.readdirSync(root, { recursive: true }) as string[])
      .filter(name => name.endsWith('.ts'))
      .filter(name => /console\.\w+\(.*\\\\n/.test(fs.readFileSync(path.join(root, name), 'utf8')));

    expect(offenders).toEqual([]);
  });
});

describe('library errors and warnings (F11)', () => {
  it('rejects with the typed error (C19)', async () => {
    const error = await processLegalMarkdown('---\nt: [x\n---\nb', {
      throwOnYamlError: true,
    }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(YamlParsingError);
    expect(error).toBeInstanceOf(LegalMarkdownError);
    expect((error as YamlParsingError).code).toBe('YAML_PARSING_ERROR');
  });

  it('rejects with TemplateError, keeping the cause', async () => {
    const error = await processLegalMarkdown('{{nosuch x}}').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(TemplateError);
    expect((error as TemplateError).code).toBe('TEMPLATE_ERROR');
    expect((error as TemplateError).cause).toBeInstanceOf(Error);
  });

  it('rejects with MetadataExportError when the export cannot be written', async () => {
    await expect(
      processLegalMarkdown('x', {
        exportMetadata: true,
        exportFormat: 'json',
        exportPath: path.join(dir, 'blocker', 'm.json'),
      })
    ).rejects.toBeInstanceOf(MetadataExportError);
  });

  it('wraps an unknown error in a typed one', async () => {
    await expect(processLegalMarkdown(null as unknown as string)).rejects.toMatchObject({
      code: 'PROCESSING_ERROR',
      cause: expect.any(Error),
    });
  });

  it('returns warnings and unresolved fields', async () => {
    const result = await processLegalMarkdown('Hi {{who}}, see |ref|.\n\n@import nope.md\n', {
      basePath: dir,
    });

    expect(result.unresolvedFields).toEqual(['who', '|ref|']);
    expect(result.warnings).toEqual([
      'Import file not found: nope.md',
      'Unresolved field: {{who}}',
      'Unresolved reference: |ref|',
    ]);
  });

  it('keeps the lists of concurrent calls apart', async () => {
    const results = await Promise.all(
      ['a', 'b', 'c'].map(name => processLegalMarkdown(`Hi {{${name}}}.\n`))
    );

    expect(results.map(r => r.unresolvedFields)).toEqual([['a'], ['b'], ['c']]);
  });
});
