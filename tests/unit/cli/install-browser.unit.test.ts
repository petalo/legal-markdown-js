/**
 * @fileoverview F29: the browser is downloaded only when the user runs
 * `legal-md install-browser`; nothing else installs one.
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { PUPPETEER_REVISIONS } from 'puppeteer-core/internal/revisions.js';
import { runInstallBrowser } from '../../../src/cli/install-browser';

function sink() {
  const chunks: string[] = [];
  return { write: (text: string) => void chunks.push(text), text: () => chunks.join('') };
}

describe('legal-md install-browser (F29)', () => {
  it('downloads the Chrome of the installed puppeteer-core, never through npx', async () => {
    const spawnProcess = vi.fn().mockResolvedValue(0);
    const out = sink();

    const code = await runInstallBrowser([], {
      spawnProcess,
      resolveCli: () => '/pkg/node_modules/@puppeteer/browsers/lib/main-cli.js',
      cacheDir: '/cache/dir',
      stdout: out,
      stderr: sink(),
    });

    expect(code).toBe(0);
    expect(spawnProcess).toHaveBeenCalledTimes(1);
    const [command, args, env] = spawnProcess.mock.calls[0];
    expect(command).toBe(process.execPath);
    expect(args).toEqual([
      '/pkg/node_modules/@puppeteer/browsers/lib/main-cli.js',
      'install',
      `chrome@${PUPPETEER_REVISIONS.chrome}`,
      '--path',
      '/cache/dir',
    ]);
    expect(env.PUPPETEER_CACHE_DIR).toBe('/cache/dir');
    expect(out.text()).toContain('/cache/dir');
  });

  it('prints help and downloads nothing for --help', async () => {
    const spawnProcess = vi.fn();
    const out = sink();

    const code = await runInstallBrowser(['--help'], {
      spawnProcess,
      resolveCli: () => '/x',
      stdout: out,
      stderr: sink(),
    });

    expect(code).toBe(0);
    expect(spawnProcess).not.toHaveBeenCalled();
    expect(out.text()).toMatch(/install-browser/);
    expect(out.text()).toMatch(/download/i);
  });

  it('finds its downloader among the dependencies of this package', async () => {
    const spawnProcess = vi.fn().mockResolvedValue(0);
    await runInstallBrowser([], { spawnProcess, stdout: sink(), stderr: sink() });

    const [, [cli, , browser]] = spawnProcess.mock.calls[0];
    expect(cli).toMatch(/@puppeteer[\\/]browsers[\\/]lib[\\/]main-cli\.js$/);
    expect(fs.existsSync(cli)).toBe(true);
    // An exact version, so the download never moves on its own to one puppeteer-core does not know
    expect(browser).toMatch(/^chrome@\d+(\.\d+){3}$/);
  });

  it('reports a puppeteer-core that is not installed', async () => {
    const spawnProcess = vi.fn();
    const err = sink();

    const code = await runInstallBrowser([], {
      spawnProcess,
      resolveCli: () => '/x',
      resolveChromeVersion: () => Promise.reject(new Error('Cannot find package')),
      stdout: sink(),
      stderr: err,
    });

    expect(code).toBe(1);
    expect(spawnProcess).not.toHaveBeenCalled();
    expect(err.text()).toContain('npm install puppeteer-core');
  });

  it('reports a missing puppeteer package with a non-zero code and downloads nothing', async () => {
    const spawnProcess = vi.fn();
    const err = sink();

    const code = await runInstallBrowser([], {
      spawnProcess,
      resolveCli: () => null,
      stdout: sink(),
      stderr: err,
    });

    expect(code).toBe(1);
    expect(spawnProcess).not.toHaveBeenCalled();
    expect(err.text()).toContain('npm install puppeteer');
  });

  it('passes the download failure code through', async () => {
    const code = await runInstallBrowser([], {
      spawnProcess: vi.fn().mockResolvedValue(3),
      resolveCli: () => '/x',
      stdout: sink(),
      stderr: sink(),
    });
    expect(code).toBe(3);
  });

  it('rejects unknown arguments with code 2', async () => {
    const spawnProcess = vi.fn();
    const err = sink();
    const code = await runInstallBrowser(['--bogus'], {
      spawnProcess,
      resolveCli: () => '/x',
      stdout: sink(),
      stderr: err,
    });
    expect(code).toBe(2);
    expect(spawnProcess).not.toHaveBeenCalled();
    expect(err.text()).toContain('--bogus');
  });

  it('defaults the cache to the same global cache the PDF generator reads', async () => {
    const spawnProcess = vi.fn().mockResolvedValue(0);
    const previous = process.env.PUPPETEER_CACHE_DIR;
    delete process.env.PUPPETEER_CACHE_DIR;
    try {
      await runInstallBrowser([], {
        spawnProcess,
        resolveCli: () => '/x',
        stdout: sink(),
        stderr: sink(),
      });
    } finally {
      if (previous !== undefined) process.env.PUPPETEER_CACHE_DIR = previous;
    }
    expect(spawnProcess.mock.calls[0][2].PUPPETEER_CACHE_DIR).toBe(
      path.join(os.homedir(), '.cache', 'puppeteer-global')
    );
  });
});
