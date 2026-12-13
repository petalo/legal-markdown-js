/**
 * @fileoverview T35b through the real CLI and the library: an option the user
 * gives and `force_commands` replaces is named in a warning.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateHtml, processLegalMarkdown } from '../../../src/index.js';
import type { ProcessingOptions } from '../../../src/types.js';
import { runCli } from './helpers/run-cli-in-process.js';

const BODY = '\nHi {{name}}.\n';
const doc = (commands: string) =>
  `---\nname: Acme\nforce_commands: ${JSON.stringify(commands)}\n---\n${BODY}`;

let dir: string;
const at = (name: string) => path.join(dir, name);
const write = (name: string, content: string) => {
  fs.mkdirSync(path.dirname(at(name)), { recursive: true });
  fs.writeFileSync(at(name), content);
};
const overrides = (text: string) => text.split('\n').filter(line => line.includes(' ignored: '));

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-override-')));
  write('user.css', '.USER {}\n');
  write('doc.css', '.DOC {}\n');
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe.each(['file', 'stdin'])('CLI from %s', source => {
  const run = (commands: string, flags: string[], output: string | undefined = undefined) => {
    const text = doc(commands);
    const target = output ? [output] : [];
    if (source === 'stdin') return runCli(['--stdin', ...target, ...flags], { dir, stdin: text });
    write('doc.md', text);
    return runCli(['doc.md', ...target, ...flags], { dir });
  };

  it.each([
    ['--format', 'Letter', ['--format', 'A4'], '--format A4 ignored: force_commands sets Letter'],
    [
      '--css',
      'doc.css',
      ['--css', 'user.css'],
      '--css user.css ignored: force_commands sets doc.css',
    ],
    [
      '--title',
      "'The Deal'",
      ['--title', 'Mine'],
      '--title Mine ignored: force_commands sets "The Deal"',
    ],
  ])(
    'names %s and both values, and the document still wins',
    async (option, value, flags, line) => {
      const result = await run(`${option} ${value}`, ['--docx', '--html', ...flags], 'o.html');

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toBe('');
      expect(overrides(result.stderr)).toEqual([`[WARN] ${line}`]);
      expect(result.stderr).toContain(`Applied force commands: ${option}`);
      const html = fs.readFileSync(at('o.html'), 'utf8');
      if (option === '--css') expect(html).toContain('.DOC');
      if (option === '--title') expect(html).toContain('<title>The Deal</title>');
    }
  );

  it('warns once per option', async () => {
    const result = await run(
      '--format Letter --css doc.css',
      ['--docx', '--format', 'A4', '--css', 'user.css'],
      'o.docx'
    );
    expect(overrides(result.stderr)).toHaveLength(2);
  });

  it.each([
    ['the same format, in another case', '--format letter', ['--docx', '--format', 'Letter']],
    ['the same stylesheet, spelled otherwise', '--css doc.css', ['--docx', '--css', './doc.css']],
    ['the same switch', '--highlight', ['--docx', '--highlight']],
    ['nothing given', '--format Letter --css doc.css --highlight', ['--docx']],
    ['other options', '--format Letter', ['--docx', '--css', 'user.css']],
    ['an option without effect in the run', '--format Letter', ['--format', 'A4', '--html']],
    ['an output path, which wins', '--output-name Forced', ['--docx']],
    ['a value that is not applied', '--format legal', ['--docx', '--format', 'A4']],
  ])('is silent about %s', async (_name, commands, flags) => {
    const result = await run(commands, flags, 'o.docx');
    expect(result.exitCode).toBe(0);
    expect(overrides(result.stderr)).toEqual([]);
  });

  it('is silent about a value of the configuration', async () => {
    write('.legalmdrc.yaml', 'pdf:\n  format: A4\nprocessing:\n  highlight: true\n');
    const result = await run('--format Letter --highlight', ['--docx'], 'o.docx');
    expect(overrides(result.stderr)).toEqual([]);
  });

  it('respects logging.level and leaves stdout to the document', async () => {
    const flags = ['--html', '--stdout', '--title', 'Mine'];
    const shown = await run('--title Forced', flags);
    write('.legalmdrc.yaml', 'logging:\n  level: error\n');
    const hidden = await run('--title Forced', flags);

    expect(overrides(shown.stderr)).toHaveLength(1);
    expect(overrides(hidden.stderr)).toEqual([]);
    expect(shown.stdout).toMatch(/^<!DOCTYPE html>/i);
    expect(hidden.stdout).toBe(shown.stdout);
  });

  it('the value of a document cannot fake another line', async () => {
    const result = await run(
      "--title 'x\n[ok] fine \u001b[2K\u009b‮'",
      ['--html', '--title', 'T'],
      'o.html'
    );
    expect(overrides(result.stderr)).toEqual([
      '[WARN] --title T ignored: force_commands sets "x\\n[ok] fine \\u001b[2K\\u009b\\u202e"',
    ]);
  });
});

it('tells apart two stylesheets of the same name', async () => {
  write('sub/doc.css', '.SUB {}\n');
  write('sub/doc.md', doc('--css doc.css'));
  const result = await runCli(['sub/doc.md', '--html', '--css', 'doc.css'], { dir });
  expect(overrides(result.stderr)).toEqual([
    `[WARN] --css ${at('doc.css')} ignored: force_commands sets ${at('sub/doc.css')}`,
  ]);
});

it('--headers does not read the commands', async () => {
  write('doc.md', doc('--title Forced'));
  const result = await runCli(['doc.md', '--headers', '--title', 'Mine'], { dir });
  expect(overrides(result.stderr)).toEqual([]);
});

describe('library', () => {
  const warningsOf = async (commands: string, given: ProcessingOptions) =>
    overrides(
      (
        await processLegalMarkdown(doc(commands), {
          basePath: dir,
          honorForceCommands: true,
          ...given,
        })
      ).warnings.join('\n')
    );
  let stderr = '';

  beforeEach(() => {
    stderr = '';
    vi.spyOn(process.stderr, 'write').mockImplementation(chunk => {
      stderr += String(chunk);
      return true;
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each<[string, ProcessingOptions, string]>([
    [
      '--format letter',
      { pdf: true, format: 'A4' },
      '--format A4 ignored: force_commands sets Letter',
    ],
    [
      '--css doc.css',
      { html: true, css: '/else/user.css' },
      '--css /else/user.css ignored: force_commands sets doc.css',
    ],
    ['--highlight', { highlight: false }, '--highlight false ignored: force_commands sets true'],
    [
      '--output-name Forced',
      { html: true, outputName: 'Mine' },
      '--output-name Mine ignored: force_commands sets Forced',
    ],
  ])('%s is in result.warnings', async (commands, given, warning) => {
    expect(await warningsOf(commands, given)).toEqual([warning]);
    expect(overrides(stderr)).toEqual([`[WARN] ${warning}`]);
  });

  it.each<[string, ProcessingOptions]>([
    ['--format letter', { pdf: true, format: 'Letter' }],
    ['--highlight', { highlight: true }],
    ['--highlight', {}],
    ['--output-name Forced', { html: true, output: 'mine.html' }],
    ['--format letter', { pdf: true, format: 'A4', honorForceCommands: false }],
  ])('%s with %j is silent', async (commands, given) => {
    expect(await warningsOf(commands, given)).toEqual([]);
    expect(overrides(stderr)).toEqual([]);
  });

  it('a wrapper warns on stderr, once', async () => {
    const html = await generateHtml(doc('--css doc.css --title Forced'), {
      basePath: dir,
      honorForceCommands: true,
      cssPath: at('user.css'),
      title: 'Mine',
    });
    expect(html).toContain('.DOC');
    expect(overrides(stderr)).toEqual([
      `[WARN] --css ${at('user.css')} ignored: force_commands sets doc.css`,
      '[WARN] --title Mine ignored: force_commands sets Forced',
    ]);
  });
});
