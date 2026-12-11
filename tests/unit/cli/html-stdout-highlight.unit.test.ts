/**
 * @fileoverview T57: `--html --highlight --stdout` prints the review variant,
 * with no file written. Without `--highlight` the output is the clean variant.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCli } from './helpers/run-cli-in-process.js';

const DOC = '---\nclient: Acme\n---\n\nHi {{client}} and {{missing}}.\n';

let dir: string;
const read = (name: string) => fs.readFileSync(path.join(dir, name), 'utf8');
beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t57-stdout-')));
  fs.writeFileSync(path.join(dir, 'c.md'), DOC);
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe.each(['file', 'stdin'])('from %s', via => {
  const run = (flags: string[]) =>
    via === 'stdin'
      ? runCli(['--stdin', '--html', '--stdout', ...flags], { dir, stdin: DOC })
      : runCli(['c.md', '--html', '--stdout', ...flags], { dir });

  it('prints the review variant and writes no file', async () => {
    const { exitCode, stdout } = await run(['--highlight', '--title', 'T']);
    expect(exitCode).toBe(0);
    expect(stdout).toMatch(
      /<span class="legal-field imported-value" data-field="client">Acme<\/span>/
    );
    expect(stdout).toContain('missing-value');
    expect(fs.readdirSync(dir)).toEqual(['c.md']);
  });

  it('prints the clean variant without --highlight', async () => {
    const { stdout } = await run([]);
    expect(stdout).toContain('Hi Acme and {{missing}}.');
    expect(stdout).not.toContain('data-field');
    expect(fs.readdirSync(dir)).toEqual(['c.md']);
  });
});

it('prints the same text as the .HIGHLIGHT file', async () => {
  const { stdout } = await runCli(['c.md', '--html', '--highlight', '--stdout'], { dir });
  await runCli(['c.md', '--html', '--highlight'], { dir });
  expect(stdout).toBe(read('c.HIGHLIGHT.html'));
  expect(read('c.html')).not.toContain('data-field');
});

it('with --to-markdown only the Markdown is written', async () => {
  const flags = ['c.md', '--html', '--highlight', '--stdout', '--to-markdown'];
  const { stdout } = await runCli(flags, { dir });
  expect(stdout).toContain('data-field="client"');
  expect(fs.readdirSync(dir).sort()).toEqual(['c.md', 'c.processed.md']);
});

it('the default of the configuration and force_commands count as --highlight', async () => {
  const forced = DOC.replace('---\n\n', 'force_commands: --highlight\n---\n\n');
  const run = (stdin: string) => runCli(['--stdin', '--html', '--stdout'], { dir, stdin });
  expect((await run(forced)).stdout).toContain('data-field="client"');
  fs.writeFileSync(path.join(dir, '.legalmdrc.yaml'), 'processing:\n  highlight: true\n');
  expect((await run(DOC)).stdout).toContain('data-field="client"');
});
