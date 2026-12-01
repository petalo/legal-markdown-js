/**
 * @fileoverview Centralized CLI entry points for tests.
 *
 * CLI-level tests run the TypeScript sources through small launchers
 * (`cli-source.mjs`, `cli-source-interactive.mjs`), never a `dist/` build. A
 * stale or missing build can therefore neither hide a regression nor make the
 * suite fail on a clean checkout. The launchers are located relative to this
 * file, so the tests do not depend on the working directory.
 */

import * as path from 'path';
import { fileURLToPath } from 'url';

const utilsDir = path.dirname(fileURLToPath(import.meta.url));

export const CLI_PATHS = {
  /** Main CLI, run from `src/cli/index.ts`. Use as `node "<path>"`. */
  main: path.join(utilsDir, 'cli-source.mjs'),

  /** Unified entry point (routes `ui`, `playground`, `install-browser`), run from `src/cli/main.ts`. */
  router: path.join(utilsDir, 'cli-source-router.mjs'),

  /** Interactive CLI, run from `src/cli/interactive/index.ts`. */
  interactive: path.join(utilsDir, 'cli-source-interactive.mjs'),
} as const;

/** Path of the CLI entry that tests should spawn with `node`. */
export function getBestCliPath(): string {
  return CLI_PATHS.main;
}
