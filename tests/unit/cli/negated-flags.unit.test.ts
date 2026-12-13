/**
 * `--no-force-commands` and `--no-highlight`: what a run can turn off that the
 * document or the configuration would otherwise turn on.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCli } from './helpers/run-cli-in-process.js';

let dir: string;
const file = (name: string) => path.join(dir, name);
const write = (name: string, content: string) => {
  fs.writeFileSync(file(name), content);
  return file(name);
};
const run = (args: string[]) => runCli(args, { dir });

const ASKING = `---
client: Acme
force_commands: --html --title "Asked" --output-name asked --export-yaml
---

Hello {{client}}
`;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-negated-'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('--no-force-commands', () => {
  it('applies none of them and warns about none', async () => {
    const input = write('doc.md', ASKING);
    const result = await run([input, '--no-force-commands', '--docx']);

    expect(result.exitCode).toBe(0);
    expect(fs.existsSync(file('doc.docx'))).toBe(true);
    expect(fs.existsSync(file('asked.html'))).toBe(false);
    expect(fs.existsSync(file('asked.docx'))).toBe(false);
    expect(result.stderr).not.toContain('force_commands');
    expect(result.stderr).not.toContain('--export-yaml');
  });

  it('applies them without it', async () => {
    const input = write('doc.md', ASKING);
    const result = await run([input]);

    expect(result.exitCode).toBe(0);
    expect(fs.existsSync(file('asked.html'))).toBe(true);
    expect(fs.readFileSync(file('asked.html'), 'utf8')).toContain('<title>Asked</title>');
    expect(result.stderr).toContain('--export-yaml');
  });

  it('cannot be set by the document', async () => {
    const input = write(
      'doc.md',
      '---\nforce_commands: --no-force-commands --html\n---\n\nHello\n'
    );
    const result = await run([input]);

    expect(result.exitCode).toBe(0);
    expect(fs.existsSync(file('doc.html'))).toBe(true);
    expect(result.stderr).toContain('--no-force-commands');
  });
});

describe('--no-highlight', () => {
  it('wins over processing.highlight of the configuration', async () => {
    write('.legalmdrc.yaml', 'processing:\n  highlight: true\n');
    const input = write('doc.md', '---\nclient: Acme\n---\n\nHello {{client}}\n');

    expect((await run([input, '--html'])).exitCode).toBe(0);
    expect(fs.existsSync(file('doc.HIGHLIGHT.html'))).toBe(true);
    fs.rmSync(file('doc.html'));
    fs.rmSync(file('doc.HIGHLIGHT.html'));

    expect((await run([input, '--html', '--no-highlight'])).exitCode).toBe(0);
    expect(fs.existsSync(file('doc.html'))).toBe(true);
    expect(fs.existsSync(file('doc.HIGHLIGHT.html'))).toBe(false);
  });

  it('loses to a --highlight of the document, with a warning', async () => {
    const input = write('doc.md', '---\nforce_commands: --highlight\n---\n\nHello\n');
    const result = await run([input, '--html', '--no-highlight']);

    expect(result.exitCode).toBe(0);
    expect(fs.existsSync(file('doc.HIGHLIGHT.html'))).toBe(true);
    expect(result.stderr).toContain('--highlight false ignored: force_commands sets true');
  });

  it('is not in effect with --no-force-commands as well', async () => {
    const input = write('doc.md', '---\nforce_commands: --highlight\n---\n\nHello\n');
    const result = await run([input, '--html', '--no-highlight', '--no-force-commands']);

    expect(result.exitCode).toBe(0);
    expect(fs.existsSync(file('doc.HIGHLIGHT.html'))).toBe(false);
    expect(result.stderr).not.toContain('force_commands');
  });
});
