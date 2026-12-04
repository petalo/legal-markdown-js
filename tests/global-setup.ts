/**
 * Vitest global setup: make sure the git-ignored generated sources exist, so
 * `npx vitest run` works on a clean checkout without a prior build.
 */
import { execFileSync } from 'child_process';
import * as path from 'path';
import { fileURLToPath } from 'url';

export default function setup(): void {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  execFileSync(process.execPath, [path.join(root, 'scripts', 'ensure-generated.cjs')], {
    cwd: root,
    stdio: 'inherit',
  });
}
