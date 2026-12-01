/**
 * @fileoverview `legal-md install-browser`: download Chrome for PDF output.
 *
 * This is the only code path that downloads a browser, and it runs only when
 * the user asks for it. Installing the package and generating a PDF never do.
 */

import { spawn } from 'child_process';
import { createRequire } from 'module';
import * as os from 'os';
import * as path from 'path';

interface Writable {
  write(text: string): unknown;
}

/** Collaborators of the command, replaceable in tests. */
export interface InstallBrowserDeps {
  /** Runs a program with a given environment and resolves with its exit code. */
  spawnProcess?: (command: string, args: string[], env: NodeJS.ProcessEnv) => Promise<number>;
  /** Path of the Puppeteer command-line program, or null when puppeteer is not installed. */
  resolveCli?: () => string | null;
  /** Directory the browser is downloaded into. */
  cacheDir?: string;
  stdout?: Writable;
  stderr?: Writable;
}

const HELP = `Usage: legal-md install-browser

Download Chrome for PDF output, into the cache Puppeteer reads
(PUPPETEER_CACHE_DIR, default ~/.cache/puppeteer-global).

This is the only command that downloads a browser. Installing legal-md and
generating a PDF never do. If you have Chrome, Chromium, Edge, Brave or Arc,
you do not need it: use --pdf-connector=system-chrome.
`;

function defaultResolveCli(): string | null {
  try {
    const require = createRequire(import.meta.url);
    const packageJson = require.resolve('puppeteer/package.json');
    const { bin } = require(packageJson) as { bin?: string | Record<string, string> };
    const relative = typeof bin === 'string' ? bin : bin?.puppeteer;
    return relative ? path.resolve(path.dirname(packageJson), relative) : null;
  } catch {
    return null;
  }
}

function defaultSpawn(command: string, args: string[], env: NodeJS.ProcessEnv): Promise<number> {
  return new Promise(resolve => {
    const child = spawn(command, args, { stdio: 'inherit', env });
    child.on('error', () => resolve(1));
    child.on('close', code => resolve(code ?? 1));
  });
}

/**
 * Run `legal-md install-browser`.
 *
 * @param args - Arguments after the command name
 * @returns The process exit code: 0 downloaded, 1 failed, 2 invalid arguments
 */
export async function runInstallBrowser(
  args: string[],
  deps: InstallBrowserDeps = {}
): Promise<number> {
  const stdout = deps.stdout ?? process.stdout;
  const stderr = deps.stderr ?? process.stderr;

  if (args.includes('--help') || args.includes('-h')) {
    stdout.write(HELP);
    return 0;
  }

  if (args.length > 0) {
    stderr.write(`Error: unknown argument ${args[0]}\n\n${HELP}`);
    return 2;
  }

  const cli = (deps.resolveCli ?? defaultResolveCli)();
  if (!cli) {
    stderr.write(
      'Error: the puppeteer package is not installed, so there is nothing to download Chrome with.\n' +
        'Install it with: npm install puppeteer\n'
    );
    return 1;
  }

  const cacheDir =
    deps.cacheDir ??
    process.env.PUPPETEER_CACHE_DIR ??
    path.join(os.homedir(), '.cache', 'puppeteer-global');

  stdout.write(`Downloading Chrome into ${cacheDir}\n`);
  const code = await (deps.spawnProcess ?? defaultSpawn)(
    process.execPath,
    [cli, 'browsers', 'install', 'chrome'],
    { ...process.env, PUPPETEER_CACHE_DIR: cacheDir, PUPPETEER_SKIP_DOWNLOAD: 'false' }
  );

  if (code !== 0) {
    stderr.write(`Error: the Chrome download failed (exit code ${code}).\n`);
  }
  return code;
}
