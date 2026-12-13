/**
 * `legal-md ui` in a pseudo-terminal (tests/utils/pty-run.py, Python standard
 * library only). After each walk the command the UI shows is run with `sh -c`
 * in a copy of the directory as it was, and must write the same files: HTML and
 * Markdown byte for byte, DOCX by `document.xml`, PDF by text and pages.
 *
 * Without Python the walks are skipped locally and fail on CI.
 */
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import JSZip from 'jszip';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CLI_PATHS } from '../utils/cli-paths.js';
import { extractPdfPages } from '../utils/pdf-text.js';

const PTY_RUN = path.join(__dirname, '..', 'utils', 'pty-run.py');
const PYTHON = spawnSync('python3', ['-c', 'import pty'], { stdio: 'ignore' }).status === 0;
if (!PYTHON && process.env.CI) throw new Error('python3 is needed for the walks of legal-md ui');
const BINARY = process.env.LEGAL_MD_BINARY ? path.resolve(process.env.LEGAL_MD_BINARY) : undefined;
/** The UI under test: the sources, or the compiled binary with LEGAL_MD_BINARY */
const UI = BINARY ? [BINARY, 'ui'] : ['node', CLI_PATHS.router, 'ui'];
const LEGAL_MD = BINARY ? `"${BINARY}"` : `node "${CLI_PATHS.router}"`;

const DOWN = '\u001b[B';
const ESC = '\u001b';
const CTRL_C = '\u0003';
const CTRL_D = '\u0004';
const ENTER = '\r';

interface Walk {
  code: number | null;
  screen: string;
  stdout: string;
  missing: string | null;
}

type Step = [string, string] | [string, string, { write: [string, string] }];

let dir: string;
let before: string;

function walk(
  script: Step[],
  args: string[] = [],
  { cols = 100, env = {} }: { cols?: number; env?: Record<string, string> } = {}
): Walk {
  const spec = { cmd: [...UI, ...args], cwd: dir, cols, env, timeout: 90, script };
  const run = spawnSync('python3', [PTY_RUN, JSON.stringify(spec)], {
    encoding: 'utf8',
    timeout: 120_000,
  });
  return JSON.parse(run.stdout) as Walk;
}

/** The command the UI showed, as it showed it. */
function shownCommand(screen: string): string {
  const all = [...screen.matchAll(/To repeat it: legal-md (.*)/g)];
  expect(all.length).toBeGreaterThan(0);
  return all.at(-1)![1].trim();
}

function files(root: string): string[] {
  return fs
    .readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter(name => fs.statSync(path.join(root, name)).isFile())
    .sort();
}

async function sameContent(a: string, b: string): Promise<void> {
  if (/\.docx$/.test(a)) {
    const xml = async (file: string) =>
      (await JSZip.loadAsync(fs.readFileSync(file))).file('word/document.xml')!.async('string');
    expect(await xml(a), a).toBe(await xml(b));
  } else if (/\.pdf$/.test(a)) {
    expect(await extractPdfPages(a), a).toEqual(await extractPdfPages(b));
  } else {
    expect(fs.readFileSync(a).equals(fs.readFileSync(b)), a).toBe(true);
  }
}

/**
 * Runs the command the UI showed in a copy of the directory as it was before the
 * walk: it must write the same files, with the same content.
 */
async function expectSameAsCommand(result: Walk): Promise<string> {
  const command = shownCommand(result.screen);
  const replay = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-ui-replay-'));
  try {
    fs.cpSync(before, replay, { recursive: true });
    const run = spawnSync('sh', ['-c', `legal_md() { ${LEGAL_MD} "$@"; }; legal_md ${command}`], {
      cwd: replay,
      encoding: 'utf8',
    });
    expect(run.status, run.stderr).toBe(0);
    expect(files(replay)).toEqual(files(dir));
    for (const name of files(dir)) {
      await sameContent(path.join(dir, name), path.join(replay, name));
    }
    const written = result.stdout.trim().split('\n');
    expect(written.every(file => path.isAbsolute(file) && fs.existsSync(file))).toBe(true);
  } finally {
    fs.rmSync(replay, { recursive: true, force: true });
  }
  return command;
}

const write = (name: string, content: string) => {
  fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
  fs.writeFileSync(path.join(dir, name), content);
};
/** Takes the directory as it is, for the replay. */
const snapshot = () => fs.cpSync(dir, before, { recursive: true });

const ASKING = `---
client: Acme
force_commands: --html --title "Marco para Acme" --output-name Marco_Acme --export-yaml
---

l. Services
{{client}} pays {{amount}}.
`;
const PLAIN = '---\nclient: Beta\n---\n\nl. Terms\nHello {{client}}\n';

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-ui-')));
  before = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-ui-before-'));
  write('.legalmdrc.yaml', 'ui:\n  format: docx\n');
  write('servicios.md', ASKING);
  write('plain.md', PLAIN);
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(before, { recursive: true, force: true });
});

