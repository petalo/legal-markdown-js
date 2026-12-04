/**
 * @fileoverview Private per-run temporary directories.
 *
 * Rendering a PDF needs the document on disk for a moment (the browser loads
 * it from a file). That copy must not sit in a predictable, shared place: a
 * name derived from the clock collides between concurrent renders, and the
 * default permissions let other local users read the contract or swap it
 * before the browser opens it.
 *
 * Every caller gets its own `mkdtemp` directory under the system temp dir,
 * created with mode 0700, with files written 0600. The directory is removed
 * when the caller is done, when the callback throws, and when the process is
 * terminated by a signal or exits.
 *
 * @module utils/private-temp-dir
 */

import * as fs from 'fs';
import * as fsp from 'fs/promises';
import * as os from 'os';
import * as path from 'path';

/** Prefix of every directory created by this module. */
export const PRIVATE_TEMP_PREFIX = 'legal-md-render-';

const SIGNALS: NodeJS.Signals[] = ['SIGINT', 'SIGTERM', 'SIGHUP'];

/** Directories that exist right now and must be removed on exit or signal. */
const liveDirs = new Set<string>();
let hooksInstalled = false;

function removeAllSync(): void {
  for (const dir of liveDirs) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      /* best effort: nothing else can be done while the process is going down */
    }
  }
  liveDirs.clear();
}

const signalHandlers = new Map<NodeJS.Signals, () => void>();

function uninstallHooks(): void {
  if (!hooksInstalled) return;
  process.removeListener('exit', removeAllSync);
  for (const [signal, handler] of signalHandlers) {
    process.removeListener(signal, handler);
  }
  signalHandlers.clear();
  hooksInstalled = false;
}

function installHooks(): void {
  if (hooksInstalled) return;
  hooksInstalled = true;
  process.on('exit', removeAllSync);
  for (const signal of SIGNALS) {
    const handler = (): void => {
      removeAllSync();
      uninstallHooks();
      // Installing a listener replaced Node's default "terminate" behaviour.
      // Give it back, unless the application has its own handler for the signal.
      if (process.listenerCount(signal) === 0) {
        process.kill(process.pid, signal);
      }
    };
    signalHandlers.set(signal, handler);
    process.on(signal, handler);
  }
}

/** A directory only the current user can read, removed by {@link PrivateTempDir.dispose}. */
export interface PrivateTempDir {
  /** Absolute path of the directory. */
  readonly path: string;
  /**
   * Write a file directly inside the directory (mode 0600).
   *
   * @param name - Plain file name; separators and `..` are rejected.
   * @returns Absolute path of the written file
   */
  writeFile(name: string, content: string | Uint8Array): Promise<string>;
  /** Resolve a plain file name inside the directory without creating it. */
  resolve(name: string): string;
  /** Remove the directory and everything in it. Safe to call more than once. */
  dispose(): Promise<void>;
}

/** Number of private temp directories that currently exist (for tests). */
export function liveTempDirCount(): number {
  return liveDirs.size;
}

/**
 * Create a private temporary directory.
 *
 * @param prefix - Name prefix inside the system temp dir
 * @returns The directory handle; the caller must call `dispose()`
 */
export async function createPrivateTempDir(
  prefix: string = PRIVATE_TEMP_PREFIX
): Promise<PrivateTempDir> {
  const dirPath = await fsp.mkdtemp(path.join(os.tmpdir(), prefix));
  liveDirs.add(dirPath);
  installHooks();
  // mkdtemp already uses 0700; make it explicit so it does not depend on the platform
  await fsp.chmod(dirPath, 0o700).catch(() => undefined);

  const resolveName = (name: string): string => {
    const target = path.resolve(dirPath, name);
    if (path.dirname(target) !== dirPath || name === '..' || name === '.') {
      throw new Error(`Refusing to use "${name}": it is outside the private temp directory`);
    }
    return target;
  };

  let disposed = false;
  return {
    path: dirPath,
    resolve: resolveName,
    async writeFile(name, content) {
      const target = resolveName(name);
      await fsp.writeFile(target, content, { mode: 0o600 });
      return target;
    },
    async dispose() {
      if (disposed) return;
      disposed = true;
      liveDirs.delete(dirPath);
      if (liveDirs.size === 0) uninstallHooks();
      await fsp.rm(dirPath, { recursive: true, force: true });
    },
  };
}

/**
 * Run `fn` with a private temporary directory and always remove it afterwards.
 *
 * @param fn - Work that needs the directory
 * @returns Whatever `fn` returns
 */
export async function withPrivateTempDir<T>(fn: (dir: PrivateTempDir) => Promise<T>): Promise<T> {
  const dir = await createPrivateTempDir();
  try {
    return await fn(dir);
  } finally {
    await dir.dispose();
  }
}
