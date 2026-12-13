/**
 * The documents and stylesheets `legal-md ui` offers.
 *
 * @module
 */

import * as fs from 'fs';
import * as path from 'path';
import { RESOLVED_PATHS } from '../../constants/index.js';
import { isSameFile } from '../../utils/output-guard.js';

const DOCUMENT = /\.(?:md|markdown|txt)$/i;
/** Never documents: tools, builds and copies. */
const SKIPPED = new Set(['node_modules', 'dist', 'build', 'coverage']);
/** Enough for any folder of documents; a home directory stops here. */
const LIMIT = 2000;

/** Whether `file` is `dir` or inside it. */
function within(file: string, dir: string): boolean {
  const relative = path.relative(dir, file);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

/**
 * The documents under `paths.input`, newest first: no hidden files, nothing in
 * `paths.archive`, no `.processed.md`, and nothing in `paths.output` when it is
 * another directory.
 */
export function findDocuments(): string[] {
  const root = RESOLVED_PATHS.DEFAULT_INPUT_DIR;
  const output = RESOLVED_PATHS.DEFAULT_OUTPUT_DIR;
  const excluded = [RESOLVED_PATHS.ARCHIVE_DIR, ...(isSameFile(output, root) ? [] : [output])];
  const found: { file: string; time: number }[] = [];
  const visit = (dir: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (found.length >= LIMIT || entry.name.startsWith('.')) continue;
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIPPED.has(entry.name) && !excluded.some(skip => within(file, skip))) visit(file);
      } else if (entry.isFile() && DOCUMENT.test(entry.name) && !/\.processed\.md$/i.test(file)) {
        found.push({ file, time: fs.statSync(file).mtimeMs });
      }
    }
  };
  visit(root);
  return found.sort((a, b) => b.time - a.time).map(({ file }) => file);
}

/** The stylesheets in `paths.styles`. */
export function findStylesheets(): string[] {
  const dir = RESOLVED_PATHS.STYLES_DIR;
  try {
    return fs
      .readdirSync(dir)
      .filter(name => name.endsWith('.css') && !name.startsWith('.'))
      .sort()
      .map(name => path.join(dir, name));
  } catch {
    return [];
  }
}

/** A path as the CLI argument that names it: relative to `paths.input` when inside it. */
export function documentArgument(file: string): string {
  const root = RESOLVED_PATHS.DEFAULT_INPUT_DIR;
  return within(file, root) ? path.relative(root, file) : path.resolve(file);
}

/** A path to show: relative to the current directory when inside it. */
export function shown(file: string): string {
  return within(file, process.cwd()) ? path.relative(process.cwd(), file) : file;
}
