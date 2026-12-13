/**
 * @fileoverview F83: `legal-md init` must not overwrite a config without
 * confirmation and must not crash without a terminal.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { CLI_PATHS } from '../utils/cli-paths';

const dirs: string[] = [];
function tmp(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lm-init-'));
  dirs.push(d);
  return d;
}
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
  vi.restoreAllMocks();
  vi.resetModules();
});

/** Run `legal-md init ...` with no terminal (stdin is /dev/null, stdout a pipe). */
function runInit(cwd: string, home: string, args: string[] = []) {
  return spawnSync('node', [CLI_PATHS.main, 'init', ...args], {
    cwd,
    encoding: 'utf8',
    timeout: 20000,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, HOME: home, USERPROFILE: home },
  });
}

describe('F83: legal-md init without a terminal', () => {
  it('exits 2 with a one-line message and no stack trace, writing nothing', () => {
    const cwd = tmp();
    const home = tmp();
    const r = runInit(cwd, home);
    expect(r.status).toBe(2);
    const lines = r.stderr.trim().split('\n');
    expect(lines).toHaveLength(1);
    expect(r.stderr).toMatch(/--yes/);
    expect(r.stderr).not.toMatch(/\n\s+at /);
    expect(fs.existsSync(path.join(cwd, '.legalmdrc.yaml'))).toBe(false);
  });

  it('leaves an existing config untouched when there is no terminal', () => {
    const cwd = tmp();
    const home = tmp();
    const cfg = path.join(cwd, '.legalmdrc.yaml');
    fs.writeFileSync(cfg, 'paths:\n  input: my-hand-written\n');
    const r = runInit(cwd, home);
    expect(r.status).toBe(2);
    expect(fs.readFileSync(cfg, 'utf8')).toBe('paths:\n  input: my-hand-written\n');
  });

  it('--yes writes the defaults without prompting', () => {
    const cwd = tmp();
    const home = tmp();
    const r = runInit(cwd, home, ['--yes']);
    expect(r.status).toBe(0);
    expect(fs.existsSync(path.join(cwd, '.legalmdrc.yaml'))).toBe(true);
  });

  it('--yes keeps the values of the existing config as the defaults', () => {
    const cwd = tmp();
    const home = tmp();
    const cfg = path.join(cwd, '.legalmdrc.yaml');
    fs.writeFileSync(cfg, 'paths:\n  input: my-hand-written\n');
    const r = runInit(cwd, home, ['--yes']);
    expect(r.status).toBe(0);
    expect(fs.readFileSync(cfg, 'utf8')).toContain('my-hand-written');
  });
});

describe('F83: legal-md init asks before overwriting', () => {
  async function runWithAnswers(confirmAnswer: boolean, cwd: string) {
    const confirm = vi.fn(async (opts: { message: string }) =>
      /overwrite/i.test(opts.message) ? confirmAnswer : false
    );
    vi.doMock('@inquirer/prompts', () => ({
      confirm,
      select: vi.fn(async (o: { default?: string }) => o.default ?? 'project'),
      input: vi.fn(async (o: { default?: string }) => o.default ?? ''),
    }));
    const { runInit: run } = await import('../../src/cli/init-command');
    const cfg = path.join(cwd, '.legalmdrc.yaml');
    const result = await run(
      {},
      {
        isTTY: true,
        getProjectConfigPath: () => cfg,
        getGlobalConfigPath: () => path.join(cwd, 'global.yaml'),
        writeConfigFile: (p, c) => fs.writeFileSync(p, JSON.stringify(c)),
      }
    );
    return { confirm, result, cfg };
  }

  it('declining leaves the file byte-identical', async () => {
    const cwd = tmp();
    fs.writeFileSync(path.join(cwd, '.legalmdrc.yaml'), 'hand: written\n');
    const { confirm, result, cfg } = await runWithAnswers(false, cwd);
    expect(confirm).toHaveBeenCalled();
    expect(result.written).toBe(false);
    expect(fs.readFileSync(cfg, 'utf8')).toBe('hand: written\n');
  });

  it('accepting overwrites it', async () => {
    const cwd = tmp();
    fs.writeFileSync(path.join(cwd, '.legalmdrc.yaml'), 'hand: written\n');
    const { result, cfg } = await runWithAnswers(true, cwd);
    expect(result.written).toBe(true);
    expect(fs.readFileSync(cfg, 'utf8')).not.toBe('hand: written\n');
  });
});
