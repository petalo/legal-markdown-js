/**
 * @fileoverview Path confinement (F4, F5 and the local half of F65): a document
 * reaches nothing outside its directory and the configured roots. Exercised
 * through the real CLI program and through the library.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { processLegalMarkdown } from '../../../src/index.js';
import { exportMetadata } from '../../../src/core/exporters/metadata-exporter.js';
import { DocxGenerator } from '../../../src/extensions/generators/docx-generator.js';
import { validateConfig } from '../../../src/config/schema.js';
import {
  canonicalPath,
  locateInSource,
  resolveWithinRoots,
} from '../../../src/utils/path-confinement.js';
import { runCli } from './helpers/run-cli-in-process.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

let top: string;
let dir: string;
const at = (name: string) => path.join(top, name);
const write = (name: string, content: string | Buffer) => {
  fs.mkdirSync(path.dirname(at(name)), { recursive: true });
  fs.writeFileSync(at(name), content);
};
const read = (name: string) => fs.readFileSync(at(name), 'utf8');
/** Runs in `in/` */
const run = (args: string[], stdin?: string) => runCli(args, { dir, stdin });
const error = (stderr: string) => stderr.split('\n').find(l => l.startsWith('[error]')) ?? '';
const media = async (name: string) =>
  Object.values((await JSZip.loadAsync(fs.readFileSync(at(name)))).files).filter(
    f => f.name.startsWith('word/media/') && !f.dir
  );

beforeEach(() => {
  top = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-confine-'));
  dir = at('in');
  fs.mkdirSync(dir);
});

afterEach(() => {
  fs.rmSync(top, { recursive: true, force: true });
});

describe('resolveWithinRoots', () => {
  it('accepts a root, what is under it and names that start with two dots', () => {
    expect(resolveWithinRoots('.', [dir])).toBe(canonicalPath(dir));
    expect(resolveWithinRoots('a/../..b.md', [dir])).toBe(canonicalPath(at('in/..b.md')));
    expect(resolveWithinRoots(at('other/x'), [dir, at('other')])).toBe(
      canonicalPath(at('other/x'))
    );
  });

  it('rejects the parent, a sibling with the same prefix and absolute paths', () => {
    for (const target of ['..', '../x', at('in-other/x'), '/etc/hosts']) {
      expect(resolveWithinRoots(target, [dir]), target).toBeNull();
    }
  });

  it('follows symbolic links, dangling and circular ones included', () => {
    write('secret.md', 'x');
    fs.symlinkSync(at('secret.md'), at('in/link.md'));
    fs.symlinkSync('../missing.json', at('in/dangling.json'));
    fs.symlinkSync('..', at('in/up'));
    fs.symlinkSync('loop', at('in/loop'));
    fs.mkdirSync(at('in/real'));
    fs.symlinkSync('real', at('in/alias'));

    expect(resolveWithinRoots('link.md', [dir])).toBeNull();
    expect(resolveWithinRoots('dangling.json', [dir])).toBeNull();
    expect(resolveWithinRoots('up/new.json', [dir])).toBeNull();
    expect(resolveWithinRoots('alias/new.json', [dir])).toBe(canonicalPath(at('in/real/new.json')));
    expect(resolveWithinRoots('loop', [dir])).toBe(canonicalPath(dir) + '/loop');
  });

  it('follows a dangling link whose own directory is reached through a link', () => {
    fs.mkdirSync(at('real/sub'), { recursive: true });
    fs.symlinkSync(at('real/sub'), at('in/alias'));
    fs.symlinkSync('../new.json', at('real/sub/out.json'));

    expect(canonicalPath(at('in/alias/out.json'))).toBe(canonicalPath(at('real/new.json')));
  });

  it('locates a text in the document, or names the document alone', () => {
    const source = { name: 'a.md', text: 'x\r\n@import ../b.md\r\n' };
    expect(locateInSource(source, '@import ../b.md')).toBe('a.md:2');
    expect(locateInSource(source, 'nope')).toBe('a.md');
    expect(locateInSource(undefined, 'x')).toBe('document');
  });
});

