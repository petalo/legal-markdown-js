/**
 * @fileoverview T57: `--headers` reads the front matter exactly as normal
 * processing does. What the second accepts the first accepts, and what it
 * writes is accepted again with the same values.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseYamlFrontMatter, processLegalMarkdown } from '../../../src/index.js';
import { runCli } from './helpers/run-cli-in-process.js';

let dir: string;
beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t57-headers-')));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const VARIANTS = ['file', 'stdout', 'output file', 'stdin', 'stdin to a file'] as const;

/** Runs `--headers` and returns what it wrote, wherever it went. */
async function headers(variant: (typeof VARIANTS)[number], text: string) {
  fs.writeFileSync(path.join(dir, 'a.md'), text);
  const args = {
    file: ['a.md', '--headers'],
    stdout: ['a.md', '--headers', '--stdout'],
    'output file': ['a.md', './o.md', '--headers'],
    stdin: ['--stdin', '--headers'],
    'stdin to a file': ['--stdin', './o.md', '--headers'],
  }[variant];
  const stdin = variant.startsWith('stdin') ? text : undefined;
  const run = await runCli(args, { dir, stdin });
  const out = path.join(dir, 'o.md');
  return { ...run, written: fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : run.stdout };
}

const ACCEPTED: [string, string][] = [
  ['@today in a flow mapping', '{ a: @today }'],
  ['@today with a format', '{ a: @today[legal], b: [@today, x] }'],
  ['@today inside a quoted text', "{ a: 'on @today, and later' }"],
  ['a calendar date in a flow mapping', '{ a: 2025-01-15 }'],
  ['a comment before the flow mapping', '# formats\n{ a: 1, b: @today }'],
  ['a flow mapping with a tag', '!!map { a: @today }'],
  ['an indented mapping', '  a: @today\n  b: 2'],
  ['an indented mapping with a comment at the margin', '# c\n  a: 1'],
  ['an ordinary mapping', 'a: @today\nb: 2025-01-15'],
  ['a document end marker', 'a: 1\n...'],
];

describe.each(VARIANTS)('--headers with %s', variant => {
  it.each(ACCEPTED)('%s', async (_name, yaml) => {
    const source = `---\n${yaml}\n---\n\nl. Title\n`;
    const before = parseYamlFrontMatter(source).metadata;
    await processLegalMarkdown(source);

    const run = await headers(variant, source);

    expect(run.stderr).not.toContain('[error]');
    expect(run.exitCode).toBe(0);
    const after = parseYamlFrontMatter(run.written).metadata;
    expect(after).toMatchObject(before);
    expect(after['level-9']).toBe('%n.');
    expect(run.written).toContain('l. Title');
    // The token is kept: the date is not frozen on the day of the command
    if (yaml.includes('@today')) expect(run.written).toContain('@today');
  });

  it.each([
    ['an unclosed flow mapping', '{ a: @today'],
    ['an unclosed list', 'title: [unclosed'],
    ['a list', '- a\n- b'],
    ['an impossible date', '{ a: 2025-02-30 }'],
    ['a format with no date token', '{ a: @today[zzz] }'],
    ['a duplicated key', '{ a: 1, a: 2 }'],
  ])('an invalid front matter exits with 5: %s', async (_name, yaml) => {
    const source = `---\n${yaml}\n---\n\nl. Title\n`;
    expect(() => parseYamlFrontMatter(source)).toThrow('Invalid YAML');

    const run = await headers(variant, source);

    expect(run.exitCode).toBe(5);
    expect(run.stderr).toContain('YAML_PARSING_ERROR');
    expect(run.stderr).toContain(variant.startsWith('stdin') ? '"stdin"' : '"a.md"');
    expect(run.stdout).toBe('');
    expect(fs.existsSync(path.join(dir, 'o.md'))).toBe(false);
  });
});
