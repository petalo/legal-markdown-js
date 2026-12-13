/**
 * `legalmd.config.ts` is compiled with the `typescript` package, which is not a
 * dependency. The process below cannot find it, as in a clean install.
 */
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getBestCliPath } from '../../utils/cli-paths.js';

const WITHOUT_TYPESCRIPT = `
import { registerHooks } from 'node:module';
registerHooks({
  resolve(specifier, context, next) {
    if (specifier !== 'typescript') return next(specifier, context);
    throw Object.assign(new Error("Cannot find package 'typescript' imported from loaders.js"), {
      code: 'ERR_MODULE_NOT_FOUND',
    });
  },
});
`;

describe('legalmd.config.ts', () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-ts-')));
    fs.writeFileSync(
      path.join(dir, 'legalmd.config.ts'),
      'const format: string = "Letter";\nexport default { pdf: { format } };\n'
    );
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  const get = (...nodeArgs: string[]) =>
    spawnSync('node', [...nodeArgs, getBestCliPath(), 'config', 'get', 'pdf.format'], {
      cwd: dir,
      env: { ...process.env, HOME: dir, NO_COLOR: '1' },
      encoding: 'utf8',
    });

  it('is read when typescript is there', () => {
    expect(get()).toMatchObject({ status: 0, stdout: 'Letter\n' });
  }, 30000);

  it('is an error that says what to do when it is not', () => {
    fs.writeFileSync(path.join(dir, 'hook.mjs'), WITHOUT_TYPESCRIPT);
    const { status, stderr } = get('--import', path.join(dir, 'hook.mjs'));
    expect(status).toBe(2);
    expect(stderr).toMatch(
      /^\[error\] USAGE_ERROR: \S+legalmd\.config\.ts needs the typescript package/
    );
    expect(stderr).toContain('npm install typescript');
    expect(stderr).toContain('legalmd.config.js or .legalmdrc.yaml');
  }, 30000);
});
