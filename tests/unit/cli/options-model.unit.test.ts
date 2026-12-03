/**
 * @fileoverview T35 through the real CLI and the library: F36 (archive), F39
 * (flags without effect), F40 (configuration), F41 (force_commands).
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderHtmlBody } from '../../../src/core/pipeline/html-body.js';
import { generateDocx, generateHtml, processLegalMarkdown } from '../../../src/index.js';
import { runCli } from './helpers/run-cli-in-process.js';

const DOC =
  '---\nname: Acme\nlevel-1: "Art %n."\nlevel-2: "Sec %n."\n---\n\nl. One\n\nll. Two\n\nHi {{name}}.\n';

let home: string;
let dir: string;
const at = (name: string) => path.join(dir, name);
const write = (name: string, content: string) => {
  fs.mkdirSync(path.dirname(at(name)), { recursive: true });
  fs.writeFileSync(at(name), content);
};
const read = (name: string) => fs.readFileSync(at(name), 'utf8');
const ls = (name = '.') => fs.readdirSync(at(name)).sort();
const run = (args: string[], stdin?: string, cwd = dir) => runCli(args, { dir: cwd, stdin });
const forced = (commands: string, extra = '') =>
  write('doc.md', `---\nname: Acme\nforce_commands: ${commands}\n${extra}---\n\nHi {{name}}.\n`);
/** Page size of the first section, in twentieths of a point */
const pageWidth = async (name: string) => {
  const zip = await JSZip.loadAsync(fs.readFileSync(at(name)));
  const xml = await zip.file('word/document.xml')!.async('string');
  return Number(/<w:pgSz[^>]* w:w="(\d+)"/.exec(xml)?.[1]);
};
const A4 = 11906;
const LETTER = 12240;

beforeEach(() => {
  home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-options-')));
  dir = path.join(home, 'project');
  fs.mkdirSync(dir);
  write('doc.md', DOC);
});

afterEach(() => {
  fs.rmSync(home, { recursive: true, force: true });
});

describe('archiving (F36)', () => {
  it('P11: without a directory the source goes to ./processed', async () => {
    const result = await run(['doc.md', '--archive-source']);

    expect(result.exitCode).toBe(0);
    expect(ls('processed')).toEqual(['doc.ORIGINAL.md', 'doc.PROCESSED.md']);
    expect(ls()).toEqual(['processed']);
    expect(result.stderr).toContain(at('processed/doc.ORIGINAL.md'));
  });

  it.each([
    ['as a flag', ['--archive-source', '.'], ''],
    ['by another spelling', ['--archive-source', '../project'], ''],
    ['in the configuration', ['--archive-source'], 'paths:\n  archive: .\n'],
  ])('refuses the directory of the source, %s, before writing anything', async (_n, args, rc) => {
    if (rc) write('.legalmdrc.yaml', rc);
    const before = ls();
    const result = await run(['doc.md', 'out.md', ...args]);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain('directory of the source');
    expect(ls()).toEqual(before);
  });

  it('has nothing to move with --stdin', async () => {
    const result = await run(['--stdin', '--archive-source'], DOC);
    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain('--archive-source');
  });
});

