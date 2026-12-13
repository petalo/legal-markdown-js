/**
 * F37 (T12): the directory part of an output path is respected for every format.
 *
 * Runs the real CLI in-process against a throw-away directory. `paths.output`
 * (DEFAULT_OUTPUT_DIR) only applies to output names that carry no directory.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCli } from './helpers/run-cli-in-process.js';

let dir: string;
const file = (...p: string[]) => path.join(dir, ...p);
const run = (args: string[]) => runCli(args, { dir });

const TEMPLATE = `---
title: Service Agreement
client: Acme Corp
---

l. Services
{{client}} will pay the fee.
`;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t12-'));
  fs.writeFileSync(file('contract.md'), TEMPLATE);
});

afterEach(() => {
  delete process.env.DEFAULT_OUTPUT_DIR;
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('F37: output path directories', () => {
  it('P6: --html writes to sub/dir/out3.html and creates the directories', async () => {
    const result = await run(['contract.md', 'sub/dir/out3.html', '--html']);

    expect(result.exitCode).toBe(0);
    expect(fs.existsSync(file('sub', 'dir', 'out3.html'))).toBe(true);
    expect(fs.existsSync(file('out3.html'))).toBe(false);
  });

  it('--docx writes to the directory given', async () => {
    const result = await run(['contract.md', 'build/out.docx', '--docx']);

    expect(result.exitCode).toBe(0);
    expect(fs.existsSync(file('build', 'out.docx'))).toBe(true);
    expect(fs.existsSync(file('out.docx'))).toBe(false);
  });

  it('Markdown output honours the directory and creates it', async () => {
    const result = await run(['contract.md', 'build/md/out.md']);

    expect(result.exitCode).toBe(0);
    expect(fs.readFileSync(file('build', 'md', 'out.md'), 'utf8')).toContain('Services');
  });

  it('a ./-relative path is relative to the cwd, not to paths.output', async () => {
    process.env.DEFAULT_OUTPUT_DIR = 'dist';
    const result = await run(['contract.md', './here/out.html', '--html']);

    expect(result.exitCode).toBe(0);
    expect(fs.existsSync(file('here', 'out.html'))).toBe(true);
    expect(fs.existsSync(file('dist', 'out.html'))).toBe(false);
  });

  it('a path with a directory ignores paths.output (no stacking)', async () => {
    process.env.DEFAULT_OUTPUT_DIR = 'dist';
    const result = await run(['contract.md', 'build/out.md']);

    expect(result.exitCode).toBe(0);
    expect(fs.existsSync(file('build', 'out.md'))).toBe(true);
    expect(fs.existsSync(file('dist', 'build', 'out.md'))).toBe(false);
  });

  it('a bare name still goes to paths.output', async () => {
    process.env.DEFAULT_OUTPUT_DIR = 'dist';
    const html = await run(['contract.md', 'out.html', '--html']);
    const md = await run(['contract.md', 'out.md']);

    expect(html.exitCode).toBe(0);
    expect(md.exitCode).toBe(0);
    expect(fs.existsSync(file('dist', 'out.html'))).toBe(true);
    expect(fs.existsSync(file('dist', 'out.md'))).toBe(true);
  });

  it('an absolute path is respected', async () => {
    const target = file('abs', 'out.html');
    const result = await run(['contract.md', target, '--html']);

    expect(result.exitCode).toBe(0);
    expect(fs.existsSync(target)).toBe(true);
  });

  it('T11 guard: a relative path with a directory that resolves to the input is refused', async () => {
    fs.mkdirSync(file('sub'));
    const before = fs.readFileSync(file('contract.md'), 'utf8');

    for (const args of [
      ['contract.md', 'sub/../contract.md'],
      ['contract.md', './contract.md'],
      ['contract.md', 'sub/../contract.md', '--html', '--to-markdown'],
    ]) {
      const result = await run(args);
      expect(result.exitCode, args.join(' ')).toBe(4);
    }
    expect(fs.readFileSync(file('contract.md'), 'utf8')).toBe(before);
  });
});
