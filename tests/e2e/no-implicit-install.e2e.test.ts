/**
 * @fileoverview F29 / F26 (S2 points 3 and 4): installing the package or
 * generating a PDF never changes the system, and Chrome's sandbox is on.
 */

import { execFileSync, spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { ROOT } from './cli-target-command';
import { CLI_PATHS } from '../utils/cli-paths.js';

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

function grepFiles(pattern: string, dirs: string[]): string[] {
  const result = spawnSync('grep', ['-rn', '-e', pattern, ...dirs], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  return result.stdout.split('\n').filter(Boolean);
}

describe('E2E: no implicit installs (F29)', () => {
  it('has no install-time lifecycle script', () => {
    for (const hook of ['preinstall', 'install', 'postinstall', 'prepare']) {
      if (hook === 'prepare') continue; // husky is a dev-only hook, checked below
      expect(pkg.scripts?.[hook], `scripts.${hook}`).toBeUndefined();
    }
    expect(pkg.scripts?.prepare ?? '').not.toMatch(/postinstall|puppeteer|apt-get/);
  });

  it('ships no postinstall script, and no source or script that runs apt-get', () => {
    expect(fs.existsSync(path.join(ROOT, 'scripts', 'postinstall.cjs'))).toBe(false);
    // Advice strings may name apt-get; running it means naming it as a command
    expect(grepFiles('[\'"`]apt-get[\'"`]', ['scripts', 'src'])).toEqual([]);
  });

  it('never spawns npx at run time', () => {
    expect(grepFiles("'npx", ['src'])).toEqual([]);
    expect(grepFiles('npx.cmd', ['src'])).toEqual([]);
  });

  it('keeps --no-sandbox out of the generators except behind the opt-in', () => {
    const hits = grepFiles("'--no-sandbox'", [
      'src/extensions/generators/pdf-generator.ts',
      'src/extensions/generators/pdf-connectors/system-chrome-connector.ts',
    ]);
    // Every hit sits in the conditional that only runs when the opt-in is set
    for (const hit of hits) {
      const [file, lineNo] = hit.split(':');
      const lines = fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n');
      const context = lines.slice(Math.max(0, Number(lineNo) - 6), Number(lineNo)).join('\n');
      expect(context, hit).toMatch(/noSandbox|isNoSandbox|resolveNoSandbox/);
    }
  });
});

describe('E2E: legal-md --no-sandbox is a documented option (F26)', () => {
  it('lists --no-sandbox and the environment variable in --help', () => {
    const out = execFileSync('node', [CLI_PATHS.main, '--help'], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    expect(out).toContain('--no-sandbox');
    expect(out).toContain('LEGAL_MD_NO_SANDBOX');
  });
});

describe('E2E: legal-md install-browser (F29)', () => {
  it('is routed by the unified entry point and documents what it downloads', () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-t21-home-'));
    try {
      const result = spawnSync('node', [CLI_PATHS.router, 'install-browser', '--help'], {
        cwd: ROOT,
        encoding: 'utf8',
        env: { ...process.env, HOME: home },
      });
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('install-browser');
      expect(result.stdout).toMatch(/download/i);
      // --help downloads nothing and creates nothing in the home directory
      expect(fs.readdirSync(home)).toEqual([]);
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });
});