describe('imports (F5)', () => {
  beforeEach(() => write('secret.md', 'CANARY-OUTSIDE\n'));

  it.each([
    ['a parent path', () => '../secret.md'],
    ['an absolute path', () => at('secret.md')],
    ['/etc/hosts', () => '/etc/hosts'],
    ['a parent path that does not exist', () => '../nope.md'],
  ])('3: %s, naming file, line and paths.imports', async (_name, target) => {
    write('in/doc.md', `---\ntitle: T\n---\n\nText.\n\n@import ${target()}\n`);

    for (const format of [[], ['--html']]) {
      const result = await run(['doc.md', '--stdout', ...format]);
      expect(result.exitCode).toBe(3);
      expect(result.stdout).not.toContain('CANARY-OUTSIDE');
      expect(error(result.stderr)).toContain('doc.md:7: @import ');
      expect(error(result.stderr)).toContain('paths.imports');
    }
  });

  it('3: a symbolic link that leaves the directory', async () => {
    fs.symlinkSync(at('secret.md'), at('in/inside.md'));
    write('in/doc.md', '@import inside.md\n');

    expect((await run(['doc.md', '--stdout'])).exitCode).toBe(3);
  });

  it('3: a nested import, naming the imported file', async () => {
    write('in/doc.md', '@import parts/a.md\n');
    write('in/parts/a.md', 'A.\n\n@import ../../secret.md\n');

    const result = await run(['doc.md', '--stdout']);
    expect(result.exitCode).toBe(3);
    expect(error(result.stderr)).toContain('a.md:3: @import ../../secret.md');
  });

  it('a nested import may go back to the directory of the document', async () => {
    write('in/doc.md', '@import parts/a.md\n');
    write('in/parts/a.md', '@import ../b.md\n');
    write('in/b.md', 'BACK\n');

    expect((await run(['doc.md', '--stdout'])).stdout).toContain('BACK');
  });

  it('3: from stdin, where the document directory is the cwd', async () => {
    write('in/ok.md', 'INSIDE\n');

    for (const format of [[], ['--html']]) {
      expect((await run(['--stdin', '--stdout', ...format], '@import ok.md\n')).stdout).toContain(
        'INSIDE'
      );
      const rejected = await run(['--stdin', '--stdout', ...format], '@import ../secret.md\n');
      expect(rejected.exitCode).toBe(3);
      expect(error(rejected.stderr)).toContain('stdin:1: @import ../secret.md');
    }
  });

  it('paths.imports and --import-root allow it, absolute paths included', async () => {
    write('shared/terms.md', 'TERMS\n');
    write('more/extra.md', 'EXTRA\n');
    write('in/doc.md', `@import ../shared/terms.md\n\n@import ${at('more/extra.md')}\n`);

    expect((await run(['doc.md', '--stdout', '--import-root', '../shared'])).exitCode).toBe(3);

    const flags = ['--import-root', at('shared'), '--import-root', at('more')];
    expect((await run(['doc.md', '--stdout', ...flags])).stdout).toMatch(/TERMS[^]*EXTRA/);

    write('in/.legalmdrc.yaml', 'paths:\n  imports:\n    - ../shared\n');
    const mixed = await run(['doc.md', '--stdout', '--import-root', at('more')]);
    expect(mixed.stdout).toMatch(/TERMS[^]*EXTRA/);
  });

  it('the library throws a typed error and honours importRoots', async () => {
    const doc = 'A\n\n@import ../secret.md\n';

    await expect(processLegalMarkdown(doc, { basePath: dir })).rejects.toMatchObject({
      code: 'IMPORT_PROCESSING_ERROR',
      message: expect.stringContaining('document:3: @import ../secret.md'),
    });
    const { content } = await processLegalMarkdown(doc, { basePath: dir, importRoots: [top] });
    expect(content).toContain('CANARY-OUTSIDE');
  });

  it('paths.imports must be a list of directories', () => {
    expect(validateConfig({ paths: { imports: [' a '] } }).paths.imports).toEqual(['a']);
    expect(validateConfig({}).paths.imports).toEqual([]);
    for (const imports of ['a', [1], ['']]) {
      expect(() => validateConfig({ paths: { imports } })).toThrow('paths.imports');
    }
  });
});

