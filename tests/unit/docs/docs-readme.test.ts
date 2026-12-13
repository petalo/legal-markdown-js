/**
 * Docs test (T63): the first example of README.md (Quick Start) prints what
 * the README shows.
 *
 * The table of the Quick Start holds three blocks: the input (`contract.md`),
 * the Markdown that `legal-md contract.md output.md` writes, and the body of
 * the HTML that `legal-md contract.md --html` writes. This test runs those two
 * commands in an empty directory and compares the files with the blocks, line
 * by line (blank lines and the indentation of the HTML body aside).
 */
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(__dirname, '../../..');
const CLI = join(ROOT, 'src/cli/index.ts');
const TSX = join(ROOT, 'node_modules/tsx/dist/loader.mjs');

const ENTITIES: Record<string, string> = {
  '&#35;': '#',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&amp;': '&',
};

const decode = (html: string): string =>
  html.replace(/&#35;|&lt;|&gt;|&quot;|&#39;|&amp;/g, entity => ENTITIES[entity]);

/** The `<pre><code>` blocks of the first table after the Quick Start heading, decoded */
function quickStartBlocks(readme: string): string[] {
  const start = readme.indexOf('## Quick Start');
  const table = /<table>[\s\S]*?<\/table>/.exec(readme.slice(start));
  if (start < 0 || !table) return [];
  return [...table[0].matchAll(/<pre><code[^>]*>([\s\S]*?)<\/code><\/pre>/g)].map(m =>
    decode(m[1])
  );
}

const lines = (text: string, keepBlank: boolean): string[] =>
  text
    .split('\n')
    .map(line => line.trim())
    .filter(line => keepBlank || line !== '');

function run(dir: string, args: string[]): void {
  const res = spawnSync(process.execPath, ['--import', TSX, CLI, ...args], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, HOME: dir, NO_COLOR: '1' },
  });
  expect(res.status, `legal-md ${args.join(' ')}\n${res.stdout}\n${res.stderr}`).toBe(0);
}

describe('docs: the Quick Start example of README.md', () => {
  const blocks = quickStartBlocks(readFileSync(join(ROOT, 'README.md'), 'utf8'));

  it('shows an input, the Markdown and the HTML', () => {
    expect(blocks).toHaveLength(3);
    expect(blocks[0]).toContain('l. Parties');
  });

  it('`legal-md contract.md output.md` writes the Markdown that the README shows', () => {
    const dir = mkdtempSync(join(tmpdir(), 'docs-readme-'));
    try {
      writeFileSync(join(dir, 'contract.md'), blocks[0].trim() + '\n');
      run(dir, ['contract.md', 'output.md']);
      const written = readFileSync(join(dir, 'output.md'), 'utf8');
      // Blank lines and the spaces that indent a level count: they are the output
      expect(written.trim().split('\n')).toEqual(blocks[1].trim().split('\n'));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('`legal-md contract.md --html` writes the body that the README shows', () => {
    const dir = mkdtempSync(join(tmpdir(), 'docs-readme-'));
    try {
      writeFileSync(join(dir, 'contract.md'), blocks[0].trim() + '\n');
      run(dir, ['contract.md', '--html']);
      const html = readFileSync(join(dir, 'contract.html'), 'utf8');
      const body = /<body[^>]*>([\s\S]*?)<\/body>/.exec(html)?.[1] ?? '';
      expect(lines(body, false)).toEqual(lines(blocks[2], false));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
