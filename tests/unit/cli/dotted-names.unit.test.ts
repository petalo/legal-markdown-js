/**
 * T66: only a document extension is taken off a name; any other dot is part of it.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCli } from './helpers/run-cli-in-process.js';
import { generateDocxVersions } from '../../../src/index.js';
import { ArchiveManager } from '../../../src/utils/archive-manager.js';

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

describe('names with dots', () => {
  it.each([
    ['contract v1.2', ['--html'], ['contract v1.2.html']],
    ['contract v1.2.pdf', ['--html'], ['contract v1.2.html']],
    ['contract v1.2.PDF', ['--html'], ['contract v1.2.html']],
    ['x.Htm', ['--html'], ['x.html']],
    ['x.txt', ['--html'], ['x.html']],
    ['x.markdown', ['--html'], ['x.html']],
    ['x.md.html', ['--html'], ['x.md.html']],
    ['a.b', ['--html', '--docx'], ['a.b.docx', 'a.b.html']],
    ['a.b', ['--html', '--to-markdown'], ['a.b.html', 'a.b.md']],
    ['v1.2', ['--html', '--highlight'], ['v1.2.HIGHLIGHT.html', 'v1.2.html']],
    ['sub.d/v1.2', ['--docx'], [path.join('sub.d', 'v1.2.docx')]],
    ['contract v1.2', [], ['contract v1.2']],
    ['.md', ['--html'], ['.md.html']],
  ])('second argument %j %j', async (name, flags, expected) => {
    await run('a.md', name, ...flags);
    expect(files()).toEqual(expected);
  });

  it('two versions are two files', async () => {
    await run('a.md', 'contract v1.2', '--html');
    await run('a.md', 'contract v1.3', '--html');
    expect(files()).toEqual(['contract v1.2.html', 'contract v1.3.html']);
  });

  it.each([
    ['contract v1.2', 'contract v1.2'],
    ['contract v1.2.PDF', 'contract v1.2'],
    ['notes.txt', 'notes'],
  ])('--output-name %j', async (name, base) => {
    write('a.md', `force_commands: --html --highlight --output-name "${name}"\n`);
    await run('a.md');
    expect(files()).toEqual([`${base}.HIGHLIGHT.html`, `${base}.html`]);
  });

  it.each([
    ['in v1.2', 'in v1.2'],
    ['in v1.2.md', 'in v1.2'],
    ['in.foo', 'in.foo'],
    ['in.txt', 'in'],
  ])('name of the input %j', async (input, base) => {
    write(input);
    await run(input, '--html', '--to-markdown');
    expect(files()).toEqual([`${base}.html`, `${base}.processed.md`, input].sort());
  });

  it('the name is the default title, whole', async () => {
    fs.writeFileSync(at('a.md'), 'Text.\n');
    await run('a.md', 'contract v1.2', '--html');
    expect(fs.readFileSync(at('contract v1.2.html'), 'utf8')).toContain(
      '<title>contract v1.2</title>'
    );
  });

  it('a name whose output would be the input is refused', async () => {
    write('v1.2.md');
    const result = await runCli(['v1.2.md', 'v1.2', '--html', '--to-markdown'], { dir });
    expect(result.exitCode).toBe(4);
    expect(files()).toEqual(['v1.2.md']);
  });

  it('the metadata export takes no part of a name', async () => {
    await run('a.md', 'v1.2', '--html', '--export-json', '-o', at('v1.2'));
    expect(files()).toEqual(['v1.2', 'v1.2.html']);
    const clash = await runCli(['a.md', 'v1.3', '--html', '--export-json', '-o', at('v1.3.html')], {
      dir,
    });
    expect(clash.exitCode).toBe(2);
  });

  it('archiving keeps every name apart, also against one that is there', async () => {
    for (const name of ['in v1.2', 'in v1.3', 'in v1.2']) {
      write(name);
      await run(name, 'o.md', '--archive-source', at('ar'));
    }
    expect(fs.readdirSync(at('ar')).sort()).toEqual([
      'in v1.2.ORIGINAL',
      'in v1.2.ORIGINAL_1',
      'in v1.2.PROCESSED',
      'in v1.2.PROCESSED_1',
      'in v1.3.ORIGINAL',
      'in v1.3.PROCESSED',
    ]);
  });

  it('archiving an unchanged document keeps its whole name on conflict', async () => {
    for (let i = 0; i < 2; i++) {
      write('in v1.2');
      await new ArchiveManager().archiveFile(at('in v1.2'), { archiveDir: at('ar') });
    }
    expect(fs.readdirSync(at('ar')).sort()).toEqual(['in v1.2', 'in v1.2_1']);
  });

  it('the library adds HIGHLIGHT after the whole name', async () => {
    await generateDocxVersions('Text.\n', at('contract v1.2'));
    await generateDocxVersions('Text.\n', at('contract v1.2.DOCX'));
    expect(files()).toEqual([
      'contract v1.2',
      'contract v1.2.DOCX',
      'contract v1.2.HIGHLIGHT',
      'contract v1.2.HIGHLIGHT.DOCX',
    ]);
  });
});