describe('metadata export (F4)', () => {
  const doc = (frontmatter: string) => `---\ntitle: T\n${frontmatter}\n---\n\nx\n`;

  beforeEach(() => {
    write('victim/settings.json', '{"keep":1}');
    write('victim/existing.yaml', 'keep: 1\n');
  });

  it.each(['--export-yaml', '--export-json'])('a document cannot turn it on (%s)', async flag => {
    const text = doc(
      `force_commands: ${flag}\nmeta-yaml-output: ../victim/existing.yaml\nmeta-json-output: ../victim/settings.json`
    );
    write('in/a.md', text);

    for (const format of [[], ['--html']]) {
      expect((await run(['a.md', './out.md', ...format])).exitCode).toBe(0);
    }
    expect((await processLegalMarkdown(text, { basePath: dir })).exportedFiles).toBeUndefined();
    expect(read('victim/existing.yaml')).toBe('keep: 1\n');
    expect(read('victim/settings.json')).toBe('{"keep":1}');
    expect(fs.readdirSync(at('victim'))).toHaveLength(2);
    expect(fs.readdirSync(top).sort()).toEqual(['in', 'victim']);
  });

  it.each([
    ['meta-json-output: ../victim/settings.json', 'a.md:3: meta-json-output'],
    ['meta-output-path: ../victim\nmeta-json-output: settings.json', 'a.md:3: meta-output-path'],
    ['meta-output-path: ../victim', 'a.md:3: meta-output-path'],
    ['meta-yaml-output: ../victim/existing.yaml', 'a.md:3: meta-yaml-output'],
    ['meta-json-output: dangling.json', 'a.md:3: meta-json-output'],
  ])('4: with the format of %s', async (frontmatter, named) => {
    const flag = frontmatter.includes('meta-yaml') ? '--export-yaml' : '--export-json';
    fs.symlinkSync(at('victim/new.json'), at('in/dangling.json'));
    write('in/a.md', doc(frontmatter));

    const result = await run(['a.md', './out.md', flag]);
    expect(result.exitCode).toBe(4);
    expect(error(result.stderr)).toContain(named);
    expect(error(result.stderr)).toContain('paths.imports');
    expect(read('victim/settings.json')).toBe('{"keep":1}');
    expect(read('victim/existing.yaml')).toBe('keep: 1\n');
    expect(fs.readdirSync(at('victim'))).toHaveLength(2);
  });

  it('4: an output that is the document itself', async () => {
    write('in/a.md', doc('meta-json-output: a.md'));
    const before = read('in/a.md');

    expect((await run(['a.md', './out.md', '--export-json'])).exitCode).toBe(4);
    expect(read('in/a.md')).toBe(before);
  });

  it('nothing is written when one of two outputs is rejected', async () => {
    write('in/a.md', doc('meta-yaml-output: ok.yaml\nmeta-json-output: ../victim/new.json'));

    expect((await run(['a.md', './out.md', '--export-json', '--export-yaml'])).exitCode).toBe(4);
    expect(fs.existsSync(at('in/ok.yaml'))).toBe(false);
  });

  it('a name inside the directory, or inside a configured root, is written', async () => {
    write('in/a.md', doc('meta-json-output: meta/a.json'));
    expect((await run(['a.md', './out.md', '--export-json'])).exitCode).toBe(0);
    expect(JSON.parse(read('in/meta/a.json'))).toMatchObject({ title: 'T' });

    write('in/a.md', doc('meta-output-path: ../victim'));
    const args = ['a.md', './out.md', '--export-json', '--import-root', at('victim')];
    expect((await run(args)).exitCode).toBe(0);
    expect(JSON.parse(read('victim/metadata.json'))).toMatchObject({ title: 'T' });
  });

  it('the path of the command line is not confined, and is a root for the document', async () => {
    write('in/a.md', doc('meta-json-output: named.json'));
    const args = ['a.md', './out.md', '--export-json', '-o', at('elsewhere')];

    expect((await run(args)).exitCode).toBe(0);
    expect(JSON.parse(read('elsewhere/named.json'))).toMatchObject({ title: 'T' });
  });

  it('exportMetadata confines to the cwd without a scope', () => {
    expect(() =>
      exportMetadata({ 'meta-json-output': at('victim/settings.json') }, 'json')
    ).toThrow('document: meta-json-output is outside');
  });
});

describe('DOCX images (F65)', () => {
  beforeEach(() => write('secret.txt', 'DOCX-CANARY'));

  it('3: an image outside the directory, in Markdown or HTML, existing or not', async () => {
    for (const image of ['![a](../secret.txt)', '<img src="../secret.txt">', '![a](../nope.png)']) {
      write('in/doc.md', `Text.\n\n${image}\n`);
      const result = await run(['doc.md', '--docx']);

      expect(result.exitCode, image).toBe(3);
      expect(error(result.stderr)).toMatch(/Cannot read image .*doc\.md:3: .*paths\.imports/);
      expect(fs.existsSync(at('in/doc.docx'))).toBe(false);
    }
  });

  it('an image of the document is found whatever the output directory', async () => {
    write('in/logo.png', PNG);
    write('in/doc.md', '![a](logo.png)\n');

    expect((await run(['doc.md', '../out/doc.docx', '--docx'])).exitCode).toBe(0);
    expect(await media('out/doc.docx')).toHaveLength(1);
  });

  it('an image of a configured root is embedded', async () => {
    write('brand/logo.png', PNG);
    write('in/doc.md', '![a](../brand/logo.png)\n');

    const args = ['doc.md', '--docx', '--import-root', at('brand')];
    expect((await run(args)).exitCode).toBe(0);
    expect(await media('in/doc.docx')).toHaveLength(1);
  });

  it('3: a logo that the stylesheet looks for outside', async () => {
    write('logo.png', PNG);
    write('in/x.css', ':root { --logo-filename: ../logo.png; }\n');
    write('in/doc.md', 'x\n');

    const result = await run(['doc.md', '--docx', '--css', 'x.css']);
    expect(result.exitCode).toBe(3);
    expect(error(result.stderr)).toMatch(/logo .*x\.css:1: /);
  });

  it('the generator confines to the output directory by default', async () => {
    const generator = new DocxGenerator();
    await expect(
      generator.generateDocxFromHtml('<p><img src="../secret.txt"></p>', at('in/o.docx'))
    ).rejects.toMatchObject({ code: 'INPUT_READ_ERROR' });
  });
});

