/**
 * The `legal-md ui` flow end to end with a scripted user: prompts are answered
 * from a script, everything else (parsing, processing, writing files) is real.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCli } from '../helpers/run-cli-in-process.js';

const script = vi.hoisted(() => ({
  inputFile: '',
  formats: { html: false, pdf: false, docx: false, markdown: true, metadata: false },
  filename: 'result',
  confirmed: true,
  useDocument: true,
  archive: { enableArchiving: false, archiveDirectory: undefined as string | undefined },
  css: undefined as string | undefined,
  highlight: false,
  failWith: undefined as Error | undefined,
}));

vi.mock('../../../../src/cli/interactive/prompts/file-selector.js', () => ({
  selectInputFile: async () => {
    if (script.failWith) throw script.failWith;
    return script.inputFile;
  },
}));
vi.mock('../../../../src/cli/interactive/prompts/output-format.js', () => ({
  selectOutputFormats: async () => script.formats,
}));
vi.mock('../../../../src/cli/interactive/prompts/processing-options.js', () => ({
  promptProcessingOptions: async () => ({
    debug: false,
    fieldTracking: false,
    highlight: script.highlight,
  }),
}));
vi.mock('../../../../src/cli/interactive/prompts/css-selector.js', () => ({
  selectCssFile: async () => script.css,
}));
vi.mock('../../../../src/cli/interactive/prompts/filename.js', () => ({
  promptOutputFilename: async () => script.filename,
}));
vi.mock('../../../../src/cli/interactive/prompts/archive-options.js', () => ({
  promptArchiveOptions: async () => script.archive,
}));
// The text shown before each question is real; only the answers are scripted
vi.mock('@inquirer/prompts', () => ({
  confirm: async ({ message }: { message: string }) => {
    console.log(`? ${message}`);
    return message.startsWith('Use the configuration') ? script.useDocument : script.confirmed;
  },
}));

let dir: string;
const ttyBefore = { stdin: process.stdin.isTTY, stdout: process.stdout.isTTY };

const DOC = '---\nclient: Acme\nlevel-1: "Article %n."\n---\n\nl. Parties\n{{client}} signs.\n';

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-ui-'));
  process.stdin.isTTY = true;
  process.stdout.isTTY = true;
  script.inputFile = path.join(dir, 'contract.md');
  fs.writeFileSync(script.inputFile, DOC);
  script.formats = { html: false, pdf: false, docx: false, markdown: true, metadata: false };
  script.filename = 'result';
  script.confirmed = true;
  script.useDocument = true;
  script.archive = { enableArchiving: false, archiveDirectory: undefined };
  script.css = undefined;
  script.highlight = false;
  script.failWith = undefined;
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  process.stdin.isTTY = ttyBefore.stdin;
  process.stdout.isTTY = ttyBefore.stdout;
});

const run = () => runCli([], { dir }, 'interactive/index');
const filesInDir = () => fs.readdirSync(dir, { recursive: true }).map(String);

describe('legal-md ui', () => {
  it('writes the chosen Markdown output and reports it', async () => {
    const result = await run();

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Legal Markdown Interactive CLI');
    expect(result.stdout).toContain('Files generated successfully');
    const generated = filesInDir().filter(f => f.endsWith('result.md'));
    expect(generated).toHaveLength(1);
    const text = fs.readFileSync(path.join(dir, generated[0]), 'utf8');
    expect(text).toContain('Article 1. Parties');
    expect(text).toContain('Acme signs.');
  });

  it('writes HTML and DOCX when selected', async () => {
    script.formats = { html: true, pdf: false, docx: true, markdown: false, metadata: false };
    const result = await run();

    expect(result.exitCode).toBe(0);
    const files = filesInDir();
    expect(files.some(f => f.endsWith('result.html'))).toBe(true);
    expect(files.some(f => f.endsWith('result.docx'))).toBe(true);
  });

  it('archives the source when the user asks for it', async () => {
    script.archive = { enableArchiving: true, archiveDirectory: path.join(dir, 'archive') };
    const result = await run();

    expect(result.exitCode).toBe(0);
    expect(fs.existsSync(path.join(dir, 'archive'))).toBe(true);
    expect(fs.readdirSync(path.join(dir, 'archive')).length).toBeGreaterThan(0);
  });

  it('does nothing when the user declines the confirmation', async () => {
    script.confirmed = false;
    const result = await run();

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Operation cancelled');
    expect(filesInDir().some(f => f.endsWith('result.md'))).toBe(false);
  });

  it.each([
    ['invalid YAML', '---\ninternal_note: "SECRET\n---\n\nBody.\n', 'at line 2: '],
    [
      'fences padded with blank lines',
      '---\n\ninternal_note: SECRET\n\n---\n\nBody.\n',
      'at line 3: there is a blank line',
    ],
    [
      'frontmatter after blank lines',
      '\n---\ninternal_note: SECRET\n---\n\nBody.\n',
      'contract.md" at line 2: there are blank lines',
    ],
  ])('stops with code 5 on %s, before any question', async (_name, doc, message) => {
    fs.writeFileSync(script.inputFile, doc);
    const result = await run();

    expect(result.exitCode).toBe(5);
    expect(result.stdout + result.stderr).toContain(message);
    expect(result.stdout + result.stderr).not.toContain('SECRET');
    expect(result.stdout).not.toContain('? ');
    expect(filesInDir()).toEqual(['contract.md']);
  });

  it('says goodbye when the prompt is closed by the user', async () => {
    script.failWith = new Error('User force closed the prompt');
    const result = await run();

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Goodbye');
  });

  it('prints other errors and exits with code 1', async () => {
    script.failWith = new Error('disk exploded');
    const result = await run();

    expect(result.exitCode).toBe(1);
    expect(result.stdout).toContain('Error: disk exploded');
  });

  it('does not move the outputs into the archive directory, and says what it will do (U13)', async () => {
    script.formats = { html: true, pdf: false, docx: false, markdown: true, metadata: false };
    script.archive = { enableArchiving: true, archiveDirectory: path.join(dir, 'archive') };
    fs.writeFileSync(path.join(dir, 'result.html'), 'old');
    const result = await run();

    expect(result.exitCode).toBe(0);
    expect(fs.readdirSync(path.join(dir, 'archive')).sort()).toEqual([
      'contract.ORIGINAL.md',
      'contract.PROCESSED.md',
    ]);
    expect(fs.readdirSync(dir).sort()).toEqual(['archive', 'result.html', 'result.md']);

    const summary = result.stdout.slice(0, result.stdout.indexOf('? Proceed'));
    expect(summary).toContain(`${path.join(dir, 'result.html')} (exists, will be overwritten)`);
    expect(summary).toContain(`${path.join(dir, 'result.md')}\n`);
    expect(summary).toContain(`Enabled → ${path.join(dir, 'archive')}`);
    expect(summary).toContain('will be MOVED');
  });

  it('refuses to archive into the directory of the source before asking', async () => {
    script.archive = { enableArchiving: true, archiveDirectory: dir };
    const result = await run();

    expect(result.exitCode).toBe(2);
    expect(result.stdout).not.toContain('? Proceed');
    expect(fs.readdirSync(dir)).toEqual(['contract.md']);
  });

  it('writes outputs and metadata by the rules of the CLI, paths.output included', async () => {
    script.formats = { html: false, pdf: false, docx: false, markdown: false, metadata: true };
    fs.writeFileSync(path.join(dir, '.legalmdrc.yaml'), 'paths:\n  output: out\n');
    const result = await run();

    expect(result.exitCode).toBe(0);
    expect(fs.readdirSync(path.join(dir, 'out'))).toEqual(['result-metadata.yaml']);
    expect(fs.existsSync(path.join(dir, 'metadata.yaml'))).toBe(false);
  });

  it('lists every file it wrote, the metadata next to a highlighted HTML included (T66)', async () => {
    script.formats = { html: true, pdf: false, docx: false, markdown: true, metadata: true };
    script.highlight = true;
    script.filename = 'deal v1.2';
    script.archive = { enableArchiving: true, archiveDirectory: path.join(dir, 'archive') };
    script.inputFile = path.join(dir, 'contract.txt');
    fs.renameSync(path.join(dir, 'contract.md'), script.inputFile);
    const result = await run();

    const written = filesInDir()
      .map(name => path.join(dir, name))
      .filter(name => fs.statSync(name).isFile());
    const listed = result.stdout
      .slice(result.stdout.indexOf('Generated files:'))
      .split('\n')
      .map(line => line.trim())
      .filter(line => path.isAbsolute(line));
    expect(written.map(name => path.relative(dir, name))).toEqual(
      expect.arrayContaining([
        'deal v1.2.html',
        'deal v1.2.HIGHLIGHT.html',
        'deal v1.2.md',
        'deal v1.2-metadata.yaml',
        path.join('archive', 'contract.ORIGINAL.txt'),
      ])
    );
    expect(listed.sort()).toEqual(written.sort());
  });
});

describe('legal-md ui without a terminal (T66)', () => {
  it.each(['stdin', 'stdout'] as const)(
    '%s is not one: code 2, nothing read or written',
    async s => {
      process[s].isTTY = false;
      const result = await run();

      expect(result.exitCode).toBe(2);
      expect(result.stdout).toBe('');
      expect(result.stderr.trim().split('\n')).toHaveLength(1);
      expect(result.stderr).toContain('legal-md <input> [output]');
      expect(filesInDir()).toEqual(['contract.md']);
    }
  );

  it.each(['--help', '--version'])('%s works', async flag => {
    process.stdin.isTTY = process.stdout.isTTY = false;
    const result = await runCli([flag], { dir }, 'interactive/index');

    expect(result.exitCode).toBe(0);
    expect(result.stderr).toBe('');
    if (flag === '--help') expect(result.stdout).toContain('experimental');
  });
});

describe('legal-md ui and force_commands (F82)', () => {
  const force = (text: string) =>
    fs.writeFileSync(
      script.inputFile,
      `---\nclient: Acme\nforce_commands: ${text}\n---\n\nHello {{client}}.\n`
    );

  it('shows what the document asks for and the files before any confirmation', async () => {
    force('--html --output-name Deal_{{client}} --export-json');
    const result = await run();

    expect(result.exitCode).toBe(0);
    const asked = result.stdout.indexOf('? Use the configuration');
    const proceed = result.stdout.indexOf('? Proceed');
    expect(result.stdout.slice(0, asked)).toContain('--html\n');
    expect(result.stdout.slice(0, asked)).toContain('--output-name "Deal_Acme"');
    expect(result.stdout.slice(0, asked)).toContain('Not applied: "--export-json"');
    expect(result.stdout.slice(asked, proceed)).toContain(path.join(dir, 'Deal_Acme.html'));
    expect(fs.readdirSync(dir).sort()).toEqual(['Deal_Acme.html', 'contract.md']);
    expect(result.stdout.slice(proceed)).toContain(path.join(dir, 'Deal_Acme.html'));
    expect(result.stderr.match(/Ignored in force_commands/g)).toHaveLength(1);
  });

  it('writes nothing when the user does not proceed', async () => {
    force('--html');
    script.confirmed = false;
    const result = await run();

    expect(result.stdout).toContain('Operation cancelled');
    expect(fs.readdirSync(dir)).toEqual(['contract.md']);
  });

  it('asks the usual questions, without the commands, when the user rejects them', async () => {
    force('--html --output-name forced');
    script.useDocument = false;
    const result = await run();

    expect(result.exitCode).toBe(0);
    expect(fs.readdirSync(dir).sort()).toEqual(['contract.md', 'result.md']);
  });

  it('never writes Markdown into a .pdf: without a format it asks for one (U14)', async () => {
    force('--highlight --title Deal');
    script.formats = { html: true, pdf: false, docx: false, markdown: true, metadata: false };
    const result = await run();

    expect(result.exitCode).toBe(0);
    expect(fs.readdirSync(dir).sort()).toEqual([
      'contract.md',
      'result.HIGHLIGHT.html',
      'result.html',
      'result.md',
    ]);
    expect(fs.readFileSync(path.join(dir, 'result.html'), 'utf8')).toContain('<title>Deal</title>');
    expect(result.stdout).toContain('From the document: --highlight, --title');
  });

  it('does not ask about a document with nothing to apply', async () => {
    force('--export-json');
    const result = await run();

    expect(result.stdout).not.toContain('? Use the configuration');
    expect(fs.readdirSync(dir).sort()).toEqual(['contract.md', 'result.md']);
  });

  it('names the answers the document replaces, once and after the confirmation (T35b)', async () => {
    force('--css doc.css --highlight --title Deal --output-name Forced');
    fs.writeFileSync(path.join(dir, 'doc.css'), '.DOC {}');
    script.formats = { html: true, pdf: false, docx: false, markdown: false, metadata: false };
    script.css = 'user.css';
    const result = await run();

    expect(result.exitCode).toBe(0);
    // The title is that of the file name: the user did not choose one
    expect(result.stderr.split('\n').filter(line => line.includes(' ignored: '))).toEqual([
      `[WARN] --css ${path.join(dir, 'user.css')} ignored: force_commands sets doc.css`,
      '[WARN] --highlight false ignored: force_commands sets true',
    ]);
    expect(result.stdout).not.toContain(' ignored: ');
    expect(fs.readFileSync(path.join(dir, 'result.html'), 'utf8')).toContain('.DOC');
  });

  it('does not warn about what was not asked or not replaced (T35b)', async () => {
    force('--html --highlight --title Deal');
    expect((await run()).stderr).not.toContain(' ignored: ');

    force('--highlight');
    expect((await run()).stderr).not.toContain(' ignored: ');

    script.formats = { html: true, pdf: false, docx: false, markdown: false, metadata: false };
    script.highlight = true;
    expect((await run()).stderr).not.toContain(' ignored: ');

    script.useDocument = false;
    script.highlight = false;
    expect((await run()).stderr).not.toContain(' ignored: ');
  });

  it.each(['../Deal', '/Deal', '.', 'sub/../../Deal'])(
    '--output-name %s cannot leave the output directory',
    async name => {
      force(`--html --output-name ${name}`);
      const result = await run();

      expect(result.exitCode).toBe(4);
      expect(result.stdout).not.toContain('? Proceed');
      expect(fs.readdirSync(dir)).toEqual(['contract.md']);
    }
  );

  it('reports a failure as a failure, not as "no force commands"', async () => {
    force('--html --css nope.css');
    const result = await run();

    expect(result.exitCode).toBe(3);
    expect(result.stdout).toContain('nope.css');
    expect(result.stdout).not.toContain('Files generated');
  });
});