describe('flags that did nothing (F39)', () => {
  it('--headers writes the populated source, from a file as from stdin', async () => {
    const piped = await run(['--stdin', '--headers'], DOC);
    const printed = await run(['doc.md', '--headers']);
    const filed = await run(['doc.md', 'out.md', '--headers']);

    expect(piped.stdout).toContain('# Structured Headers');
    expect(piped.stdout).toContain('l. One');
    expect(printed.stdout).toBe(piped.stdout);
    expect(filed.exitCode).toBe(0);
    expect(`${read('out.md')}\n`).toBe(piped.stdout);
  });

  it('--headers ignores force_commands and does not overwrite the source', async () => {
    forced('--html');
    expect((await run(['doc.md', '--headers'])).stdout).toContain('# Structured Headers');
    expect(ls()).toEqual(['doc.md']);
    expect((await run(['doc.md', 'doc.md', '--headers'])).exitCode).toBe(4);
  });

  it.each(['--html', '--to-markdown', '--export-json', '--archive-source'])(
    '--headers with %s is a usage error',
    async flag => {
      const result = await run(['doc.md', '--headers', flag]);
      expect(result.exitCode).toBe(2);
      expect(ls()).toEqual(['doc.md']);
    }
  );

  it('--no-indent flattens Markdown output, from a file and from stdin', async () => {
    expect((await run(['doc.md'])).stdout).toContain('##   Sec 1. Two');
    expect((await run(['doc.md', '--no-indent'])).stdout).toContain('## Sec 1. Two');
    expect((await run(['--stdin', '--no-indent'], DOC)).stdout).toContain('## Sec 1. Two');
  });

  it('--to-markdown alone writes <name>.processed.md; with --stdout it only prints', async () => {
    const result = await run(['doc.md', '--to-markdown']);
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('');
    expect(read('doc.processed.md')).toContain('Hi Acme.');

    fs.rmSync(at('doc.processed.md'));
    expect((await run(['doc.md', '--to-markdown', '--stdout'])).stdout).toContain('Hi Acme.');
    expect(ls()).toEqual(['doc.md']);
    forced('--output-name named');
    expect((await run(['doc.md', '--to-markdown', '--stdout'])).stdout).toContain('Hi Acme.');
    expect(ls()).toEqual(['doc.md']);
  });

  it('--to-markdown with --stdin needs a name', async () => {
    expect((await run(['--stdin', '--to-markdown'], DOC)).exitCode).toBe(2);
    expect((await run(['--stdin', 'out.md', '--to-markdown'], DOC)).exitCode).toBe(0);
    expect(read('out.md')).toContain('Hi Acme.');
  });

  it.each(['a.tex', 'a.rst', 'a.TEX'])('%s exits 3 and writes nothing', async name => {
    write(name, '\\section{X}\n');
    const result = await run([name, 'out.md']);

    expect(result.exitCode).toBe(3);
    expect(result.stderr.trim()).toMatch(/^\[error\] UNSUPPORTED_INPUT: [^\n]*$/);
    expect(result.stderr).toContain(name);
    expect(fs.existsSync(at('out.md'))).toBe(false);
  });

  it.each(['out.pdf', 'out.DOCX'])('Markdown is never written as %s', async name => {
    for (const args of [
      ['doc.md', name],
      ['doc.md', name, '--headers'],
    ]) {
      const result = await run(args);
      expect(result.exitCode).toBe(2);
      expect(result.stderr).toMatch(/--(pdf|docx)/);
    }
    expect((await run(['--stdin', name], DOC)).exitCode).toBe(2);
    expect(ls()).toEqual(['doc.md']);
  });

  it('a file and stdin give the same Markdown for the same flags', async () => {
    write('doc.md', `${DOC}\n[Opt]{yes}\n`);
    for (const flags of [
      [],
      ['--no-reset', '--no-indent'],
      ['--no-clauses'],
      ['--highlight'],
      ['--enable-field-tracking'],
    ]) {
      const file = await run(['doc.md', ...flags]);
      const stdin = await run(['--stdin', ...flags], read('doc.md'));
      expect(stdin.stdout, flags.join(' ')).toBe(file.stdout);
    }
  });

  it('a bare output name follows paths.output with --stdin too', async () => {
    write('.legalmdrc.yaml', 'paths:\n  output: build\n');
    await run(['--stdin', 'a.md'], DOC);
    await run(['--stdin', './b.md'], DOC);
    expect(ls('build')).toEqual(['a.md']);
    expect(fs.existsSync(at('b.md'))).toBe(true);
  });
});