describe('stylesheet of force_commands', () => {
  const doc = (css: string) => `---\nforce_commands: --html --css ${css}\n---\n\nx\n`;

  beforeEach(() => write('theme/x.css', '.CSS-CANARY {}\n'));

  it.each([
    ['a parent path', () => '../theme/x.css'],
    ['an absolute path', () => at('theme/x.css')],
  ])('3: %s', async (_name, css) => {
    write('in/doc.md', doc(css()));

    const result = await run(['doc.md', './out.html']);
    expect(result.exitCode).toBe(3);
    expect(error(result.stderr)).toMatch(/stylesheet .*doc\.md:2: .*paths\.imports/);
  });

  it('is read from the directory of the document, a configured root or paths.styles', async () => {
    write('in/own.css', '.OWN {}\n');
    write('in/doc.md', doc('own.css'));
    expect((await run(['doc.md', './out.html'])).exitCode).toBe(0);
    expect(read('in/out.html')).toContain('.OWN');

    write('in/doc.md', doc('../theme/x.css'));
    const args = ['doc.md', './out.html', '--import-root', at('theme')];
    expect((await run(args)).exitCode).toBe(0);
    expect(read('in/out.html')).toContain('CSS-CANARY');

    write('in/doc.md', doc('x.css'));
    write('in/.legalmdrc.yaml', 'paths:\n  styles: ../theme\n');
    expect((await run(['doc.md', './out2.html'])).exitCode).toBe(0);
    expect(read('in/out2.html')).toContain('CSS-CANARY');

    write('in/doc.md', doc('../secret.css'));
    expect((await run(['doc.md', './out3.html'])).exitCode).toBe(3);
  });

  it('--css of the command line is not confined', async () => {
    write('in/doc.md', 'x\n');

    expect((await run(['doc.md', './o.html', '--html', '--css', '../theme/x.css'])).exitCode).toBe(
      0
    );
    expect(read('in/o.html')).toContain('CSS-CANARY');
  });

  it('the interactive UI confines it too', async () => {
    vi.resetModules();
    const { InteractiveService } = await import('../../../src/cli/interactive/service.js');
    write('in/doc.md', doc('../theme/x.css'));
    const service = new InteractiveService({
      inputFile: at('in/doc.md'),
      outputFilename: 'out',
      outputFormats: { html: true, pdf: false, docx: false, markdown: false, metadata: false },
      processingOptions: { debug: false, fieldTracking: false, highlight: false },
      archiveOptions: { enabled: false },
      useDocumentCommands: true,
    } as ConstructorParameters<typeof InteractiveService>[0]);

    await expect(service.processFile(at('in/doc.md'))).rejects.toMatchObject({
      code: 'INPUT_READ_ERROR',
    });
  });
});

describe('docs/reference/security.md (D1)', () => {
  const doc = fs.readFileSync(
    path.resolve(__dirname, '../../../docs/reference/security.md'),
    'utf8'
  );

  it('names only options that exist', () => {
    const help = fs.readFileSync(path.resolve(__dirname, '../../../src/cli/program.ts'), 'utf8');
    for (const flag of doc.match(/--[a-z-]+/g) ?? []) expect(help.includes(flag), flag).toBe(true);
  });

  it('names only environment variables of the configuration', () => {
    const config = fs.readFileSync(path.resolve(__dirname, '../../../src/config/index.ts'), 'utf8');
    for (const name of doc.match(/LEGAL_MD_\w+/g) ?? []) expect(config).toContain(name);
    expect(doc).not.toContain('Implemented');
  });
});
