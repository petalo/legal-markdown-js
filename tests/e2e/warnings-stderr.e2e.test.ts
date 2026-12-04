/**
 * @fileoverview F9 / U4: warnings reach the user on stderr by default.
 *
 * - a missing import is reported on stderr, with and without LOG_LEVEL=warn
 * - a missing explicit stylesheet is an error on stderr (exit 3), never on stdout
 * - nothing is written to stdout besides the document, so `--stdout` stays clean
 * - `LOG_LEVEL=error` and `logging.level` are honoured when a warning is written
 */

import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { getBestCliPath } from '../utils/cli-paths.js';

const cli = getBestCliPath();

describe('E2E: warnings reach stderr (F9)', () => {
  let dir: string;

  function run(args: string[], env: Record<string, string> = {}) {
    const childEnv: NodeJS.ProcessEnv = { ...process.env, ...env };
    if (!('LOG_LEVEL' in env)) delete childEnv.LOG_LEVEL;
    return spawnSync('node', [cli, ...args], { cwd: dir, env: childEnv, encoding: 'utf-8' });
  }

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t15-'));
    fs.writeFileSync(path.join(dir, 'imp.md'), 'l. A\n\n@import parts/zzz.md\n');
    fs.writeFileSync(path.join(dir, 'field.md'), 'A {{zzz}}\n');
    fs.writeFileSync(path.join(dir, 'x.md'), 'l. A\n');
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('reports a missing import as an error, with nothing on stdout (U4, F8)', () => {
    const r = run(['imp.md', '--stdout']);
    expect(r.status).toBe(3);
    expect(r.stderr).toContain(
      '[error] IMPORT_PROCESSING_ERROR: imp.md:3: @import parts/zzz.md: file not found'
    );
    expect(r.stdout).toBe('');
  });

  it('reports an unresolved field on stderr by default and with LOG_LEVEL=warn', () => {
    expect(run(['field.md', '--stdout']).stderr).toMatch(/\[WARN\].*zzz/);
    expect(run(['field.md', '--stdout'], { LOG_LEVEL: 'warn' }).stderr).toMatch(/\[WARN\].*zzz/);
  });

  it('keeps stdout free of warnings in --stdout mode', () => {
    const r = run(['field.md', '--stdout']);
    expect(r.stdout).not.toMatch(/\[WARN\]|unresolved/i);
    expect(r.stdout).toContain('A');
  });

  it('reports a missing explicit stylesheet on stderr (C50)', () => {
    const r = run(['x.md', '--html', '--css', 'nope.css', '--stdout']);
    expect(r.status).toBe(3);
    expect(r.stderr).toMatch(/\[error\] INPUT_READ_ERROR: .*nope\.css/);
    expect(r.stdout).toBe('');
  });

  it('stays silent when LOG_LEVEL=error (level is read at write time)', () => {
    const r = run(['field.md', '--stdout'], { LOG_LEVEL: 'error' });
    expect(r.stderr).not.toMatch(/\[WARN\]/);
  });
});