describe('--format', () => {
  it.each([
    ['letter', LETTER],
    ['A4', A4],
  ])('%s sets the page of the DOCX', async (format, width) => {
    expect((await run(['doc.md', '--docx', '--format', format])).exitCode).toBe(0);
    expect(await pageWidth('doc.docx')).toBe(width);
  });

  it('rejects any other size', async () => {
    const result = await run(['doc.md', '--docx', '--format', 'legal']);
    expect(result.exitCode).toBe(2);
    expect(result.stderr.trim()).toBe(
      '[error] USAGE_ERROR: Invalid --format value: legal. Expected one of: A4, Letter'
    );
  });
});

describe('configuration defaults (F40, U10)', () => {
  it('pdf.format is the default; flag and document win over it', async () => {
    write('.legalmdrc.yaml', 'pdf:\n  format: Letter\n');
    await run(['doc.md', 'conf.docx', '--docx']);
    await run(['doc.md', 'flag.docx', '--docx', '--format', 'A4']);
    forced('--docx --format a4 --output-name forced');
    await run(['doc.md']);

    expect(await pageWidth('conf.docx')).toBe(LETTER);
    expect(await pageWidth('flag.docx')).toBe(A4);
    expect(await pageWidth('forced.docx')).toBe(A4);
  });

  it('processing.highlight writes the HIGHLIGHT variant and leaves Markdown alone', async () => {
    const plain = (await run(['doc.md'])).stdout;
    write('.legalmdrc.yaml', 'processing:\n  highlight: true\n');

    expect((await run(['doc.md'])).stdout).toBe(plain);
    await run(['doc.md', '--html']);
    expect(ls()).toContain('doc.HIGHLIGHT.html');
  });

  it.each([
    ['enableFieldTracking', '--enable-field-tracking'],
    ['logicBranchHighlighting', '--logic-branch-highlighting'],
    ['astFieldTracking', '--ast-field-tracking'],
  ])('processing.%s does what %s does', async (key, flag) => {
    write('doc.md', `${DOC}\n{{#if name}}yes{{else}}no{{/if}}\n`);
    const extra = key === 'enableFieldTracking' ? [] : ['--highlight'];
    const plain = (await run(['doc.md', ...extra])).stdout;
    const withFlag = (await run(['doc.md', flag, ...extra])).stdout;
    write('.legalmdrc.yaml', `processing:\n  ${key}: true\n`);

    expect((await run(['doc.md', ...extra])).stdout).toBe(withFlag);
    if (key === 'enableFieldTracking') expect(withFlag).not.toBe(plain);
  });

  describe('the marks of the branches', () => {
    const BRANCH = 'data-logic-helper';
    const marked = async (...flags: string[]) =>
      (await run(['doc.md', '--enable-field-tracking', ...flags])).stdout;
    beforeEach(() => write('doc.md', `${DOC}\n{{#if name}}yes{{else}}no{{/if}} {{name}}\n`));

    it('are there with tracking, unless the configuration says no', async () => {
      expect(await marked()).toContain(BRANCH);
      for (const key of ['astFieldTracking', 'logicBranchHighlighting']) {
        write('.legalmdrc.yaml', `processing:\n  ${key}: false\n`);
        const plain = await marked();
        expect(plain).not.toContain(BRANCH);
        expect(plain).toContain('legal-field');
        await run(['doc.md', '--html', '--highlight']);
        expect(read('doc.HIGHLIGHT.html')).not.toContain(BRANCH);
        expect(read('doc.HIGHLIGHT.html')).toContain('data-field="name"');
        write('.legalmdrc.yaml', `processing:\n  ${key}: true\n`);
        expect(await marked()).toContain(BRANCH);
      }
    });

    it('the flags and the document win over the configuration', async () => {
      const config = (ast: boolean, logic: boolean) =>
        write(
          '.legalmdrc.yaml',
          `processing:\n  astFieldTracking: ${ast}\n  logicBranchHighlighting: ${logic}\n`
        );
      config(false, false);
      expect(await marked('--logic-branch-highlighting')).toContain(BRANCH);
      expect(await marked('--ast-field-tracking')).not.toContain(BRANCH);
      expect(await marked('--ast-field-tracking', '--logic-branch-highlighting')).toContain(BRANCH);
      config(false, true);
      expect(await marked('--ast-field-tracking')).toContain(BRANCH);
      config(false, false);
      write(
        'doc.md',
        '---\nname: A\nforce_commands: --logic-branch-highlighting\n---\n{{#if name}}yes{{/if}}\n'
      );
      expect(await marked()).toContain(BRANCH);
    });

    it('the library has the same defaults', async () => {
      const of = async (options: Record<string, boolean>) =>
        (await processLegalMarkdown('---\na: 1\n---\n{{#if a}}yes{{/if}}', options)).content;
      const on = { enableFieldTracking: true };
      expect(await of(on)).toContain(BRANCH);
      expect(await of({ ...on, logicBranchHighlighting: true })).toContain(BRANCH);
      expect(await of({ ...on, astFieldTracking: false })).not.toContain(BRANCH);
      expect(await of({ ...on, logicBranchHighlighting: false })).not.toContain(BRANCH);
      expect(await of({ logicBranchHighlighting: true })).not.toContain(BRANCH);
    });
  });

  it('logging.level hides and shows messages', async () => {
    write('doc.md', 'Hi {{missing}}.\n');
    expect((await run(['doc.md'])).stderr).toContain('[WARN]');
    write('.legalmdrc.yaml', 'logging:\n  level: error\n');
    expect((await run(['doc.md'])).stderr).toBe('');
    write('.legalmdrc.yaml', 'logging:\n  level: debug\n');
    expect((await run(['doc.md', '--export-json'])).stderr).toContain('[DEBUG]');
  });
});

