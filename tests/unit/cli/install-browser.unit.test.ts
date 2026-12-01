/**
 * @fileoverview F29: the browser is downloaded only when the user runs
 * `legal-md install-browser`; nothing else installs one.
 */

import * as os from 'os';
import * as path from 'path';
import { runInstallBrowser } from '../../../src/cli/install-browser';

function sink() {
  const chunks: string[] = [];
  return { write: (text: string) => void chunks.push(text), text: () => chunks.join('') };
}

describe('legal-md install-browser (F29)', () => {
  it('downloads Chrome through the Puppeteer CLI of this package, never through npx', async () => {
    const spawnProcess = vi.fn().mockResolvedValue(0);
    const out = sink();

    const code = await runInstallBrowser([], {
      spawnProcess,
      resolveCli: () => '/pkg/node_modules/puppeteer/lib/puppeteer/node/cli.js',
      cacheDir: '/cache/dir',
      stdout: out,
      stderr: sink(),
    });

    expect(code).toBe(0);
    expect(spawnProcess).toHaveBeenCalledTimes(1);
    const [command, args, env] = spawnProcess.mock.calls[0];
    expect(command).toBe(process.execPath);
    expect(args).toEqual([
      '/pkg/node_modules/puppeteer/lib/puppeteer/node/cli.js',
      'browsers',
      'install',
      'chrome',
    ]);
    expect(env.PUPPETEER_CACHE_DIR).toBe('/cache/dir');
    expect(env.PUPPETEER_SKIP_DOWNLOAD).toBe('false');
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
