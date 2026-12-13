/**
 * @fileoverview CLI targets for the e2e suites.
 *
 * The Node target always runs, from the TypeScript sources. The compiled
 * binary target runs only when `LEGAL_MD_BINARY` names a binary built with
 * `npm run build:binary` (the macOS CI job does this). Without it the binary
 * variants are skipped: they never fall back to the Node CLI, so a green run
 * cannot pass off the Node CLI as the binary, and the suite never compiles
 * anything during test collection.
 */
import * as fs from 'fs';
import * as path from 'path';
import { CLI_PATHS } from '../utils/cli-paths.js';

export const ROOT = path.resolve(process.cwd());
/** The Node target runs the sources, not `dist/`. */
export const NODE_CLI = CLI_PATHS.main;

/** Environment variable that selects the compiled binary under test. */
export const BINARY_ENV = 'LEGAL_MD_BINARY';

/**
 * Shell command that runs the compiled binary, or `null` when no binary was
 * requested. Throws when `LEGAL_MD_BINARY` is set but does not name an
 * executable file, so a misconfigured job fails instead of skipping.
 */
export function resolveBinaryCommand(): string | null {
  const requested = process.env[BINARY_ENV];
  if (!requested) {
    return null;
  }

  const binary = path.resolve(ROOT, requested);
  try {
    fs.accessSync(binary, fs.constants.X_OK);
  } catch {
    throw new Error(
      `${BINARY_ENV}=${requested} does not name an executable file (${binary}). ` +
        'Build it with `npm run build:binary` or unset the variable.'
    );
  }
  return `"${binary}"`;
}
