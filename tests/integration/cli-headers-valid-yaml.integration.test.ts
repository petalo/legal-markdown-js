/**
 * F67: `--headers` writes a source whose front matter is valid YAML, keeps the
 * header formats the document already has and adds only what is missing.
 * Behaviour is checked through the CLI service, with a file and with stdin.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { load } from 'js-yaml';
import { CliService } from '../../src/cli/service';
import { parseYamlFrontMatter } from '../../src/core/parsers/yaml-parser';

const SOURCE = `---
title: "Contract \\"Alpha\\""
client: 'O''Brien: "the" client'
date: 2024-01-15
level-1: "Article %n."
level-2: 'Section %n.'
level-style: "legal"
---

l. Introduction
ll. Terms
`;

function frontMatter(output: string): Record<string, unknown> {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(output);
  expect(match, 'the output starts with a front matter block').not.toBeNull();
  return load(match![1]) as Record<string, unknown>;
}

describe('--headers writes valid YAML and keeps what the document defines (F67)', () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'lmd-t36-'));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const run = async (via: 'stdin' | 'file', source: string) => {
    const service = new CliService({ autoPopulateHeaders: true });
    if (via === 'stdin') return (await service.processStdin(source)).content;
    const file = path.join(dir, `doc-${Math.random().toString(36).slice(2)}.md`);
    writeFileSync(file, source);
    return (await service.processFile(file)).content;
  };

  for (const via of ['stdin', 'file'] as const) {
    describe(`with ${via}`, () => {
      it('output re-parses as YAML and keeps custom level-1 and level-2', async () => {
        const out = await run(via, SOURCE);
        const meta = frontMatter(out);
        expect(meta['level-1']).toBe('Article %n.');
        expect(meta['level-2']).toBe('Section %n.');
        expect(meta['level-3']).toBe('%n.');
        expect(meta['level-9']).toBe('%n.');
      });

      it('keeps every other value exactly, quotes and dates included', async () => {
        const out = await run(via, SOURCE);
        const meta = frontMatter(out);
        const original = load(SOURCE.split('---')[1]) as Record<string, unknown>;
        expect(meta.title).toBe('Contract "Alpha"');
        expect(meta.client).toBe('O\'Brien: "the" client');
        expect(meta.date).toEqual(original.date);
        expect(meta['level-style']).toBe('legal');
        expect(out.endsWith('l. Introduction\nll. Terms\n')).toBe(true);
      });

      it('parses with the project parser and fails on nothing', async () => {
        const out = await run(via, SOURCE);
        expect(() => parseYamlFrontMatter(out, true)).not.toThrow();
        expect(parseYamlFrontMatter(out, true).metadata['level-1']).toBe('Article %n.');
      });

      it('is idempotent: a second run changes nothing', async () => {
        const once = await run(via, SOURCE);
        expect(await run(via, once)).toBe(once);
      });
    });
  }

  it('file and stdin give the same output', async () => {
    expect(await run('file', SOURCE)).toBe(await run('stdin', SOURCE));
  });

  it('a level whose value is empty or has quotes in it is not replaced nor duplicated', async () => {
    const out = await run('stdin', '---\nlevel-1: ""\nlevel-2: \'He said "a"\'\n---\n\nl. A\n');
    const meta = frontMatter(out);
    expect(meta['level-1']).toBe('');
    expect(meta['level-2']).toBe('He said "a"');
    expect(out.match(/^level-1:/gm)).toHaveLength(1);
  });

  it('keeps comments and @today of the source untouched', async () => {
    const source = '---\n# my note\nsigned: @today\nlevel-1: "Art. %n."\n---\n\nl. A\n';
    const out = await run('stdin', source);
    expect(out).toContain('# my note\nsigned: @today\nlevel-1: "Art. %n."\n');
  });

  it('keeps CRLF line endings of the source', async () => {
    const out = await run('stdin', '---\r\nlevel-1: "A %n."\r\n---\r\n\r\nl. A\r\n');
    expect(out.replace(/\r\n/g, '')).not.toContain('\n');
    expect(frontMatter(out.replace(/\r\n/g, '\n'))['level-1']).toBe('A %n.');
  });

  it('invalid YAML is an error, the source is never replaced by defaults', async () => {
    await expect(
      run('stdin', '---\nlevel-1: "Article 1.\ninvalid: yaml: content\n---\n\nl. A\n')
    ).rejects.toThrow(/YAML/);
  });

  it('a document with no front matter gets a valid block', async () => {
    const out = await run('stdin', 'l. A\n');
    expect(frontMatter(out)['level-1']).toBe('%n.');
    expect(out.endsWith('---\n\nl. A\n')).toBe(true);
  });
});