const DONE: Step = ['Back to the summary', `ex${ENTER}`];

describe.skipIf(!PYTHON)('legal-md ui in a terminal', { timeout: 150_000 }, () => {
  it('chooses a document and generates it with the format of ui.format', async () => {
    snapshot();
    const result = walk([['Document', 'plain'], ['plain.md', ENTER], ['Generate', ENTER], DONE]);
    expect(result.code, result.screen).toBe(0);
    expect(result.screen).toContain('DOCX');
    expect(result.screen).toContain('ui.format');
    expect(await expectSameAsCommand(result)).toBe('plain.md --docx');
    expect(result.stdout).toBe(`${path.join(dir, 'plain.docx')}\n`);
  });

  it('uses what the document asks for, with Yes preselected', async () => {
    snapshot();
    const result = walk(
      [['Use what it asks for?', ENTER], ['Generate', ENTER], DONE],
      ['servicios.md']
    );
    expect(result.code, result.screen).toBe(0);
    expect(result.screen).toContain('--html');
    expect(result.screen).toContain('Not applied: --export-yaml');
    expect(await expectSameAsCommand(result)).toBe('servicios.md');
    expect(fs.existsSync(path.join(dir, 'Marco_Acme.html'))).toBe(true);
  });

  it('rejects it: the command says --no-force-commands and the UI picks the format', async () => {
    snapshot();
    const result = walk(
      [['Use what it asks for?', `${DOWN}${ENTER}`], ['Generate', ENTER], DONE],
      ['servicios.md']
    );
    expect(result.code, result.screen).toBe(0);
    expect(await expectSameAsCommand(result)).toBe('servicios.md --docx --no-force-commands');
    expect(fs.existsSync(path.join(dir, 'Marco_Acme.html'))).toBe(false);
  });

  it('turns off the highlighting of the configuration with --no-highlight', async () => {
    write('.legalmdrc.yaml', 'ui:\n  format: html\nprocessing:\n  highlight: true\n');
    snapshot();
    const result = walk(
      [
        ['Generate', `hi${ENTER}`],
        ['Highlight the fields', `n${ENTER}`],
        ['no ', ''],
        ['Generate', ENTER],
        DONE,
      ],
      ['plain.md']
    );
    expect(result.code, result.screen).toBe(0);
    expect(result.screen).toContain('project configuration');
    expect(await expectSameAsCommand(result)).toBe('plain.md --html --no-highlight');
    expect(fs.existsSync(path.join(dir, 'plain.HIGHLIGHT.html'))).toBe(false);
  });

  it('names the output with a dotted name and with a directory', async () => {
    snapshot();
    let result = walk(
      [
        ['Generate', `ou${ENTER}`],
        ['Output name', `contrato v1.2${ENTER}`],
        ['contrato v1.2.docx', ''],
        ['Generate', ENTER],
        DONE,
      ],
      ['plain.md']
    );
    expect(result.code, result.screen).toBe(0);
    expect(await expectSameAsCommand(result)).toBe("plain.md 'contrato v1.2.docx' --docx");

    fs.rmSync(path.join(dir, 'contrato v1.2.docx'));
    result = walk(
      [
        ['Generate', `fo${ENTER}`],
        ['Formats to write', `${DOWN}${DOWN} ${ENTER}`],
        ['Generate', `ou${ENTER}`],
        ['Output name', `out/x${ENTER}`],
        ['out/x.docx', ''],
        ['Generate', ENTER],
        DONE,
      ],
      ['plain.md']
    );
    expect(result.code, result.screen).toBe(0);
    expect(await expectSameAsCommand(result)).toBe('plain.md out/x.docx --docx --html');
  });

  it('goes back with Esc and writes nothing when it exits', () => {
    snapshot();
    const result = walk(
      [
        ['Generate', `fo${ENTER}`],
        ['Formats to write', ESC],
        ['Generate', `ex${ENTER}`],
      ],
      ['plain.md']
    );
    expect(result.code, result.screen).toBe(0);
    expect(files(dir)).toEqual(files(before));
    expect(result.stdout).toBe('');
  });

  it('asks before overwriting, with No preselected', async () => {
    write('plain.docx', 'mine');
    snapshot();
    const result = walk(
      [
        ['Generate', ENTER],
        ['Overwrite', ENTER],
        ['Generate', ENTER],
        ['Overwrite', `y${ENTER}`],
        DONE,
      ],
      ['plain.md']
    );
    expect(result.code, result.screen).toBe(0);
    expect(result.screen).toContain('EXISTS');
    expect([...result.screen.matchAll(/Overwrite plain\.docx\? (No|Yes)/g)].map(m => m[1])).toEqual(
      ['No', 'Yes']
    );
    await expectSameAsCommand(result);
  });

  it('shows an error of the document and exits with its code', () => {
    write('bad.md', '---\nclient: [unclosed\n---\n\nHello\n');
    snapshot();
    const result = walk([['What now?', `ex${ENTER}`]], ['bad.md']);
    expect(result.screen).toContain('[error] YAML_PARSING_ERROR');
    expect(result.code, result.screen).toBe(5);
    expect(files(dir)).toEqual(files(before));
  });

  it('exits with 3 for a document that is not there, before asking', () => {
    const result = walk([], ['nada.md']);
    expect(result.code, result.screen).toBe(3);
    expect(result.screen).not.toContain('?');
  });

  it('reviews the document again when it changed after the summary', async () => {
    const changed = PLAIN.replace('Hello', 'Changed');
    const result = walk(
      [
        ['Generate', ENTER, { write: [path.join(dir, 'plain.md'), changed] }],
        ['review it again', ''],
        ['Generate', ENTER],
        DONE,
      ],
      ['plain.md']
    );
    expect(result.code, result.screen).toBe(0);
    const xml = await (await JSZip.loadAsync(fs.readFileSync(path.join(dir, 'plain.docx'))))
      .file('word/document.xml')!
      .async('string');
    expect(xml).toContain('Changed');
  });

  it.each([
    ['Ctrl-C at the summary', ['plain.md'], 'Generate', CTRL_C],
    ['Ctrl-D in the list', [], 'Document', CTRL_D],
  ])('%s exits with 130 and writes nothing', (_name, args, wait, key) => {
    snapshot();
    const result = walk([[wait, key]], args);
    expect(result.code, result.screen).toBe(130);
    expect(files(dir)).toEqual(files(before));
    expect(result.stdout).toBe('');
  });

  it('works in 30 columns', async () => {
    snapshot();
    const result = walk(
      [['Use what it asks for?', ENTER], ['Generate', ENTER], DONE],
      ['servicios.md'],
      { cols: 30 }
    );
    expect(result.code, result.screen).toBe(0);
    await expectSameAsCommand(result);
  });

  it('makes the PDF of the command', { tags: ['browser'] }, async () => {
    write('.legalmdrc.yaml', 'ui:\n  format: pdf\n');
    snapshot();
    const result = walk([['Generate', ENTER], DONE], ['plain.md']);
    expect(result.code, result.screen).toBe(0);
    expect(await expectSameAsCommand(result)).toBe('plain.md --pdf');
  });
});

