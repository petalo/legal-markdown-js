/**
 * T40: the document is assembled (line endings, frontmatter, imports) before any
 * template runs. Checks of F8 (C3, C75, C45), F14 (C10, D17), F15 (C11, C87),
 * F17 (C68) and F52 (C80), through the library and the CLI.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { generateDocx, processLegalMarkdown } from '../../src/index';
import {
  assembleDocument,
  locateLine,
  MAX_IMPORT_DEPTH,
} from '../../src/core/imports/assemble-document';
import type { LegalMarkdownProcessorOptions } from '../../src/extensions/remark/legal-markdown-processor';
import { CLI_PATHS } from '../utils/cli-paths';

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-assembly-'));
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

async function render(text: string, options: LegalMarkdownProcessorOptions = {}): Promise<string> {
  return (await processLegalMarkdown(text, { basePath: dir, ...options })).content;
}

function run(
  args: string[],
  input?: string
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  return new Promise(resolve => {
    const child = execFile(
      'node',
      [CLI_PATHS.main, ...args],
      { cwd: dir, encoding: 'utf-8' },
      (error, stdout, stderr) =>
        resolve({ exitCode: error ? Number(error.code) : 0, stdout, stderr })
    );
    child.stdin?.end(input ?? '');
  });
}

async function failure(text: string, options: LegalMarkdownProcessorOptions = {}) {
  return processLegalMarkdown(text, { basePath: dir, ...options }).then(
    () => expect.unreachable('it should have failed'),
    (error: Error & { code: string }) => ({ code: error.code, message: error.message })
  );
}

describe('the directive (F8)', () => {
  beforeEach(() => write('part.md', 'Included text\n'));

  it('C3: a missing import exits 3 naming file, line and path, and prints nothing', async () => {
    write('mi2.md', '# Title\n\nFirst.\n\n@import nope.md\n\nLast.\n');

    for (const format of [[], ['--html']]) {
      const result = await run(['mi2.md', '--stdout', ...format]);
      expect(result.exitCode).toBe(3);
      expect(result.stderr).toContain('mi2.md:5: @import nope.md: file not found');
      expect(result.stdout).toBe('');
    }
  });

  it('C3: an import from stdin reaches the HTML', async () => {
    const result = await run(['--stdin', '--html', '--stdout'], 'Before.\n\n@import part.md\n');
    expect(result.stdout).toContain('<p>Included text</p>');
  });

  it('C75: in a sentence it is prose', async () => {
    const result = await run(
      ['--stdin', '--stdout'],
      'Use the @import directive.\n\nSecond paragraph.\n'
    );
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('Use the @import directive.\n\nSecond paragraph.\n\n');
  });

  it.each([
    ['a sentence with a path outside the roots', 'See @import ../x for more.\n'],
    ['a list item', '- @import nope.md\n'],
    ['a quote', '> @import nope.md\n'],
    ['an escaped directive', '\\@import nope.md\n'],
    ['an address', 'me@import nope.md\n'],
    ['a longer word', '@imports nope.md\n'],
    ['inline code', 'Write `\n@import nope.md\n` there.\n'],
  ])('is text in %s', async (_name, text) => {
    expect(await render(text)).toMatch(/@imports? (nope|\.\.\/x)/);
  });

  it.each([
    ['a fence', '```\n@import nope.md\n```\n'],
    ['a longer fence that holds one', '````\n```\n````\n\n~~~\n@import nope.md\n~~~\n'],
    ['a fence in a list', '- a\n\n  ```\n  @import nope.md\n  ```\n'],
    ['indented code', 'a\n\n    @import nope.md\n'],
    ['an HTML comment', '<!--\n@import nope.md\n-->\n'],
    ['a comment inside an HTML block', '<div>\n<!--\n@import nope.md\n-->\n</div>\n'],
    ['a style sheet', '<style>\n@import url(nope.css);\n</style>\n'],
    ['a template comment', 'a\n\n{{!--\n@import nope.md\n--}}\n\nb\n'],
  ])('is text in %s', async (_name, text) => {
    await expect(render(`${text}\n@import part.md\n`)).resolves.toContain('Included text');
  });

  it('is a block of its own, whatever surrounds it', async () => {
    expect(
      await render('Before\n@import part.md\n@import "part.md"\n   @import part.md  \nAfter')
    ).toBe('Before\n\nIncluded text\n\nIncluded text\n\nIncluded text\n\nAfter\n');
  });

  it('may import an empty file', async () => {
    write('empty.md', '');
    write('only-frontmatter.md', '---\nx: 1\n---\n');
    expect(await render('A {{x}}\n@import empty.md\n@import only-frontmatter.md\nB\n')).toBe(
      'A 1\n\nB\n'
    );
  });

  it.each([
    ['@import part.md and more'],
    ['@import part.md # comment'],
    ['@import part.md @import part.md'],
    ['@import legal docs/part.md'],
    ['@import "part.md'],
    ['@import part.md#'],
  ])('with more text is a template error: %s', async line => {
    expect(await failure(`---\na: 1\n---\n\nText\n\n${line}\n`)).toEqual({
      code: 'TEMPLATE_ERROR',
      message: expect.stringContaining(`document:7: "${line}" has text besides the path`),
    });
    write('doc.md', `${line}\n`);
    expect((await run(['doc.md', '--stdout'])).exitCode).toBe(6);
  });

  it('imports a section, and fails when there is none (C45)', async () => {
    write(
      'sections.md',
      '# One\n\nFirst.\n\n## Sub\n\nNested.\n\n```\n# Fees\n```\n\n# Fees\n\nThe fees.\n\n# End\n\nLast.\n'
    );
    expect(await render('@import sections.md#one')).toBe(
      'First.\n\n## Sub\n\nNested.\n\n```\n# Fees\n```\n'
    );
    expect(await render('@import "sections.md"#Fees')).toBe('The fees.\n');
    expect(await failure('a\n\n@import sections.md#Nope\n')).toEqual({
      code: 'IMPORT_PROCESSING_ERROR',
      message: 'document:3: @import sections.md#Nope: there is no section "Nope" in sections.md',
    });
    write('doc.md', '@import sections.md#Nope\n');
    expect((await run(['doc.md', '--stdout'])).exitCode).toBe(3);
  });

  it('a directory or an unreadable file is an error that says so', async () => {
    fs.mkdirSync(path.join(dir, 'folder'));
    expect(await failure('@import folder\n')).toEqual({
      code: 'IMPORT_PROCESSING_ERROR',
      message: expect.stringMatching(/^document:1: @import folder: cannot read the file: /),
    });
  });

  it('--no-imports leaves the lines as they are', async () => {
    expect(await render('a\n\n@import nope.md\n', { noImports: true })).toBe(
      'a\n\n@import nope.md\n'
    );
  });

  it('is resolved also when nothing else is processed', async () => {
    const options = { noHeaders: true, noReferences: true, noMixins: true };
    expect(await render('l. A\n\n@import part.md\n', options)).toBe('l. A\n\nIncluded text\n');
    expect((await failure('@import nope.md\n', options)).code).toBe('IMPORT_PROCESSING_ERROR');
  });
});

describe('cycles and depth', () => {
  it('a circular import exits 3 naming file, line and chain', async () => {
    write('a.md', 'A\n\n@import parts/b.md\n');
    write('parts/b.md', '---\nx: 1\n---\n\nB\n\n@import ../a.md\n');

    const result = await run(['a.md', '--stdout']);
    expect(result.exitCode).toBe(3);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('parts/b.md:7: @import ../a.md: circular import (a.md -> ');
  });

  it('a document that imports itself is circular, also through a symbolic link', async () => {
    write('a.md', '@import link.md\n');
    fs.symlinkSync('a.md', path.join(dir, 'link.md'));
    const result = await run(['a.md', '--stdout']);
    expect(result.exitCode).toBe(3);
    expect(result.stderr).toContain('a.md:1: @import link.md: circular import');
  });

  it('a file may be imported twice', async () => {
    write('leaf.md', 'Leaf\n');
    write('mid.md', '@import leaf.md\n');
    expect(await render('@import mid.md\n\n@import leaf.md\n')).toBe('Leaf\n\nLeaf\n');
  });

  it(`${MAX_IMPORT_DEPTH} nested imports are allowed and one more exits 3`, async () => {
    for (let level = 1; level <= MAX_IMPORT_DEPTH; level++) {
      write(`l${level}.md`, level < MAX_IMPORT_DEPTH ? `@import l${level + 1}.md\n` : 'Deepest\n');
    }
    write('doc.md', '@import l1.md\n');
    expect((await run(['doc.md', '--stdout'])).stdout).toContain('Deepest');

    write(`l${MAX_IMPORT_DEPTH}.md`, 'x\n@import beyond.md\n');
    write('beyond.md', 'Beyond\n');
    const result = await run(['doc.md', '--stdout']);
    expect(result.exitCode).toBe(3);
    expect(result.stderr).toContain(
      'l10.md:2: @import beyond.md: imports are nested more than 10 levels deep'
    );
  });
});

describe('frontmatter of the imports (F14, F52)', () => {
  it('C10: the example of the docs', async () => {
    write(
      'components/client-info.md',
      '---\nclient:\n  name: "Acme Corporation"\n  industry: "Manufacturing"\n  contact: "legal@acme.com"\nliability_cap: 2000000\npayment_terms: "Net 15"\n---\n\n**Client:** {{client.name}} ({{client.industry}})\n**Contact:** {{client.contact}}\n'
    );
    const { content, metadata } = await processLegalMarkdown(
      '---\ntitle: "Professional Services Agreement"\nclient:\n  name: "Default Client"\nliability_cap: 500000\npayment_terms: "Net 45"\n---\n\n# {{title}}\n\n@import components/client-info.md\n',
      { basePath: dir }
    );
    expect(content).toContain('**Client:** Default Client (Manufacturing)');
    expect(metadata).toMatchObject({
      client: { name: 'Default Client', industry: 'Manufacturing', contact: 'legal@acme.com' },
      liability_cap: 500000,
      payment_terms: 'Net 45',
    });
  });

  it('D17: the modular example resolves, and --disable-frontmatter-merge turns it off', async () => {
    write(
      'sections/service-terms.md',
      "---\nservice_level: 'premium'\nsupport_hours: '24x7'\nresponse_time: '1 hour'\nliability_limit: 1000000\n---\nl. **Service Terms**\n\nClient will receive {{service_level}} service with {{support_hours}} support and\n{{response_time}} response time.\n"
    );
    for (const name of ['definitions', 'payment-terms', 'termination']) {
      write(`sections/${name}.md`, `${name}\n`);
    }
    write(
      'main.md',
      '---\ntitle: "Enterprise Service Agreement"\nliability_limit: 5000000\n---\n\n@import sections/definitions.md\n@import sections/service-terms.md\n@import sections/payment-terms.md\n@import sections/termination.md\n\nLimit {{liability_limit}}, {{service_level}}\n'
    );
    const { stdout } = await run(['main.md', '--stdout']);
    expect(stdout).toContain('premium service with 24x7 support');
    expect(stdout).toContain('Limit 5000000, premium');
    expect(stdout).not.toContain('{{');

    const off = await run(['main.md', '--stdout', '--disable-frontmatter-merge']);
    expect(off.stdout).toContain('{{service_level}} service with {{support_hours}}');
  });

  it('the first in order of appearance wins, nested ones in depth', async () => {
    write('a.md', '---\nv: a\nfrom_a: 1\n---\n@import b.md\n');
    write('b.md', '---\nv: b\nw: b\n---\nB\n');
    write('c.md', '---\nv: c\nw: c\nx: c\n---\nC\n');
    expect(await render('{{v}} {{w}} {{x}} {{from_a}}\n\n@import a.md\n\n@import c.md\n')).toMatch(
      /^a b c 1\n/
    );
  });

  it('what the caller adds counts as the main document', async () => {
    write('a.md', '---\nv: imported\nw: imported\n---\nA\n');
    expect(
      await render('{{v}} {{w}}\n\n@import a.md\n', { additionalMetadata: { v: 'given' } })
    ).toMatch(/^given imported\n/);
  });

  it('keeps the keys of the main document as they are written', async () => {
    write('a.md', '---\nz: 1\n---\nA\n');
    const { metadata } = await processLegalMarkdown('---\na.b: 1\ne: {}\n---\n@import a.md\n', {
      basePath: dir,
    });
    expect(metadata).toMatchObject({ 'a.b': 1, e: {}, z: 1 });
  });

  it('imported dates take the date-format of the document, which an import cannot set', async () => {
    write(
      'a.md',
      '---\nsigned: 2026-02-03\ndate-format: YYYY\nlevel-seven: X\nlevel-1: Y\n---\nA\n'
    );
    const text = '---\ndate-format: DD/MM/YYYY\n---\n{{signed}}\n\n@import a.md\n';
    const { content, metadata } = await processLegalMarkdown(text, { basePath: dir });
    expect(content).toMatch(/^03\/02\/2026\n/);
    expect(metadata).not.toHaveProperty('level-seven');
    expect(metadata).not.toHaveProperty('level-1');
  });

  it('force_commands of an import are never honoured', async () => {
    write('a.md', '---\nforce_commands: --html\n---\nA\n');
    const { metadata } = await processLegalMarkdown('@import a.md\n', {
      basePath: dir,
      honorForceCommands: true,
    });
    expect(metadata).not.toHaveProperty('force_commands');
  });

  it.each([
    ['invalid YAML', '---\na: 1\nb: [x\n---\nText\n', 'in "part.md" at line 3'],
    ['a padded block', '---\n\na: 1\n\n---\nText\n', 'in "part.md" at line 3'],
  ])('%s in an import exits 5 naming it', async (_name, part, where) => {
    write('part.md', part);
    write('doc.md', '@import part.md\n');
    for (const flags of [[], ['--disable-frontmatter-merge']]) {
      const result = await run(['doc.md', '--stdout', ...flags]);
      expect(result.exitCode).toBe(5);
      expect(result.stderr).toContain(where);
    }
  });

  it('--validate-import-types is gone', async () => {
    write('doc.md', 'x\n');
    expect((await run(['doc.md', '--validate-import-types'])).exitCode).toBe(2);
  });
});

describe('imported text is template text (F15)', () => {
  it('C11: a block that is off leaves nothing', async () => {
    write('part.md', '{{#if active}}\nShown only when active.\n{{/if}}\n\n[Clause]{active}\n');
    write('doc.md', '---\nactive: false\n---\n\nText.\n\n@import part.md\n');
    const { stdout } = await run(['doc.md', '--stdout']);
    expect(stdout).not.toContain('Shown only when active.');
    expect(stdout).not.toContain('{{#if');
    expect(stdout).not.toContain('Clause');

    write('doc.md', '---\nactive: true\n---\n\nText.\n\n@import part.md\n');
    expect((await run(['doc.md', '--stdout'])).stdout).toMatch(/Shown only when active\.\s+Clause/);
  });

  it('C87: a clause says the same in the document and in a file it imports', async () => {
    const clause =
      '{{#each items}}\n- {{upper name}}\n{{/each}}\n\n[Kept]{yes}\n\nl. Head\nll. Sub {{who}}\n\n\\{{who}}\n';
    write('part.md', clause);
    const front = '---\nitems:\n  - name: a\n  - name: b\nyes: true\nwho: W\n---\n\n';
    expect(await render(`${front}@import part.md\n`)).toBe(await render(front + clause));
  });

  it('C87: syntax the document rejects is rejected in an import', async () => {
    write('part.md', '{{upper(name)}}\n');
    expect((await failure('---\nname: n\n---\n@import part.md\n')).code).toBe('TEMPLATE_ERROR');
  });

  it('C87: a nested import is resolved wherever a line holds only that', async () => {
    write('leaf.md', 'Leaf {{who}}\n');
    write('part.md', '{{#if who}}\n@import leaf.md\n{{/if}}\n');
    expect(await render('---\nwho: W\n---\n@import part.md\n')).toBe('Leaf W\n');
  });

  it('a block may open in the document and close after the import', async () => {
    write('part.md', 'Part\n');
    expect(
      await render('---\nshow: false\n---\n{{#if show}}\n@import part.md\n{{/if}}\n\nEnd\n')
    ).toBe('End\n');
  });
});

describe('line endings (F17)', () => {
  it.each([
    ['\\r\\n', '\r\n'],
    ['\\r', '\r'],
  ])('C68: adjacent headers with %s become headers', async (_name, eol) => {
    const { stdout } = await run(['--stdin', '--stdout'], ['l. A', 'll. B', 'll. C', ''].join(eol));
    expect(stdout).not.toContain('\r');
    expect(stdout.match(/^#+ .*$/gm)).toEqual(['# 1. A', '##   1. B', '##   2. C']);
  });

  it('holds for an imported file', async () => {
    write('part.md', '---\r\nx: 1\r\n---\r\nl. A\r\nll. {{x}}\r\n');
    expect(await render('@import part.md\r\n')).toBe('# 1. A\n\n##   1. 1\n');
  });
});

describe('the source map', () => {
  it('names the file and the line each line comes from', () => {
    write('parts/a.md', '﻿---\r\nx: 1\r\n---\r\n\r\nA one\r\n@import b.md\r\nA two\r\n');
    write('parts/b.md', '# Skip\n\n# Take\n\nB one\nB two\n\n');
    const source = { name: 'in/doc.md', text: '' };
    const { content, sourceMap } = assembleDocument(
      '---\ny: 1\n---\n\nTop\n\n@import parts/a.md\nBottom',
      { basePath: dir, source }
    );

    const located = content.split('\n').map((line, n) => [line, locateLine(sourceMap, n + 1)]);
    expect(located).toEqual([
      ['Top', 'in/doc.md:5'],
      ['', 'in/doc.md:6'],
      ['A one', 'in/parts/a.md:5'],
      ['', 'in/parts/a.md:6'],
      ['# Skip', 'in/parts/b.md:1'],
      ['', 'in/parts/b.md:2'],
      ['# Take', 'in/parts/b.md:3'],
      ['', 'in/parts/b.md:4'],
      ['B one', 'in/parts/b.md:5'],
      ['B two', 'in/parts/b.md:6'],
      ['', 'in/parts/a.md:7'],
      ['A two', 'in/parts/a.md:7'],
      ['', 'in/doc.md:8'],
      ['Bottom', 'in/doc.md:8'],
    ]);
    expect(sourceMap.files.map(file => file.name)).toEqual([
      'in/doc.md',
      'in/parts/a.md',
      'in/parts/b.md',
    ]);
    expect(locateLine(sourceMap, 99)).toBe('in/doc.md');
  });

  it('counts the lines of a section in its file, and those of a trace in the directive', () => {
    write('a.md', '# One\n\nx\n\n# Two\n\ny\n');
    const { content, sourceMap } = assembleDocument('@import a.md#Two\n', {
      basePath: dir,
      importTracing: true,
    });
    expect(content.split('\n').map((line, n) => `${locateLine(sourceMap, n + 1)} ${line}`)).toEqual(
      [
        'document:1 <!-- start import: a.md -->',
        'document:1 ',
        'a.md:7 y',
        'document:1 ',
        'document:1 <!-- end import: a.md -->',
        'document:2 ',
      ]
    );
  });

  it('is in the result, also without imports', async () => {
    const { sourceMap } = await processLegalMarkdown('a\n\nb\n', { noImports: true });
    expect(sourceMap.lines.slice(0, 3)).toEqual([
      { file: 0, line: 1 },
      { file: 0, line: 2 },
      { file: 0, line: 3 },
    ]);
  });

  it('locates an image named in an imported file (T34)', async () => {
    write('in/doc.md', 'Text\n\n@import parts/a.md\n');
    write('in/parts/a.md', 'A\n\n![x](../secret.png)\n');
    const result = await run(['in/doc.md', '--docx', 'in/out.docx']);
    expect(result.exitCode).toBe(3);
    expect(result.stderr).toContain('in/parts/a.md:3: "../secret.png"');

    await expect(
      generateDocx('@import parts/a.md\n', path.join(dir, 'out.docx'), {
        basePath: path.join(dir, 'in'),
      })
    ).rejects.toThrow('parts/a.md:3: "../secret.png"');
  });

  it('imported text reaches DOCX', async () => {
    write('part.md', 'Part of {{who}}\n');
    write('doc.md', '---\nwho: W\n---\n@import part.md\n');
    expect((await run(['doc.md', '--docx', './out.docx'])).exitCode).toBe(0);
    const zip = await JSZip.loadAsync(fs.readFileSync(path.join(dir, 'out.docx')));
    expect(await zip.file('word/document.xml')!.async('string')).toContain('Part of W');
  });
});
