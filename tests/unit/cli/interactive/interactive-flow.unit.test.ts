/**
 * The `legal-md-ui` flow end to end with a scripted user: prompts are answered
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
  archive: { enableArchiving: false, archiveDirectory: undefined as string | undefined },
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
  promptProcessingOptions: async () => ({ debug: false, fieldTracking: false, highlight: false }),
}));
vi.mock('../../../../src/cli/interactive/prompts/css-selector.js', () => ({
  selectCssFile: async () => undefined,
}));
vi.mock('../../../../src/cli/interactive/prompts/filename.js', () => ({
  promptOutputFilename: async () => script.filename,
}));
vi.mock('../../../../src/cli/interactive/prompts/archive-options.js', () => ({
  promptArchiveOptions: async () => script.archive,
}));
vi.mock('../../../../src/cli/interactive/prompts/confirmation.js', () => ({
  confirmConfiguration: async () => script.confirmed,
}));

let dir: string;

const DOC = '---\nclient: Acme\nlevel-1: "Article %n."\n---\n\nl. Parties\n{{client}} signs.\n';

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-ui-'));
  script.inputFile = path.join(dir, 'contract.md');
  fs.writeFileSync(script.inputFile, DOC);
  script.formats = { html: false, pdf: false, docx: false, markdown: true, metadata: false };
  script.filename = 'result';
  script.confirmed = true;
  script.archive = { enableArchiving: false, archiveDirectory: undefined };
  script.failWith = undefined;
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

const run = () => runCli([], { dir }, 'interactive/index');
const filesInDir = () => fs.readdirSync(dir, { recursive: true }).map(String);

describe('legal-md-ui', () => {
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

  it('runs a document with force_commands without asking the remaining questions', async () => {
    fs.writeFileSync(
      script.inputFile,
      '---\nforce_commands: --html --output-name forced\n---\n\nHello forced.\n'
    );
    const result = await run();

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Found force commands in document');
    expect(filesInDir().some(f => f.endsWith('.html'))).toBe(true);
  });
});