describe('legal-md ui without a terminal', () => {
  const run = (args: string[], options: Parameters<typeof spawnSync>[2]) =>
    spawnSync(UI[0], [...UI.slice(1), ...args], { cwd: dir, encoding: 'utf8', ...options });

  it.each([
    ['stdin closed', { stdio: ['ignore', 'pipe', 'pipe'] }],
    ['stdin a pipe', { input: 'plain.md\n' }],
  ] as const)('%s: exits with 2, prints nothing on stdout and writes nothing', (_name, options) => {
    snapshot();
    const result = run(['plain.md'], options as never);
    expect(result.status).toBe(2);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain('[error] USAGE_ERROR: ui needs a terminal');
    expect(files(dir)).toEqual(files(before));
  });

  it.skipIf(!PYTHON)('with stderr to a file or TERM=dumb: exits with 2', () => {
    snapshot();
    const log = path.join(before, '..', `${path.basename(before)}.log`);
    const toFile = spawnSync(
      'sh',
      ['-c', `${UI.map(arg => `"${arg}"`).join(' ')} plain.md 2>"${log}"`],
      { cwd: dir, encoding: 'utf8' }
    );
    expect(toFile.status).toBe(2);
    expect(toFile.stdout).toBe('');
    fs.rmSync(log, { force: true });

    const dumb = walk([], ['plain.md'], { env: { TERM: 'dumb' } });
    expect(dumb.code).toBe(2);
    expect(dumb.screen).toContain('ui needs a terminal');
    expect(files(dir)).toEqual(files(before));
  });

  it('answers --help and --version, and refuses two documents', () => {
    expect(run(['--help'], {}).status).toBe(0);
    expect(run(['--help'], {}).stdout).toContain('legal-md ui [options] [document]');
    expect(run(['--version'], {}).status).toBe(0);
    expect(run(['a.md', 'b.md'], {}).status).toBe(2);
  });
});
