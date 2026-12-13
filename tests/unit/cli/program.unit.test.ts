/**
 * `src/cli/program.ts`: the program of the CLI, importable without running it,
 * and the parser that `legal-md ui` runs its commands through.
 */
import { describe, expect, it, vi } from 'vitest';

describe('program.ts', () => {
  it('parses nothing and runs nothing when imported', async () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      vi.resetModules();
      const module = await import('../../../src/cli/program.js');
      expect(typeof module.createProgram).toBe('function');
      expect(exit).not.toHaveBeenCalled();
      expect(log).not.toHaveBeenCalled();
    } finally {
      exit.mockRestore();
      log.mockRestore();
    }
  });

  it('gives a new program each time, with the options of --help', async () => {
    const { createProgram } = await import('../../../src/cli/program.js');
    const a = createProgram();
    expect(a).not.toBe(createProgram());
    const flags = a.options.map(option => option.long);
    expect(flags).toEqual(
      expect.arrayContaining(['--pdf', '--no-highlight', '--no-force-commands'])
    );
  });
});

describe('parseDocumentCommand', () => {
  it('gives the CliOptions of a command without running it', async () => {
    const { parseDocumentCommand } = await import('../../../src/cli/program.js');
    const parsed = await parseDocumentCommand([
      'my doc.md',
      'out/x.pdf',
      '--pdf',
      '--no-highlight',
      '--no-force-commands',
      '--format',
      'letter',
    ]);
    expect(parsed.input).toBe('my doc.md');
    expect(parsed.output).toBe('out/x.pdf');
    expect(parsed.options).toMatchObject({
      pdf: true,
      highlight: false,
      honorForceCommands: false,
      format: 'Letter',
    });
    expect(parsed.options.html).toBeUndefined();
  });

  it('leaves what is not given undefined', async () => {
    const { parseDocumentCommand } = await import('../../../src/cli/program.js');
    const { options } = await parseDocumentCommand(['doc.md']);
    expect(options.highlight).toBeUndefined();
    expect(options.honorForceCommands).toBeUndefined();
  });

  it.each([[['doc.md', '--bogus']], [['doc.md', '--format', 'Legal']], [['init']]])(
    'rejects %j as a usage error, printing nothing',
    async argv => {
      const { parseDocumentCommand } = await import('../../../src/cli/program.js');
      const { UsageError } = await import('../../../src/cli/exit-codes.js');
      const write = vi.spyOn(process.stderr, 'write');
      await expect(parseDocumentCommand(argv)).rejects.toBeInstanceOf(UsageError);
      expect(write).not.toHaveBeenCalled();
      write.mockRestore();
    }
  );
});
