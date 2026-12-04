/**
 * Docs test (T69): the pages that describe what T68 changed (the margin of a
 * stylesheet and `pdf.margin`, `--debug`, `--to-markdown --stdout`, an invalid
 * configuration, an e-mail address in prose and an `@import` in the text) agree
 * with each other and with the CLI.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { page, legalMd, tempDir } from '../../utils/docs-cli';

describe('docs T69: the margin of a stylesheet and pdf.margin (docs/output/pdf-generation.md)', () => {
  const left = async (file: string): Promise<{ x: number; width: number }> => {
    const { extractPdfLayout } = await import('../../utils/pdf-text');
    const [first] = await extractPdfLayout(file);
    return { x: Math.min(...first.texts.map(i => i.x)), width: first.width };
  };

  it('puppeteer takes the @page margin and not its size; system-chrome takes pdf.margin', { tags: ['browser'], timeout: 120000 }, async () => {
    const { SystemChromeConnector } =
      await import('../../../src/extensions/generators/pdf-connectors/system-chrome-connector');
    const dir = tempDir();
    try {
      writeFileSync(join(dir, 'd.md'), 'x\n');
      writeFileSync(join(dir, 's.css'), '@page { size: A3; margin: 3in; }\n');
      writeFileSync(
        join(dir, '.legalmdrc.yaml'),
        'pdf:\n  margin:\n    top: 1in\n    left: 1in\n    right: 1in\n    bottom: 1in\n'
      );
      const run = legalMd(dir, ['d.md', '--pdf', '--css', 's.css', '--pdf-connector', 'puppeteer']);
      // The puppeteer connector needs its own browser; without one (the CI runner uses
      // the Chrome of the cache through system-chrome) only the second half runs
      if (!/No browser was found/.test(run.stderr)) {
        expect(run.status, run.stdout + run.stderr).toBe(0);
        const pp = await left(join(dir, 'd.pdf'));
        expect(pp.x).toBeGreaterThan(200); // 3 in = 216 pt
        expect(Math.round(pp.width)).toBe(596); // A4, not A3
      }
      if (await new SystemChromeConnector().isAvailable()) {
        const run2 = legalMd(dir, [
          'd.md',
          '--pdf',
          '--css',
          's.css',
          '--pdf-connector',
          'system-chrome',
        ]);
        expect(run2.status, run2.stdout + run2.stderr).toBe(0);
        const sc = await left(join(dir, 'd.pdf'));
        expect(sc.x).toBeLessThan(100); // 1 in = 72 pt
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('docs T69: the pages that describe what T68 changed agree with each other and with the CLI', () => {
  let dir: string;
  beforeAll(() => {
    dir = tempDir();
    mkdirSync(join(dir, 'parts'));
    writeFileSync(join(dir, 'parts/plain.md'), 'Imported.\n');
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const write = (name: string, text: string) => writeFileSync(join(dir, name), text);

  it('--debug prints the file, the processor and the metadata whatever the format, also from force_commands', () => {
    write('plain.md', '---\nk: 1\n---\nx\n');
    write('forced.md', '---\nk: 1\nforce_commands: --debug --html\n---\nx\n');
    for (const args of [
      ['plain.md', '--debug'],
      ['plain.md', '--html', '--debug'],
      ['forced.md'],
    ]) {
      const run = legalMd(dir, args);
      expect(run.status, args.join(' ')).toBe(0);
      const out = run.stdout + run.stderr;
      expect(out, args.join(' ')).toContain('Processing file:');
      expect(out, args.join(' ')).toContain('Using remark-based processor');
      expect(out, args.join(' ')).toContain('"k": 1');
    }
    for (const text of [page('docs/cli_reference.md'), page('docs/getting_started.md')]) {
      expect(text.replace(/\s+/g, ' ')).toContain(
        'prints which file is processed, the processor in use and the metadata of the document'
      );
    }
    expect(page('docs/features/force-commands.md')).toMatch(/`--debug`, `-d`/);
  });

  it('--to-markdown --stdout only prints (cli_reference.md, migration guide)', () => {
    write('tm.md', 'text\n');
    const run = legalMd(dir, ['tm.md', '--to-markdown', '--stdout']);
    expect(run.status).toBe(0);
    expect(run.stdout).toContain('text');
    expect(existsSync(join(dir, 'tm.processed.md'))).toBe(false);
    expect(page('docs/cli_reference.md')).toMatch(/with `--stdout`, only prints/);
    expect(page('docs/migration-5.0.md')).toMatch(/with `--stdout` it only prints/);

    const file = legalMd(dir, ['tm.md', '--to-markdown']);
    expect(file.status).toBe(0);
    expect(existsSync(join(dir, 'tm.processed.md'))).toBe(true);
  });

  it('an invalid configuration exits with 2 from the file and from config set; an unknown key is ignored', () => {
    const cfg = tempDir();
    try {
      writeFileSync(join(cfg, 'c.md'), 'x\n');
      writeFileSync(join(cfg, '.legalmdrc.yaml'), 'processing:\n  locale: xx\n');
      expect(legalMd(cfg, ['c.md', '--stdout']).status).toBe(2);
      expect(legalMd(cfg, ['config', 'set', 'processing.locale', 'xx_YY']).status).toBe(2);
      writeFileSync(join(cfg, '.legalmdrc.yaml'), 'nope: 1\npdf:\n  format: Letter\n');
      const get = legalMd(cfg, ['config', 'get', 'pdf.format']);
      expect(get.status).toBe(0);
      expect(get.stdout.trim()).toBe('Letter');
      expect(legalMd(cfg, ['config', 'set', 'nope', '1']).status).toBe(2);
    } finally {
      rmSync(cfg, { recursive: true, force: true });
    }
    const flat = (t: string) => t.replace(/\s+/g, ' ');
    expect(flat(page('docs/cli_reference.md'))).toMatch(
      /Invalid command line arguments, options or configuration/
    );
    expect(flat(page('docs/advanced/configuration.md'))).toMatch(
      /invalid value, is an error \(exit code 2\)/
    );
  });

  it('an e-mail address in prose is a link in HTML and text in Markdown; a printed value is text', () => {
    write('mail.md', '---\nemail: ana@example.com\n---\nWrite to ana@example.com or {{email}}.\n');
    const md = legalMd(dir, ['mail.md']);
    expect(md.stdout).toContain('Write to ana@example.com or ana@example.com.');
    const html = legalMd(dir, ['mail.md', '--html', '--stdout']).stdout;
    expect(html).toContain(
      '<a href="mailto:ana@example.com">ana@example.com</a> or ana@example.com.'
    );
    const architecture = page('docs/architecture/04_remark_integration.md').replace(/\s+/g, ' ');
    expect(architecture).toMatch(/an e-mail address or a URL in prose is a link/);
    expect(architecture).not.toMatch(/an e-mail address in prose is text/);
    expect(page('docs/migration-5.0.md').replace(/\s+/g, ' ')).toMatch(
      /in the other outputs they are links, but an address printed by a field is text/
    );
  });

  it('an @import that is not alone on its line is text with a warning and exit 0, as partial-imports.md and the guide say', () => {
    write(
      'imp.md',
      [
        'A sentence @import parts/plain.md here.',
        '',
        '- item @import parts/plain.md',
        '',
        '> @import parts/plain.md',
        '',
        '| a |',
        '| - |',
        '| @import parts/plain.md |',
        '',
        '`@import parts/plain.md`',
        '',
      ].join('\n')
    );
    const run = legalMd(dir, ['imp.md']);
    expect(run.status).toBe(0);
    expect(run.stdout).not.toContain('Imported.');
    expect(run.stderr.match(/is not alone on its line/g)).toHaveLength(4); // not the code span
    const imports = page('docs/features/partial-imports.md').replace(/\s+/g, ' ');
    expect(imports).toMatch(/Inside a sentence, a list item, a quote, a table or a clause/);
    expect(page('docs/migration-5.0.md')).toMatch(/warning and exit 0/);
  });
});