describe('config set (F40)', () => {
  it.each([
    ['pdf.conector', 'puppeteer', 'Did you mean "pdf.connector"?'],
    ['paths.inputs', 'docs', 'Did you mean "paths.input"?'],
    ['timezone', 'UTC', 'legal-md config show'],
    ['__proto__.x', '1', 'unknown configuration key'],
    ['paths', '{}', 'paths.input'],
    ['logging.level', 'shouting', 'logging.level must be one of'],
    ['pdf.format', 'Legal', 'pdf.format must be one of'],
    ['processing.highlight', 'yes', 'must be true or false'],
    ['paths.output', '', 'cannot be empty'],
    ['paths.imports', 'shared', 'must be a list'],
    ['paths.imports', '[1]', 'must be a list'],
  ])('rejects %s = %s with one line and exit 2', async (key, value, message) => {
    const result = await run(['config', 'set', key, value]);

    expect(result.exitCode).toBe(2);
    expect(result.stdout).toBe('');
    expect(result.stderr.trim()).toMatch(/^\[error\] USAGE_ERROR: [^\n]*$/);
    expect(result.stderr).toContain(message);
    expect(ls()).toEqual(['doc.md']);
  });

  it('keeps the type of the setting', async () => {
    await run(['config', 'set', 'paths.output', '123']);
    await run(['config', 'set', 'paths.imports', '["./shared"]']);
    expect((await run(['config', 'get', 'paths.output'])).stdout.trim()).toBe('123');
    expect(read('.legalmdrc.yaml')).toContain('- ./shared');
  });

  it.each([
    [
      'package.json',
      '{\n    "name": "x",\n    "legalmd": {\n        "paths": {\n            "input": "in"\n        }\n    }\n}\n',
    ],
    ['.legalmdrc.json', '{"paths": {"input": "in"}}'],
    ['.legalmdrc', '{"paths": {"input": "in"}}'],
    ['.legalmdrc', 'paths:\n  input: in\n'],
    ['.legalmdrc.yaml', 'paths:\n  input: in\n'],
  ])('writes the file in effect: %s', async (name, content) => {
    write(name, content);
    const result = await run(['config', 'set', 'paths.output', 'out']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain(at(name));
    expect(ls()).toEqual([name, 'doc.md'].sort());
    expect((await run(['config', 'get', 'paths.output'])).stdout.trim()).toBe('out');
    expect((await run(['config', 'get', 'paths.input'])).stdout.trim()).toBe('in');
    expect((await run(['config', 'show'])).stdout).toMatch(
      new RegExp(`Project: ${name.replace('.', '\\.')} +\\(active\\)`)
    );
    if (name === 'package.json') {
      expect(read(name)).toContain('    "name": "x"');
      expect(read(name).endsWith('}\n')).toBe(true);
    }
  });

  it('names a configuration that is code instead of shadowing it', async () => {
    write('legalmd.config.js', 'export default { paths: { input: "in" } };\n');
    const result = await run(['config', 'set', 'paths.output', 'out']);

    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain('legalmd.config.js');
    expect(ls()).toEqual(['doc.md', 'legalmd.config.js']);
  });

  it('--global writes the global file and says when another value wins', async () => {
    write('.legalmdrc.yaml', 'paths:\n  output: mine\n');
    const result = await run(['config', 'set', '-g', 'paths.output', 'theirs']);

    expect(result.exitCode).toBe(0);
    expect(read('.config/legal-md/config.yaml')).toContain('theirs');
    expect(result.stderr).toContain('paths.output has another value in effect');
  });

  it('can repair an invalid file, and a broken one is one line', async () => {
    write('.legalmdrc.yaml', 'logging:\n  level: loud\n');
    const broken = await run(['config', 'show']);
    expect(broken.exitCode).toBe(2);
    expect(broken.stderr.trim()).toMatch(/^\[error\] [^\n]*$/);

    expect((await run(['config', 'set', 'logging.level', 'info'])).exitCode).toBe(0);
    expect((await run(['config', 'get', 'logging.level'])).stdout.trim()).toBe('info');
    expect((await run(['config', 'set', 'logging.level'])).exitCode).toBe(2);
    expect((await run(['config', 'get', 'nope'])).exitCode).toBe(2);
  });
});

/** Runs in project/sub with the home two levels up, as a user would */
describe('search of the configuration in parent directories (F40, P15)', () => {
  const inSub = (args: string[]) => {
    fs.mkdirSync(at('sub'), { recursive: true });
    return runCli(args, { dir: at('sub'), home });
  };

  it('finds the nearest one and resolves its paths from where it is', async () => {
    write(
      '.legalmdrc.yaml',
      'paths:\n  input: .\n  output: build\n  imports: [shared]\nlogging:\n  level: error\n'
    );
    write('shared/x.md', 'Shared.\n');
    write('sub/doc.md', '@import ../shared/x.md\n');

    expect((await inSub(['config', 'get', 'logging.level'])).stdout.trim()).toBe('error');
    expect((await inSub(['doc.md', 'o.md'])).exitCode).toBe(0);
    expect(read('build/o.md')).toContain('Shared.');
    expect((await inSub(['config', 'show'])).stdout).toContain('Project: ../.legalmdrc.yaml');

    write('sub/.legalmdrc.yaml', 'logging:\n  level: info\n');
    expect((await inSub(['config', 'get', 'logging.level'])).stdout.trim()).toBe('info');
  });

  it('config set writes the one in effect, up there', async () => {
    write('.legalmdrc.yaml', 'paths:\n  output: build\n');
    expect((await inSub(['config', 'set', 'paths.output', 'other'])).stderr).toBe('');
    expect(read('.legalmdrc.yaml')).toContain('other');
    expect(ls('sub')).toEqual([]);
  });

  it('stops at the home directory', async () => {
    fs.writeFileSync(path.join(home, '.legalmdrc.yaml'), 'logging:\n  level: error\n');
    expect((await inSub(['config', 'get', 'logging.level'])).stdout.trim()).toBe('error');
    expect(
      (
        await runCli(['config', 'get', 'logging.level'], { dir: at('sub'), home: at('.') })
      ).stdout.trim()
    ).toBe('warn');
  });

  it('does not run code found in a parent, and says so', async () => {
    write('legalmd.config.js', 'throw new Error("RAN");\n');
    const result = await inSub(['config', 'get', 'logging.level']);

    expect(result.exitCode).toBe(0);
    expect(result.stdout.trim()).toBe('warn');
    expect(result.stderr).toContain(`Ignored ${at('legalmd.config.js')}`);
  });
});

describe('force_commands (F41)', () => {
  it('D19: --output-name names the output', async () => {
    write(
      'doc.md',
      '---\ntitle: Svc\nforce_commands: --html --output-name Custom_{{title}}.html\n---\n\nx\n'
    );
    const result = await run(['doc.md']);

    expect(result.exitCode).toBe(0);
    expect(ls()).toEqual(['Custom_Svc.html', 'doc.md']);
    expect(result.stderr).toContain('Applied force commands: --html, --output-name');
  });

  it.each([
    ['Contract v1.2', ['Contract v1.2.HIGHLIGHT.html', 'Contract v1.2.html']],
    ['sub/N.pdf', ['sub']],
  ])('--output-name %j', async (name, files) => {
    forced(`--html --highlight --output-name "${name}"`);
    await run(['doc.md']);
    expect(ls()).toEqual([...files, 'doc.md'].sort());
  });

  it('is confined to the output directory, links included', async () => {
    fs.mkdirSync(path.join(home, 'out'));
    write('.legalmdrc.yaml', 'paths:\n  output: ../out\n');
    for (const name of ['../x', '/tmp/x', '..', '.', '.html', 'a/../../x']) {
      forced(`--html --output-name ${name}`);
      const result = await run(['doc.md']);
      expect(result.exitCode, name).toBe(4);
      expect(result.stderr, name).toContain('--output-name');
    }
    fs.symlinkSync(at('.'), path.join(home, 'out/link'));
    fs.symlinkSync(at('victim.html'), path.join(home, 'out/file.html'));
    for (const name of ['link/x', 'file']) {
      forced(`--html --output-name ${name}`);
      expect((await run(['doc.md'])).exitCode, name).toBe(4);
    }
    forced('--html --output-name ok');
    expect((await run(['doc.md'])).exitCode).toBe(0);
    expect(fs.readdirSync(path.join(home, 'out')).sort()).toEqual(['file.html', 'link', 'ok.html']);
    expect(ls()).toEqual(['.legalmdrc.yaml', 'doc.md']);
  });

  it('an output path of the command line wins, and then it is not reported', async () => {
    forced('--html --output-name Forced');
    const result = await run(['doc.md', 'mine.html']);

    expect(ls()).toEqual(['doc.md', 'mine.html']);
    expect(result.stderr).not.toContain('--output-name');
  });

  it('names the Markdown copy, and cannot name the source', async () => {
    forced('--output-name Named');
    await run(['doc.md', '--to-markdown']);
    expect(ls()).toEqual(['Named.md', 'doc.md']);

    forced('--output-name doc');
    expect((await run(['doc.md', '--to-markdown'])).exitCode).toBe(4);
  });

  it('reports only what it applies and warns once about the rest', async () => {
    forced('--title X --css x.css --format legal --export-json --output-path m.json --frobnicate');
    const result = await run(['doc.md']);

    expect(result.exitCode).toBe(0);
    expect(result.stderr).not.toContain('Applied');
    expect(result.stderr.match(/Ignored in force_commands/g)).toHaveLength(1);
    expect(result.stderr).toContain(
      'Ignored in force_commands: --format legal (use A4 or Letter), --export-json, --output-path, --frobnicate'
    );
    expect(ls()).toEqual(['doc.md']);
  });

  it('a document with formats warns once too', async () => {
    forced('--html --export-json');
    expect((await run(['doc.md'])).stderr.match(/Ignored in force_commands/g)).toHaveLength(1);
  });

  it('applies from stdin what has somewhere to go', async () => {
    forced('--html --title Forced');
    const text = read('doc.md');

    expect((await run(['--stdin'], text)).stdout).toBe('Hi Acme.\n\n');
    expect((await run(['--stdin', '--stdout'], text)).stdout).toContain('<title>Forced</title>');
    await run(['--stdin', 'o.html'], text);
    expect(read('o.html')).toContain('<title>Forced</title>');
    await run(['--stdin'], text.replace('--title Forced', '--output-name Piped'));
    expect(ls()).toEqual(['Piped.html', 'doc.md', 'o.html']);
  });
});

describe('library (F41)', () => {
  const doc =
    '---\nname: Acme\nforce_commands: --debug --highlight --title Forced --docx --format letter --css ../x.css\n---\n\nHi {{name}}.\n';
  const styled = doc.replace('../x.css', 'own.css');

  it('ignores force_commands', async () => {
    const plain = doc.replace(/force_commands.*\n/, '');
    expect((await processLegalMarkdown(doc)).content).toBe(
      (await processLegalMarkdown(plain)).content
    );
    expect(await generateHtml(doc, { basePath: dir })).not.toContain('Forced');
    await generateDocx(doc, at('o.docx'), { basePath: dir });
    expect(await pageWidth('o.docx')).toBe(A4);
  });

  it('applies them when the caller says so', async () => {
    write('own.css', '.OWN {}\n');
    const options = { basePath: dir, honorForceCommands: true };
    const html = await generateHtml(styled, options);
    expect(html).toContain('<title>Forced</title>');
    expect(html).toContain('.OWN');

    await generateDocx(styled, at('o.docx'), options);
    expect(await pageWidth('o.docx')).toBe(LETTER);
    // `--highlight` is for the review variant; the Markdown stays as it is sent
    const { ast, content } = await processLegalMarkdown(doc, options);
    expect(renderHtmlBody(ast, { highlight: true })).toContain('legal-field');
    expect(content).not.toContain('legal-field');
  });

  it("confines the document's stylesheet", async () => {
    await expect(
      generateHtml(doc, { basePath: dir, honorForceCommands: true })
    ).rejects.toMatchObject({ code: 'INPUT_READ_ERROR' });
  });
});

describe('documentation of the CLI', () => {
  const doc = (name: string) =>
    fs.readFileSync(path.resolve(__dirname, '../../../docs', name), 'utf8');

  it('D9: cli_reference.md and --help list the same options', async () => {
    const help: string[] = [];
    const result = await run(['--help']);
    for (const [, long] of result.stdout.matchAll(/^ +(?:-\w, )?(--[\w-]+)/gm)) help.push(long);

    const reference = doc('cli_reference.md');
    const tables = reference.slice(
      reference.indexOf('## Options Reference'),
      reference.indexOf('## Processing Options')
    );
    const documented = [...tables.matchAll(/^\|[^|]*?`(--[\w-]+)/gm)].map(match => match[1]);

    expect(help.length).toBeGreaterThan(30);
    expect([...new Set(documented)].sort()).toEqual([...new Set(help)].sort());
  });

  it('D9, D10: nothing about formats, flags or files that do not exist', () => {
    for (const name of ['cli_reference.md', 'getting_started.md']) {
      expect(doc(name)).not.toMatch(/input\.(tex|rst)|--version`, `-v`/);
    }
    expect(doc('getting_started.md')).not.toMatch(/\.legalmd\b|legal-markdown\.config\.js/);
  });

  it('D20: smart-archiving.md says that the source is moved, and its first scenario holds', async () => {
    const page = doc('features/smart-archiving.md');
    expect(page.split('\n').slice(0, 25).join('\n')).toMatch(/\*\*moves\*\* the source/i);

    const scenario = page.slice(page.indexOf('### Scenario 1'));
    write('legal-notice.md', /```markdown\n([\s\S]*?)```/.exec(scenario)![1]);
    await run(['legal-notice.md', '--archive-source', './archive']);
    const listing = /ls archive\n([\s\S]*?)```/.exec(scenario)![1];
    expect(listing.trim().split('\n').sort()).toEqual(ls('archive'));
  });
});
