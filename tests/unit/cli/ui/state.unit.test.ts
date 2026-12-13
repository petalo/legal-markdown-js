/**
 * The pure part of `legal-md ui`: choices → argv → the CLI's own parser, and the
 * quoting of the command shown.
 */
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { parseDocumentCommand } from '../../../../src/cli/program.js';
import { quoteCommand, quotePosix, quotePowerShell } from '../../../../src/cli/shell-quote.js';
import {
  automaticFormat,
  outputArgument,
  toArgv,
  type Choices,
} from '../../../../src/cli/ui/state.js';

describe('toArgv', () => {
  it('has only what was chosen', () => {
    expect(toArgv({ document: 'doc.md', formats: [] })).toEqual(['doc.md']);
    expect(
      toArgv({
        document: 'doc.md',
        output: 'out.pdf',
        formats: ['html', 'pdf', 'markdown'],
        highlight: false,
        css: 'my style.css',
        page: 'Letter',
        accept: false,
      })
    ).toEqual([
      'doc.md',
      'out.pdf',
      '--pdf',
      '--html',
      '--to-markdown',
      '--no-highlight',
      '--css',
      'my style.css',
      '--format',
      'Letter',
      '--no-force-commands',
    ]);
  });

  it('accepting the document adds nothing', () => {
    expect(toArgv({ document: 'doc.md', formats: ['docx'], accept: true })).toEqual([
      'doc.md',
      '--docx',
    ]);
  });

  it('ends the options before a name that starts with a dash', () => {
    expect(toArgv({ document: '-doc.md', formats: ['html'] })).toEqual(['--html', '--', '-doc.md']);
  });

  it.each<Choices>([
    { document: 'my doc.md', formats: ['pdf'], output: "it's v1.2.pdf" },
    { document: '-dash.md', formats: ['docx', 'html'], highlight: true, output: '-out.docx' },
    { document: 'a\tb.md', formats: ['markdown'], css: '"q".css', page: 'A4', accept: false },
  ])('gives back the same choices through the parser of the CLI: %j', async choices => {
    const parsed = await parseDocumentCommand(toArgv(choices));
    expect(parsed.input).toBe(choices.document);
    expect(parsed.output).toBe(choices.output);
    const { options } = parsed;
    for (const format of ['pdf', 'docx', 'html'] as const) {
      expect(options[format]).toBe(choices.formats.includes(format) || undefined);
    }
    expect(options.toMarkdown).toBe(choices.formats.includes('markdown') || undefined);
    expect(options.highlight).toBe(choices.highlight);
    expect(options.css).toBe(choices.css);
    expect(options.format).toBe(choices.page);
    expect(options.honorForceCommands).toBe(choices.accept === false ? false : undefined);
  });
});

describe('outputArgument', () => {
  it('adds the extension of the first format, keeping the dots of the name', () => {
    expect(outputArgument('contrato v1.2', ['html', 'pdf'])).toBe('contrato v1.2.pdf');
    expect(outputArgument('notes', ['markdown'])).toBe('notes.md');
    expect(outputArgument('out/x.docx', ['pdf'])).toBe('out/x.docx');
  });
});

describe('automaticFormat', () => {
  it('is PDF when it can be made, else DOCX; ui.format otherwise', () => {
    expect(automaticFormat('auto', true)).toBe('pdf');
    expect(automaticFormat('auto', false)).toBe('docx');
    expect(automaticFormat('html', true)).toBe('html');
  });
});

describe('quoteCommand', () => {
  const ARGS = ['plain.md', 'my doc.md', "it's", '$HOME', 'a\tb', 'ü', '-x', '*'];

  it("quotes for POSIX shells and $'…' for control characters", () => {
    expect(quotePosix('plain.md')).toBe('plain.md');
    expect(quotePosix('my doc.md')).toBe("'my doc.md'");
    expect(quotePosix("it's")).toBe("'it'\\''s'");
    expect(quotePosix('a\tb')).toBe("$'a\\x09b'");
  });

  it('quotes for PowerShell on Windows', () => {
    expect(quotePowerShell("it's")).toBe("'it''s'");
    expect(quoteCommand(['a b'], 'win32')).toBe("'a b'");
  });

  it.skipIf(process.platform === 'win32')('gives back the argv in bash', () => {
    const run = spawnSync('bash', ['-c', `printf '%s\\0' ${quoteCommand(ARGS, 'linux')}`], {
      encoding: 'utf8',
    });
    expect(run.stdout.split('\0').slice(0, -1)).toEqual(ARGS);
  });
});
