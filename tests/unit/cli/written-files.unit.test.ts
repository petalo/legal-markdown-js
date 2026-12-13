/**
 * T66: every file a run writes is listed, and nothing that was not written.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCli } from './helpers/run-cli-in-process.js';

let dir: string;
const at = (name: string) => path.join(dir, name);
const write = (name: string, matter = '') =>
  fs.writeFileSync(at(name), `---\ntitle: T\n${matter}---\n\nHello {{client}}.\n`);
const files = () =>
  (fs.readdirSync(dir, { recursive: true }) as string[])
    .filter(name => fs.statSync(at(name)).isFile() && name !== 'a.md')
    .sort();
const run = async (...args: string[]) => {
  const result = await runCli(args, { dir });
  expect(result.stderr).not.toContain('[error]');
  expect(result.exitCode).toBe(0);
  return result;
};

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t66-')));
  write('a.md');
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('list of written files', () => {
  const both = ['--export-yaml', '--export-json'];
  it.each([
    ['Markdown', ['o.md', ...both]],
    ['HTML', ['o', '--html', ...both]],
    ['HTML and Markdown', ['o', '--html', '--to-markdown', ...both]],
    ['highlight', ['o', '--html', '--docx', '--highlight', '--to-markdown', ...both]],
    ['a name with HIGHLIGHT', ['o.HIGHLIGHT', '--html', '--highlight', '--export-json']],
    ['stdout', ['--stdout', ...both]],
    ['HTML on stdout', ['--html', '--stdout', '--to-markdown', ...both]],
    ['HTML on stdout, no Markdown', ['--html', '--stdout', '--export-json']],
  ])('%s', async (_name, args) => {
    const { stderr } = await run('a.md', ...args, '-o', at('meta'));
    const listed = stderr
      .split('\n')
      .map(line => line.replace(/^\[ok\] (?:Output written to|Exported files): /, '').trim())
      .flatMap(line => line.split(', '))
      .filter(line => path.isAbsolute(line));
    expect(listed.sort()).toEqual(files().map(at).sort());
    expect(listed.some(file => file.endsWith('metadata.json'))).toBe(true);
  });

  it('a document that names its metadata file without an extension', async () => {
    write('a.md', 'meta-json-output: data\n');
    const { stderr } = await run('a.md', 'o', '--html', '--highlight', '--export-json');
    expect(stderr).toContain(at('data'));
    expect(fs.existsSync(at('data'))).toBe(true);
  });
});
