/**
 * Behaviour tests for the `legal-md` command line, run in-process against the
 * real program with real files in a temporary directory.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCli } from './helpers/run-cli-in-process.js';

let dir: string;
const file = (name: string) => path.join(dir, name);
const write = (name: string, content: string) => {
  fs.mkdirSync(path.dirname(file(name)), { recursive: true });
  fs.writeFileSync(file(name), content);
  return file(name);
};
const read = (name: string) => fs.readFileSync(file(name), 'utf8');
const run = (args: string[], stdin?: string) => runCli(args, { dir, stdin });

const CONTRACT = `---
title: Service Agreement
client: Acme Corp
amount: 1500
level-1: "Article %n."
---

l. Services
{{client}} will pay {{amount}}.

l. Term
This agreement is signed.
`;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-cli-'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('legal-md: file processing', () => {
  it('writes processed Markdown to the output file', async () => {
    const input = write('contract.md', CONTRACT);
    const result = await run([input, file('out.md')]);

    expect(result.exitCode).toBe(0);
    const out = read('out.md');
    expect(out).toContain('Article 1. Services');
    expect(out).toContain('Article 2. Term');
    expect(out).toContain('Acme Corp will pay 1500.');
  });

  it('prints to stdout with --stdout and creates no file', async () => {
    const input = write('contract.md', CONTRACT);
    const result = await run([input, '--stdout']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Article 1. Services');
    expect(fs.existsSync(file('contract.processed.md'))).toBe(false);
  });

  it('skips header processing with --no-headers', async () => {
    const input = write('contract.md', CONTRACT);
    const result = await run([input, '--stdout', '--no-headers']);

    expect(result.stdout).not.toContain('Article 1.');
    expect(result.stdout).toContain('Acme Corp will pay 1500.');
  });

  it('accepts every processing opt-out flag together', async () => {
    const input = write('plain.md', '---\ntitle: T\n---\n\nPlain paragraph.\n');
    const result = await run([
      input,
      '--stdout',
      '--no-clauses',
      '--no-references',
      '--no-imports',
    ]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Plain paragraph.');
  });

  it('processes only the front matter with --yaml', async () => {
    const input = write('contract.md', CONTRACT);
    const result = await run([input, '--stdout', '--yaml']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).not.toContain('Article 1. Services');
  });

  it('resolves imports and can trace their boundaries', async () => {
    write('clauses/payment.md', 'Payment is due in 30 days.\n');
    const input = write(
      'main.md',
      '---\ntitle: Main\n---\n\nIntro.\n\n@import clauses/payment.md\n'
    );
    const plain = await run([input, '--stdout']);
    const traced = await run([input, '--stdout', '--import-tracing']);

    expect(plain.stdout).toContain('Payment is due in 30 days.');
    expect(traced.stdout).toContain('Payment is due in 30 days.');
    expect(traced.stdout).toMatch(/<!--[^>]*import[^>]*-->/i);
  });

  it('keeps @import text when imports are disabled', async () => {
    write('clauses/payment.md', 'Payment is due in 30 days.\n');
    const input = write('main.md', 'Intro.\n\n@import clauses/payment.md\n');
    const result = await run([input, '--stdout', '--no-imports']);

    expect(result.stdout).not.toContain('Payment is due in 30 days.');
  });

  it('writes metadata with --export-json and --output-path', async () => {
    const input = write('contract.md', CONTRACT);
    const result = await run([input, file('out.md'), '--export-json', '-o', dir]);

    expect(result.exitCode).toBe(0);
    const exported = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
    expect(exported.length).toBe(1);
    const metadata = JSON.parse(read(exported[0]));
    expect(metadata.title).toBe('Service Agreement');
    expect(metadata.client).toBe('Acme Corp');
  });

  it('writes metadata with --export-yaml', async () => {
    const input = write('contract.md', CONTRACT);
    await run([input, file('out.md'), '--export-yaml', '-o', dir]);

    const exported = fs.readdirSync(dir).filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));
    expect(exported.some(f => read(f).includes('client: Acme Corp'))).toBe(true);
  });

  it('generates HTML with title and highlighting variants', async () => {
    const input = write('contract.md', CONTRACT);
    const result = await run([input, file('out.html'), '--html', '--title', 'My Title']);

    expect(result.exitCode).toBe(0);
    const html = read('out.html');
    expect(html).toContain('<title>My Title</title>');
    expect(html).toContain('Article 1. Services');

    await run([input, file('hl.html'), '--html', '--highlight']);
    const names = fs.readdirSync(dir).filter(f => f.endsWith('.html'));
    expect(names.length).toBeGreaterThanOrEqual(2);
  });

  it('generates a DOCX archive', async () => {
    const input = write('contract.md', CONTRACT);
    const result = await run([input, file('out.docx'), '--docx']);

    expect(result.exitCode).toBe(0);
    const bytes = fs.readFileSync(file('out.docx'));
    expect(bytes.subarray(0, 2).toString()).toBe('PK');
  });

  it('archives the source with --archive-source <dir>', async () => {
    const input = write('contract.md', CONTRACT);
    const archive = file('archive');
    const result = await run([input, file('out.md'), '--archive-source', archive]);

    expect(result.exitCode).toBe(0);
    expect(fs.existsSync(archive)).toBe(true);
    expect(fs.readdirSync(archive).length).toBeGreaterThan(0);
  });

  it('adds field tracking markup with --enable-field-tracking', async () => {
    const input = write('contract.md', CONTRACT);
    const result = await run([input, '--stdout', '--enable-field-tracking']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Acme Corp');
    expect(result.stdout).toMatch(/legal-field|data-field|field/);
  });
});

describe('legal-md: errors', () => {
  it('requires an input file', async () => {
    const result = await run([]);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain('Input file is required');
  });

  it('reports a missing input file with the looked-in path', async () => {
    const result = await run([file('missing.md'), '--stdout']);

    expect(result.exitCode).toBe(3);
    expect(result.stderr).toContain('File not found');
    expect(result.stderr).toContain('missing.md');
  });

  it('rejects --docx with --stdout', async () => {
    const input = write('contract.md', CONTRACT);
    const result = await run([input, '--docx', '--stdout']);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain('--docx cannot be used with --stdout');
  });

  it.each([[], ['--html'], ['--highlight'], ['--html', '--highlight'], ['--css', 'nope.css']])(
    'rejects --pdf with --stdout and writes nothing: %s',
    async (...extra) => {
      const input = write('contract.md', CONTRACT);
      const before = fs.readdirSync(dir);
      const result = await run([input, '--pdf', '--stdout', ...extra.flat()]);

      expect(result.exitCode).toBe(2);
      expect(result.stderr).toContain('--pdf cannot be used with --stdout');
      expect(result.stdout).toBe('');
      expect(fs.readdirSync(dir)).toEqual(before);
    }
  );

  it('still prints --html --highlight with --stdout', async () => {
    const result = await run([write('contract.md', CONTRACT), '--html', '--highlight', '--stdout']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('legal-field');
  });

  it('rejects an unknown --pdf-connector value', async () => {
    const input = write('contract.md', CONTRACT);
    const result = await run([input, file('out.pdf'), '--pdf', '--pdf-connector', 'nope']);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain('Invalid --pdf-connector value');
  });
});

describe('legal-md --stdin', () => {
  it('processes stdin to stdout', async () => {
    const result = await run(['--stdin', '--stdout'], CONTRACT);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Article 1. Services');
  });

  it('processes stdin to a file', async () => {
    const result = await run(['--stdin', file('out.md')], CONTRACT);

    expect(result.exitCode).toBe(0);
    expect(read('out.md')).toContain('Acme Corp will pay 1500.');
    expect(result.stderr).toContain('Output written to');
  });

  it('prints to stdout when no output file is given', async () => {
    const result = await run(['--stdin'], CONTRACT);

    expect(result.stdout).toContain('Article 2. Term');
  });

  it('renders HTML from stdin to stdout and to a file', async () => {
    const toStdout = await run(['--stdin', '--stdout', '--html'], CONTRACT);
    expect(toStdout.exitCode).toBe(0);
    expect(toStdout.stdout).toContain('<html');

    const toFile = await run(['--stdin', file('out.html'), '--html'], CONTRACT);
    expect(toFile.exitCode).toBe(0);
    expect(read('out.html')).toContain('Article 1. Services');
  });

  it('requires an output path for HTML without --stdout', async () => {
    const result = await run(['--stdin', '--html'], CONTRACT);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain('Output file is required');
  });

  it('rejects binary formats with --stdout', async () => {
    const result = await run(['--stdin', '--stdout', '--pdf'], CONTRACT);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain('binary formats cannot be used with --stdout');
  });
});

describe('legal-md: informational flags', () => {
  it('prints the bundled llms.txt', async () => {
    const result = await run(['--llms-txt']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Legal Markdown JS');
  });

  it('prints the version', async () => {
    const result = await run(['--version']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout.trim()).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('prints help with the documented subcommands', async () => {
    const result = await run(['--help']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('legal-md config show');
    expect(result.stdout).toContain('--export-json');
  });
});

describe('legal-md config', () => {
  it('shows defaults when no config file exists', async () => {
    const result = await run(['config']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Using defaults only.');
    expect(result.stdout).toContain('paths.input');
  });

  it('sets, reads back and shows a project value', async () => {
    const set = await run(['config', 'set', 'logging.level', 'debug']);
    expect(set.exitCode).toBe(0);
    expect(set.stdout).toContain('Updated logging.level');
    expect(read('.legalmdrc.yaml')).toContain('level: debug');

    const get = await run(['config', 'get', 'logging.level']);
    expect(get.stdout.trim()).toBe('debug');

    const show = await run(['config', 'show']);
    expect(show.stdout).toContain('.legalmdrc.yaml');
    expect(show.stdout).toContain('(set)');
  });

  it('prints object values as JSON', async () => {
    const result = await run(['config', 'get', 'paths']);

    expect(JSON.parse(result.stdout)).toHaveProperty('input');
  });

  it('writes the global file with --global', async () => {
    const result = await run(['config', 'set', '--global', 'logging.debug', 'true']);

    expect(result.exitCode).toBe(0);
    expect(fs.readFileSync(path.join(dir, '.config', 'legal-md', 'config.yaml'), 'utf8')).toContain(
      'debug: true'
    );
  });

  it('fails for a missing key, a missing value and an unknown action', async () => {
    const noKey = await run(['config', 'get']);
    expect(noKey.exitCode).toBe(2);
    expect(noKey.stderr).toContain('key is required');

    const unknown = await run(['config', 'get', 'nope.nope']);
    expect(unknown.exitCode).toBe(2);
    expect(unknown.stderr).toContain('key not found');

    const noValue = await run(['config', 'set', 'logging.level']);
    expect(noValue.exitCode).toBe(2);
    expect(noValue.stderr).toContain('key and value are required');

    const bad = await run(['config', 'frobnicate']);
    expect(bad.exitCode).toBe(2);
    expect(bad.stderr).toContain("unsupported action 'frobnicate'");
  });
});
