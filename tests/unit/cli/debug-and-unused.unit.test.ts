/**
 * @fileoverview T68: `--debug` prints the same with every format and from
 * `force_commands`, and the commands about an output that is not written are
 * listed as ignored.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { generateHtml } from '../../../src/index.js';
import { runCli } from './helpers/run-cli-in-process.js';

let dir: string;
const write = (name: string, text: string) => fs.writeFileSync(path.join(dir, name), text);
const doc = (commands: string, body = 'Hi {{name}}.\n') =>
  write('doc.md', `---\nname: Acme\nforce_commands: ${JSON.stringify(commands)}\n---\n\n${body}`);
const run = (...args: string[]) => runCli(['doc.md', ...args], { dir });
/** What debug mode prints: its lines and the metadata. */
const debugOf = (stderr: string) =>
  stderr
    .match(/\[info\] Processing file: doc\.md\n[^]*?Metadata:\n\{[^]*?\n\}/)?.[0]
    .replace(/^\[ok\].*\n/gm, '');

beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-debug-')));
  write('mine.css', 'p {}\n');
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('--debug', () => {
  it('prints the same with every format', async () => {
    write('doc.md', '---\nname: Acme\n---\n\nl. |a| Hi {{name}}.\n');
    const outputs = [
      [],
      ['o.md'],
      ['--html'],
      ['--docx'],
      ['--html', '--stdout'],
      ['--to-markdown'],
    ];
    const texts = new Set<string | undefined>();
    for (const output of outputs) {
      texts.add(debugOf((await run('--debug', ...output)).stderr));
    }
    expect([...texts]).toEqual([
      '[info] Processing file: doc.md\n[info] Using remark-based processor\n' +
        '[info] Metadata:\n{\n  "name": "Acme"\n}',
    ]);
  });

  it.each([[''], ['--html'], ['--docx --highlight']])(
    'does the same from force_commands (%s)',
    async commands => {
      doc(commands);
      const flag = debugOf((await run('--debug')).stderr);
      doc(`${commands} --debug`);
      const { stderr } = await run();
      const forced = debugOf(stderr);
      expect(forced?.replace(/"force_commands".*/, '')).toBe(
        flag?.replace(/"force_commands".*/, '')
      );
      expect(forced).toContain('Using remark-based processor');
      expect(stderr).toMatch(/Applied force commands: .*--debug/);
      expect(stderr.match(/Processing file/g)).toHaveLength(1);
    }
  );

  it('prints it once when both ask for it, and the stack of an error', async () => {
    doc('--debug');
    expect((await run('--debug')).stderr.match(/Processing file/g)).toHaveLength(1);
    doc('--debug', '{{multiply name 2}}\n');
    const failed = await run();
    expect(failed.exitCode).toBe(6);
    expect(failed.stderr).toContain('[error] TEMPLATE_ERROR');
    expect(failed.stderr.trim().split('\n').length).toBeGreaterThan(3);
  });

  it('from stdin', async () => {
    const stdin = '---\nname: A\nforce_commands: --debug\n---\nx\n';
    const { stderr } = await runCli(['--stdin', '--stdout'], { dir, stdin });
    expect(stderr).toContain('[info] Using remark-based processor');
    expect(stderr).toContain('"name": "A"');
  });

  it('is not there without it', async () => {
    doc('--html');
    expect((await run()).stderr).not.toContain('[info]');
  });
});

describe('a command about an output that is not written', () => {
  it.each([
    [
      '--html --format Letter --landscape',
      '--format (no PDF or DOCX output), --landscape (no PDF or DOCX output)',
    ],
    ['--css mine.css', '--css (no HTML, PDF or DOCX output)'],
    [
      '--title T --format A4 --bogus',
      '--bogus, --title (no HTML, PDF or DOCX output), --format (no PDF or DOCX output)',
    ],
  ])('%s', async (commands, ignored) => {
    doc(commands);
    const { stderr } = await run();
    expect(stderr).toContain(`[WARN] Ignored in force_commands: ${ignored}\n`);
    for (const flag of ['--format', '--landscape', '--css', '--title']) {
      expect(stderr).not.toMatch(new RegExp(`Applied force commands: .*${flag}`));
    }
  });

  it('is not ignored when the output comes from the command line', async () => {
    doc('--format Letter --landscape --css mine.css --title T');
    const { stderr } = await run('--docx');
    expect(stderr).not.toContain('Ignored');
    expect(stderr).toMatch(/Applied force commands: .*--landscape/);
  });

  it('the wrappers of the library say it too', async () => {
    const warnings: string[] = [];
    const write = process.stderr.write;
    process.stderr.write = (text => (warnings.push(String(text)), true)) as typeof write;
    try {
      await generateHtml('---\nforce_commands: --landscape\n---\nx', { honorForceCommands: true });
    } finally {
      process.stderr.write = write;
    }
    expect(warnings.join('')).toContain('Ignored in force_commands: --landscape');
  });
});
