/**
 * T42: `@include` is gone and `--no-mixins` means "do not substitute {{fields}}".
 *
 * Every case goes through `processLegalMarkdown` or the CLI, with the pipeline
 * of production.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { processLegalMarkdown } from '../../src/index';
import type { LegalMarkdownProcessorOptions } from '../../src/extensions/remark/legal-markdown-processor';
import { CLI_PATHS } from '../utils/cli-paths';

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-t42-'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

function write(name: string, content: string): string {
  const file = path.join(dir, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

function process(text: string, options: LegalMarkdownProcessorOptions = {}) {
  return processLegalMarkdown(text, { basePath: dir, ...options });
}

function run(args: string[]): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  return new Promise(resolve => {
    execFile(
      'node',
      [CLI_PATHS.main, ...args],
      { cwd: dir, encoding: 'utf-8' },
      (error, stdout, stderr) =>
        resolve({ exitCode: error ? Number(error.code) : 0, stdout, stderr })
    );
  });
}

describe('@include is not a directive any more', () => {
  it('comes out as text, also when a file with that name is next to the document', async () => {
    write('x.md', 'INCLUDED FILE\n');
    write('doc.md', 'Before\n\n@include x.md\n\nAfter @include x and @include x(a: 1)\n');

    const library = await process(fs.readFileSync(path.join(dir, 'doc.md'), 'utf-8'));
    expect(library.content).toBe(
      'Before\n\n@include x.md\n\nAfter @include x and @include x(a: 1)\n'
    );
    expect(library.warnings).toEqual([]);

    const cli = await run(['doc.md', '--stdout']);
    expect(cli.exitCode).toBe(0);
    expect(cli.stdout.trimEnd()).toBe(
      'Before\n\n@include x.md\n\nAfter @include x and @include x(a: 1)'
    );
    expect(cli.stdout).not.toContain('INCLUDED FILE');
  });

  it('does not follow a symbolic link called <name>.md either', async () => {
    write('secret.txt', 'CANARY\n');
    fs.symlinkSync(path.join(dir, 'secret.txt'), path.join(dir, 'link.md'));

    const result = await process('@include link\n');
    expect(result.content).toBe('@include link\n');
    expect(result.content).not.toContain('CANARY');
  });
});

describe('--no-mixins: {{fields}} stay literal', () => {
  const front = '---\nparty: Acme\nparty_name: Acme Corp\nflag: true\nlist:\n  - a\n  - b\n---\n\n';
  const options = { noMixins: true };

  it('a field, an underscored field and a triple-brace field', async () => {
    const text = `${front}Seller {{party}}, {{party_name}}, {{{party}}} and {{missing}}.\n`;
    const result = await process(text, options);
    expect(result.content).toBe('Seller {{party}}, {{party_name}}, {{{party}}} and {{missing}}.\n');
    expect(result.metadata.party).toBe('Acme');
  });

  it('{{#if}}, {{#unless}} and {{#each}} blocks are not evaluated', async () => {
    const block = '{{#if flag}}yes{{else}}no{{/if}}\n\n{{#each list}}- {{this}}\n{{/each}}\n';
    const result = await process(`${front}${block}`, options);
    expect(result.content).toBe(block);
  });

  it('helpers are not evaluated', async () => {
    const text = '{{uppercase party}} {{formatDate "2024-01-02" "long"}} {{add 1 2}}\n';
    const result = await process(`${front}${text}`, options);
    expect(result.content).toBe(text);
  });

  it('a field inside code is literal, with or without the flag', async () => {
    const text = `${front}\`{{party}}\`\n\n\`\`\`\n{{party}}\n\`\`\`\n`;
    const expected = '`{{party}}`\n\n```\n{{party}}\n```\n';
    expect((await process(text, options)).content).toBe(expected);
    expect((await process(text)).content).toBe(expected);
  });

  it('an escaped field loses its backslash only when fields are processed', async () => {
    const text = `${front}\\{{party}}\n`;
    expect((await process(text)).content).toBe('{{party}}\n');
    expect((await process(text, options)).content).toBe('{{party}}\n');
  });

  it('fields in a legal header stay literal and the header is still numbered', async () => {
    const result = await process(
      `${front}l. Parties {{party_name}}\n\nll. Seller {{party}}\n`,
      options
    );
    expect(result.content).toContain('Parties {{party_name}}');
    expect(result.content).toContain('Seller {{party}}');
    expect(result.content).toMatch(/Article 1\.|1\./);
  });

  it('optional clauses keep their own flag: --no-clauses decides, not --no-mixins', async () => {
    const text = `${front}[Kept {{party}}]{flag}[Dropped]{!flag}[{{flag}}Also kept]\n`;
    const withClauses = await process(text, options);
    expect(withClauses.content).toBe('Kept {{party}}Also kept\n');
    const withoutClauses = await process(text, { ...options, noClauses: true });
    expect(withoutClauses.content).toContain('[Kept {{party}}]{flag}');
  });

  it('{{@today}} is a field and stays literal; a bare @today was never a date', async () => {
    const text = `${front}Date @today and {{@today}} and {{today}}\n`;
    expect((await process(text, options)).content).toBe(
      'Date @today and {{@today}} and {{today}}\n'
    );
    expect((await process(text)).content).toMatch(
      /^Date @today and \d{4}-\d{2}-\d{2} and \{\{today\}\}\n$/
    );
  });

  it('a date value in the frontmatter is data: the metadata still resolves it', async () => {
    const result = await process('---\nsigned: "@today"\n---\n\n{{signed}}\n', options);
    expect(result.content).toBe('{{signed}}\n');
    expect(String(result.metadata.signed)).toMatch(/^\d{4}-\d{2}-\d{2}/);
  });

  it('reports no unresolved fields, and --strict does not fail for them', async () => {
    const result = await process(`${front}{{missing}} {{other.deep}}\n`, options);
    expect(result.unresolvedFields).toEqual([]);
    expect(result.warnings).toEqual([]);

    write('doc.md', `${front}{{missing}} {{party}}\n`);
    const cli = await run(['doc.md', '--no-mixins', '--strict', '--stdout']);
    expect(cli.exitCode).toBe(0);
    expect(cli.stdout).toContain('{{missing}} {{party}}');
    expect(cli.stderr).not.toMatch(/unresolved/i);
  });

  it('a dangling cross-reference is still unresolved, because it is not a field', async () => {
    write('doc.md', `${front}See |nowhere| and {{missing}}.\n`);
    const cli = await run(['doc.md', '--no-mixins', '--strict', '--stdout']);
    expect(cli.exitCode).toBe(7);
    expect(cli.stderr).toContain('|nowhere|');
    expect(cli.stderr).not.toContain('{{missing}}');
  });

  it('with headers, references and fields off, imports still resolve and stay literal inside', async () => {
    write('part.md', 'Imported {{party}}\n');
    const result = await process(`${front}l. A\n\n@import part.md\n`, {
      noHeaders: true,
      noReferences: true,
      noMixins: true,
    });
    expect(result.content).toContain('l. A\n\nImported {{party}}');
  });

  it('with headers, references and fields off nothing else runs, clauses included', async () => {
    const text = `${front}[Kept]{flag} {{party}}\n`;
    const result = await process(text, { noHeaders: true, noReferences: true, noMixins: true });
    expect(result.content.trimEnd()).toBe('[Kept]{flag} {{party}}');
  });

  it('HTML output keeps the fields literal and without tracking markup', async () => {
    write('doc.md', `${front}Seller {{party}} {{#if flag}}x{{/if}}\n`);
    const cli = await run(['doc.md', '--no-mixins', '--html', '--stdout']);
    expect(cli.exitCode).toBe(0);
    expect(cli.stdout).toContain('Seller {{party}} {{#if flag}}x{{/if}}');
  });

  it('without the flag the same document is resolved', async () => {
    const result = await process(`${front}Seller {{party}} {{#if flag}}x{{/if}}\n`);
    expect(result.content).toBe('Seller Acme x\n');
  });

  it('--help describes the flag as it is', async () => {
    const help = await run(['--help']);
    expect(help.stdout).toMatch(/--no-mixins\s+Do not substitute \{\{fields\}\}/);
    expect(help.stdout).not.toMatch(/@include/);
  });
});
