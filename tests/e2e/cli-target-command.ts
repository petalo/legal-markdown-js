import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { CLI_PATHS } from '../utils/cli-paths.js';

export const ROOT = path.resolve(process.cwd());
/** The Node target runs the sources, not `dist/`. */
export const NODE_CLI = CLI_PATHS.main;

const COMPILED_BINARY = path.join(ROOT, 'dist', 'bin', 'legal-md');

function hasBun(): boolean {
  try {
    execSync('bun --version', { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

function tryBuildCompiledBinary(): void {
  if (!hasBun()) {
    return;
  }

  try {
    execSync('npm run -s build:binary', {
      cwd: ROOT,
      stdio: 'pipe',
    });
  } catch {
    // Fall back to node CLI when binary compilation is not available.
  }
}

/** Newest mtime of the inputs the binary is compiled from. */
function newestSourceMtime(): number {
  let newest = fs.statSync(path.join(ROOT, 'llms.txt')).mtimeMs;
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      // src/generated is rewritten by every build and is not a source of truth.
      if (entry.name === 'node_modules' || entry.name === 'generated') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else newest = Math.max(newest, fs.statSync(full).mtimeMs);
    }
  };
  walk(path.join(ROOT, 'src'));
  return newest;
}

function isBinaryStale(): boolean {
  return fs.statSync(COMPILED_BINARY).mtimeMs < newestSourceMtime();
}

export function resolveBinaryCommand(): string {
  if (!fs.existsSync(COMPILED_BINARY) || isBinaryStale()) {
    tryBuildCompiledBinary();
  }

  if (fs.existsSync(COMPILED_BINARY)) {
    return `"${COMPILED_BINARY}"`;
  }

  return `node "${NODE_CLI}"`;
}
