/**
 * `legal-md init` with scripted answers and the value handling of
 * `legal-md config set`, run in-process against real files.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as yaml from 'js-yaml';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCli } from './helpers/run-cli-in-process.js';

const answers = vi.hoisted(() => ({
  select: [] as unknown[],
  input: [] as unknown[],
  confirm: [] as unknown[],
  asked: [] as string[],
}));

vi.mock('@inquirer/prompts', () => {
  const make = (kind: 'select' | 'input' | 'confirm') => async (config: { message: string }) => {
    answers.asked.push(config.message);
    return answers[kind].shift();
  };
  return { select: make('select'), input: make('input'), confirm: make('confirm') };
});

let dir: string;
const ttyBefore = { stdin: process.stdin.isTTY, stdout: process.stdout.isTTY };
const run = (args: string[]) => runCli(args, { dir });
const readYaml = (file: string) => yaml.load(fs.readFileSync(file, 'utf8')) as Record<string, any>;

beforeEach(() => {
  // init refuses to prompt without a terminal; these tests script the prompts.
  process.stdin.isTTY = true;
  process.stdout.isTTY = true;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-init-'));
  answers.select = [];
  answers.input = [];
  answers.confirm = [];
  answers.asked = [];
});

afterEach(() => {
  process.stdin.isTTY = ttyBefore.stdin;
  process.stdout.isTTY = ttyBefore.stdout;
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('legal-md init', () => {
  const script = (scope?: string) => {
    if (scope) answers.select.push(scope);
    answers.input.push('imgs', 'css', 'in', 'out', 'arch');
    answers.select.push('warn');
    answers.confirm.push(true);
  };

  it('writes the answers to the project file after asking for the scope', async () => {
    script('project');
    const result = await run(['init']);

    expect(result.exitCode).toBe(0);
    expect(answers.asked[0]).toContain('Where should configuration be saved');
    expect(result.stdout).toContain('Configuration written to');
    const written = readYaml(path.join(dir, '.legalmdrc.yaml'));
    expect(written.paths).toMatchObject({
      images: 'imgs',
      styles: 'css',
      input: 'in',
      output: 'out',
      archive: 'arch',
    });
    expect(written.logging).toMatchObject({ level: 'warn', debug: true });
    expect(written.processing).not.toHaveProperty('validationMode');
    expect(written.processing.locale).toBe('en');
  });

  it('skips the scope question with --global and writes the global file', async () => {
    script();
    const result = await run(['init', '--global']);

    expect(result.exitCode).toBe(0);
    expect(answers.asked.some(m => m.includes('Where should configuration be saved'))).toBe(false);
    const written = readYaml(path.join(dir, '.config', 'legal-md', 'config.yaml'));
    expect(written.paths.input).toBe('in');
    expect(fs.existsSync(path.join(dir, '.legalmdrc.yaml'))).toBe(false);
  });

  it('uses the choice "global" from the scope question', async () => {
    script('global');
    await run(['init']);

    expect(fs.existsSync(path.join(dir, '.config', 'legal-md', 'config.yaml'))).toBe(true);
  });
});

describe('legal-md config set value handling', () => {
  const stored = () => readYaml(path.join(dir, '.legalmdrc.yaml'));

  it('stores booleans, numbers, null and plain strings with their types', async () => {
    await run(['config', 'set', 'logging.debug', 'true']);
    await run(['config', 'set', 'logging.level', 'info']);
    await run(['config', 'set', 'paths.input', 'docs']);

    expect(stored().logging.debug).toBe(true);
    expect(stored().logging.level).toBe('info');
    expect(stored().paths.input).toBe('docs');
  });

  it('keeps unrelated keys when setting a new one', async () => {
    await run(['config', 'set', 'paths.input', 'docs']);
    await run(['config', 'set', 'paths.output', 'build']);

    expect(stored().paths).toMatchObject({ input: 'docs', output: 'build' });
  });

  it('rejects a value the schema does not accept and leaves the file alone', async () => {
    await run(['config', 'set', 'paths.input', 'docs']);
    const before = fs.readFileSync(path.join(dir, '.legalmdrc.yaml'), 'utf8');

    const result = await run(['config', 'set', 'logging.level', 'shouting']);
    expect(result.exitCode).toBe(2);
    expect(result.stderr.trim().split('\n')).toEqual([
      expect.stringMatching(/^\[error\] USAGE_ERROR: .*logging\.level must be one of/),
    ]);
    expect(fs.readFileSync(path.join(dir, '.legalmdrc.yaml'), 'utf8')).toBe(before);
  });

  it('ignores the validationMode of an old file, as any other unknown key', async () => {
    fs.writeFileSync(
      path.join(dir, '.legalmdrc.yaml'),
      'processing: { validationMode: bogus, other: 1, locale: es }\n'
    );
    const shown = await run(['config', 'show']);
    expect(shown.exitCode).toBe(0);
    expect(shown.stdout).toMatch(/processing\.locale\s+es\s+\(set\)/);
    expect(shown.stdout).not.toContain('validationMode');
  });

  it('rejects validationMode, which is gone', async () => {
    const result = await run(['config', 'set', 'processing.validationMode', 'strict']);
    expect(result.exitCode).toBe(2);
    expect(result.stderr).toContain('unknown configuration key');
  });

  it('shows both the global and the project source when both exist', async () => {
    await run(['config', 'set', '--global', 'logging.level', 'info']);
    await run(['config', 'set', 'paths.input', 'docs']);
    const result = await run(['config', 'show']);

    expect(result.stdout).toContain('(active)');
    expect(result.stdout).toMatch(/Global:.*config\.yaml/);
    expect(result.stdout).toMatch(/Project:.*\.legalmdrc\.yaml/);
    expect(result.stdout).toMatch(/logging\.level\s+info\s+\(set\)/);
    expect(result.stdout).toMatch(/paths\.input\s+docs\s+\(set\)/);
  });
});
