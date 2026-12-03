/**
 * @fileoverview T57: every metadata format asked for is written, and the path of
 * `-o` is the one used, or the run stops with a usage error and writes nothing.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { load } from 'js-yaml';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { processLegalMarkdown, type ProcessingOptions } from '../../../src/index.js';
import { InteractiveService } from '../../../src/cli/interactive/service.js';
import { runCli } from './helpers/run-cli-in-process.js';

const doc = (extra = '') => `---\ntitle: T\n${extra}---\n\nText.\n`;

let dir: string;
const at = (name: string) => path.join(dir, name);
/** Every file of the directory, the document aside. */
const files = () =>
  (fs.readdirSync(dir, { recursive: true }) as string[])
    .filter(name => fs.statSync(at(name)).isFile() && name !== 'c.md')
    .map(name => name.split(path.sep).join('/'))
    .sort();
const expectJson = (name: string) =>
  expect(JSON.parse(fs.readFileSync(at(name), 'utf8'))).toMatchObject({ title: 'T' });
const expectYaml = (name: string) => {
  const text = fs.readFileSync(at(name), 'utf8');
  expect(text).not.toMatch(/^\{/);
  expect(load(text)).toMatchObject({ title: 'T' });
};

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t57-export-')));
  fs.writeFileSync(at('c.md'), doc());
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe.each(['file', 'stdin'])('CLI from %s', via => {
  const run = (flags: string[], text = doc()) => {
    fs.writeFileSync(at('c.md'), text);
    return via === 'stdin'
      ? runCli(['--stdin', './o.md', ...flags], { dir, stdin: text })
      : runCli(['c.md', './o.md', ...flags], { dir });
  };
  const writes = async (flags: string[], expected: string[], text?: string) => {
    const result = await run(flags, text);
    expect(result.stderr).not.toContain('[error]');
    expect(result.exitCode).toBe(0);
    expect(files()).toEqual(['o.md', ...expected].sort());
  };
  // The exporter takes a relative path from the process cwd, which the helper cannot move
  const o = (name: string) => ['-o', `${dir}/${name}`];

  it.each(['--export-json', '--export-yaml'])('a file is used as given: %s', async flag => {
    for (const name of ['x.json', 'new/deep/x.yaml', 'x.other']) {
      fs.rmSync(dir, { recursive: true });
      fs.mkdirSync(dir);
      await writes([flag, ...o(name)], [name]);
      if (flag === '--export-json') expectJson(name);
      else expectYaml(name);
    }
  });

  it('a directory: no extension, a final slash, or one that exists', async () => {
    await writes(['--export-json', ...o('out')], ['out/metadata.json']);
    await writes(['--export-yaml', ...o('v1.0/')], ['out/metadata.json', 'v1.0/metadata.yaml']);
    await writes(
      ['--export-json', ...o('v1.0')],
      ['out/metadata.json', 'v1.0/metadata.json', 'v1.0/metadata.yaml']
    );
  });

  it('both formats', async () => {
    const both = ['metadata.json', 'metadata.yaml'].map(name => `d/${name}`);
    await writes(['--export-yaml', '--export-json', ...o('d')], both);
    expectJson('d/metadata.json');
    expectYaml('d/metadata.yaml');
  });

  it('both formats with HTML', async () => {
    const flags = ['--html', '--export-yaml', '--export-json', ...o('d')];
    expect((await run(flags)).exitCode).toBe(0);
    expect(files()).toEqual(['d/metadata.json', 'd/metadata.yaml', 'o.html']);
  });

  it('both formats in one file is a usage error, and nothing is written', async () => {
    const result = await run(['--export-yaml', '--export-json', '--html', ...o('x.json')]);
    expect(result.exitCode).toBe(2);
    expect(result.stderr).toMatch(/USAGE_ERROR: .*x\.json.*directory/);
    expect(files()).toEqual([]);
  });

  it.each([[[]], [['--html']]])(
    'the file of the document is a usage error, and nothing is written (%s)',
    async flags => {
      const name = flags.length > 0 ? 'o.html' : 'o.md';
      const result = await run(['--export-json', ...flags, ...o(name)]);
      expect(result.exitCode).toBe(2);
      expect(result.stderr).toMatch(/USAGE_ERROR: .*document/);
      expect(files()).toEqual([]);
    }
  );

  it('a file wins over the name in the document', async () => {
    const text = doc('meta-json-output: other.json\nmeta-output-path: sub\n');
    await writes(['--export-json', ...o('x.json')], ['x.json'], text);
    expectJson('x.json');
  });

  it('the name in the document is used with a directory', async () => {
    const text = doc('meta-json-output: other.json\n');
    await writes(['--export-json', ...o('d')], ['d/other.json'], text);
  });

  it.each([
    ['--export-yaml', 'meta-json-output: j.json\n', 'metadata.yaml'],
    ['--export-json', 'meta-yaml-output: y.yaml\n', 'metadata.json'],
    ['--export-yaml', 'meta-json-output: j.json\nmeta-yaml-output: y.yaml\n', 'y.yaml'],
    ['--export-json', 'meta-json-output: j.json\nmeta-yaml-output: y.yaml\n', 'j.json'],
    ['--export-json', 'meta-json-output: j.json\nmeta-yaml-output: ../../y.yaml\n', 'j.json'],
  ])('%s writes only that format, whatever the document names (%s)', async (flag, keys, file) => {
    await writes([flag, ...o('d')], [`d/${file}`], doc(keys));
    fs.rmSync(dir, { recursive: true });
    fs.mkdirSync(dir);
    expect((await run([flag, '--html', ...o('d')], doc(keys))).exitCode).toBe(0);
    expect(files()).toEqual([`d/${file}`, 'o.html']);
  });

  it('the library: a format asked for is the only one written', async () => {
    const keys = 'meta-json-output: j.json\nmeta-yaml-output: y.yaml\nmeta-output-path: lib\n';
    const result = await processLegalMarkdown(doc(keys), {
      basePath: dir,
      exportMetadata: true,
      exportFormat: 'json',
    });
    expect(result.exportedFiles).toEqual([path.join(dir, 'lib/j.json')]);
    expect(fs.readdirSync(path.join(dir, 'lib'))).toEqual(['j.json']);
  });

  it('4: the names of the document meet in one file', async () => {
    const text = doc('meta-json-output: same.out\nmeta-yaml-output: same.out\n');
    const result = await run(['--export-json', '--export-yaml', ...o('d')], text);
    expect(result.exitCode).toBe(4);
    expect(result.stderr).toContain('same.out');
    expect(files()).toEqual([]);
  });
});

describe('-o without --export-yaml or --export-json is a usage error', () => {
  it.each([
    ['alone', ['c.md', '-o', 'x.md']],
    ['the long name', ['c.md', '--output-path', 'x.json']],
    ['an empty path', ['c.md', '-o', '']],
    ['with an output', ['c.md', './o.md', '-o', 'x.json']],
    ['with HTML and the Markdown', ['c.md', '--html', '--to-markdown', '-o', 'x.html']],
    ['with --stdout', ['c.md', '--stdout', '-o', 'x.md']],
    ['with --headers', ['c.md', '--headers', '-o', 'x.md']],
    ['from stdin', ['--stdin', './o.md', '-o', 'x.json']],
  ])('%s', async (_name, args) => {
    const result = await runCli(args, { dir, stdin: args[0] === '--stdin' ? doc() : undefined });
    expect(result).toMatchObject({ exitCode: 2, stdout: '' });
    expect(result.stderr).toMatch(
      /USAGE_ERROR: --output-path \(-o\) is the path of the metadata export.*--export-yaml or --export-json/
    );
    expect(files()).toEqual([]);
  });

  it('neither force_commands nor the configuration can give a path', async () => {
    fs.writeFileSync(at('c.md'), doc('force_commands: --output-path x.json -o y.json\n'));
    fs.writeFileSync(at('.legalmdrc.yaml'), 'exportPath: z.json\noutputPath: z.json\n');
    const result = await runCli(['c.md', './o.md'], { dir });
    expect(result.exitCode).toBe(0);
    expect(result.stderr).toContain('Ignored in force_commands: --output-path, -o');
    expect(files()).toEqual(['.legalmdrc.yaml', 'o.md']);
  });
});

describe('library', () => {
  const run = (options: ProcessingOptions, text = doc()) =>
    processLegalMarkdown(text, { basePath: dir, exportMetadata: true, ...options });

  it('exportPath and both formats', async () => {
    const json = await run({ exportFormat: 'json', exportPath: at('x.json') });
    expect(json.exportedFiles).toEqual([at('x.json')]);
    const both = await run({ exportFormat: ['yaml', 'json'], exportPath: at('d') });
    expect(both.exportedFiles).toEqual([at('d/metadata.yaml'), at('d/metadata.json')]);
    expect(files()).toEqual(['d/metadata.json', 'd/metadata.yaml', 'x.json']);
  });

  it('exportPath wins over the name in the document', async () => {
    const text = doc('meta-yaml-output: other.yaml\n');
    const { exportedFiles } = await run({ exportFormat: 'yaml', exportPath: at('x.yaml') }, text);
    expect(exportedFiles).toEqual([at('x.yaml')]);
    expect(files()).toEqual(['x.yaml']);
  });

  it('both formats in one file is an error', async () => {
    await expect(
      run({ exportFormat: ['yaml', 'json'], exportPath: at('x.json') })
    ).rejects.toMatchObject({ code: 'METADATA_EXPORT_ERROR' });
    expect(files()).toEqual([]);
  });
});

it('the interactive UI writes the file it announces', async () => {
  fs.writeFileSync(at('c.md'), doc('meta-yaml-output: other.yaml\n'));
  const service = new InteractiveService({
    inputFile: at('c.md'),
    outputFormats: { html: false, pdf: false, docx: false, markdown: false, metadata: true },
    processingOptions: { debug: false, fieldTracking: false, highlight: false },
    archiveOptions: { enabled: false },
    outputFilename: path.relative(process.cwd(), at('Deal')),
  } as never);
  const planned = service.plan(at('c.md')).files;
  const { outputFiles } = await service.processFile(at('c.md'));
  expect(outputFiles).toEqual(planned);
  expect(outputFiles.every(file => fs.existsSync(file))).toBe(true);
});
