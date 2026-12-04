/**
 * Runs the real `src/cli/index.ts` program inside the test process so that the
 * CLI is exercised end to end (argument parsing, config loading, file writes)
 * and its code is visible to the coverage report.
 *
 * Isolation: cwd and HOME point to a throw-away directory, `process.exit` is
 * turned into an exception and console/stdout output is captured. Nothing is
 * written outside the directory the caller provides.
 */
import { Readable } from 'node:stream';
import { Command } from 'commander';
import { vi } from 'vitest';

export interface CliRun {
  /** Exit code passed to process.exit, or 0 when the program ended normally. */
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface CliRunOptions {
  /** Directory used as cwd, and as HOME unless `home` says otherwise. */
  dir: string;
  /** Directory used as HOME for the run. */
  home?: string;
  /** Text served on process.stdin. */
  stdin?: string;
}

class CliExit extends Error {
  constructor(public readonly code: number) {
    super(`process.exit(${code})`);
  }
}

// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;]*m/g;

export async function runCli(
  args: string[],
  options: CliRunOptions,
  entry: 'index' | 'interactive/index' = 'index'
): Promise<CliRun> {
  const home = options.home ?? options.dir;
  let stdout = '';
  let stderr = '';
  const format = (parts: unknown[]) =>
    parts
      .map(p => (typeof p === 'string' ? p : p instanceof Error ? p.message : JSON.stringify(p)))
      .join(' ') + '\n';

  const originalArgv = process.argv;
  const originalExitCode = process.exitCode;
  const originalHome = process.env.HOME;
  const stdinDescriptor = Object.getOwnPropertyDescriptor(process, 'stdin');

  process.exitCode = undefined;
  process.argv = ['node', 'legal-md', ...args];
  process.env.HOME = home;
  // Worker threads get a copy of process.env, so os.homedir() would still point
  // at the real home directory. Replace it for the modules loaded below.
  for (const id of ['os', 'node:os']) {
    vi.doMock(id, async importOriginal => {
      const original = await importOriginal<typeof import('node:os')>();
      return {
        ...original,
        default: { ...original, homedir: () => home },
        homedir: () => home,
      };
    });
  }
  vi.spyOn(process, 'cwd').mockReturnValue(options.dir);
  vi.spyOn(console, 'log').mockImplementation((...parts) => {
    stdout += format(parts);
  });
  vi.spyOn(console, 'error').mockImplementation((...parts) => {
    stderr += format(parts);
  });
  vi.spyOn(process.stdout, 'write').mockImplementation(chunk => {
    stdout += String(chunk);
    return true;
  });
  // The logger writes its warnings straight to stderr
  vi.spyOn(process.stderr, 'write').mockImplementation(chunk => {
    stderr += String(chunk);
    return true;
  });
  // The real process.exit never returns, so the first code is the exit code. The
  // thrown stand-in can be caught by the program's own catch-all, which may call
  // process.exit again with a different code; that second call must not win.
  let firstExit: number | undefined;
  vi.spyOn(process, 'exit').mockImplementation(((code?: number) => {
    firstExit ??= code ?? 0;
    throw new CliExit(firstExit);
  }) as never);
  if (options.stdin !== undefined) {
    Object.defineProperty(process, 'stdin', {
      value: Readable.from([options.stdin]),
      configurable: true,
    });
  }

  // `program.parse()` does not return the promise of async actions. Run
  // parseAsync instead so the test can wait for the command to finish.
  let pending: Promise<unknown> = Promise.resolve();
  vi.spyOn(Command.prototype, 'parse').mockImplementation(function (this: Command) {
    pending = this.parseAsync(process.argv);
    return this;
  });

  let exitCode = 0;
  try {
    vi.resetModules();
    if (entry === 'index') {
      await import('../../../../src/cli/index.js');
    } else {
      await import('../../../../src/cli/interactive/index.js');
    }
    await pending;
    exitCode = Number(process.exitCode ?? 0);
  } catch (error) {
    if (error instanceof CliExit) {
      exitCode = error.code;
    } else {
      throw error;
    }
  } finally {
    vi.restoreAllMocks();
    vi.doUnmock('os');
    vi.doUnmock('node:os');
    process.argv = originalArgv;
    process.exitCode = originalExitCode;
    if (originalHome === undefined) delete process.env.HOME;
    else process.env.HOME = originalHome;
    if (stdinDescriptor) Object.defineProperty(process, 'stdin', stdinDescriptor);
  }

  return { exitCode, stdout: stdout.replace(ANSI, ''), stderr: stderr.replace(ANSI, '') };
}
