/**
 * @fileoverview `legal-md ui` as a process, through the router. A spawned test has no
 * terminal; the questions themselves are covered by `interactive-flow.unit.test.ts`.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { CLI_PATHS } from '../../utils/cli-paths.js';

describe('legal-md ui without a terminal', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-ui-notty-'));
    fs.writeFileSync(path.join(dir, 'contract.md'), 'Text.\n');
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  const ui = (...args: string[]) =>
    spawnSync('node', [CLI_PATHS.router, 'ui', ...args], {
      cwd: dir,
      input: 'contract.md\n',
      encoding: 'utf8',
      env: { ...process.env, HOME: dir },
    });

  it('exits with 2, says what to use and touches nothing', () => {
    const { status, stdout, stderr } = ui();

    expect(status).toBe(2);
    expect(stdout).toBe('');
    expect(stderr).toContain('ui needs a terminal');
    expect(stderr).toContain('legal-md <input> [output]');
    expect(fs.readdirSync(dir)).toEqual(['contract.md']);
  }, 40000);

  it('answers --help and --version', () => {
    const help = ui('--help');
    expect(help.status).toBe(0);
    expect(help.stdout).toContain('Usage: legal-md ui');
    expect(help.stdout).toContain('experimental');

    const version = ui('--version');
    expect(version.status).toBe(0);
    expect(version.stdout).toMatch(/^\d+\.\d+\.\d+/);
  }, 40000);
});
