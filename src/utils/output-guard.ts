/**
 * @fileoverview Guard against writing an output over the input document.
 *
 * Every write that follows a read of a source document goes through
 * {@link assertOutputsAreNotInput} first. Paths are compared by what they
 * resolve to, not by how they are spelled: `./a.md`, `sub/../a.md`, a symlink
 * to it and a hard link all count as the input.
 *
 * @module utils/output-guard
 */

import * as fs from 'fs';
import * as path from 'path';
import { OutputCollisionError } from '../errors/index.js';

/**
 * Canonical form of a path that may not exist yet: the real path of its
 * deepest existing ancestor with the remaining names appended.
 */
function canonicalPath(target: string): string {
  const resolved = path.resolve(target);
  const pending: string[] = [];
  let current = resolved;
  for (;;) {
    try {
      return path.join(fs.realpathSync(current), ...pending.reverse());
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return resolved;
      pending.push(path.basename(current));
      current = parent;
    }
  }
}

/** True when both paths are the same file on disk, or would be once created. */
export function isSameFile(a: string, b: string): boolean {
  if (canonicalPath(a) === canonicalPath(b)) return true;
  try {
    // Covers hard links and case-insensitive file systems
    const sa = fs.statSync(a);
    const sb = fs.statSync(b);
    return sa.ino !== 0 && sa.ino === sb.ino && sa.dev === sb.dev;
  } catch {
    return false;
  }
}

/**
 * Throws {@link OutputCollisionError} when any planned output is the input file.
 *
 * @param inputPath - The document being read
 * @param outputPaths - Every file the run is about to write (falsy entries are skipped)
 * @throws {OutputCollisionError} naming the input and the colliding output
 */
export function assertOutputsAreNotInput(
  inputPath: string,
  outputPaths: ReadonlyArray<string | undefined>
): void {
  for (const output of outputPaths) {
    if (output && isSameFile(inputPath, output)) {
      throw new OutputCollisionError(inputPath, output);
    }
  }
}
