/**
 * What a metadata export is asked to write, and where.
 *
 * @module
 */

import * as fs from 'fs';
import * as path from 'path';
import type { ExportFormat } from '../../types.js';

/** The formats asked for, each one once. */
export function exportFormats(
  format: ExportFormat | readonly ExportFormat[] | undefined
): ExportFormat[] {
  return format === undefined ? [] : [...new Set([format].flat() as ExportFormat[])];
}

/**
 * The file an export path names, or `undefined` when it names a directory: a path
 * with no extension, with a final separator or that is a directory already.
 */
export function exportFile(outputPath: string | undefined): string | undefined {
  if (!outputPath || !path.extname(outputPath) || /[\\/]$/.test(outputPath)) return undefined;
  return fs.statSync(outputPath, { throwIfNoEntry: false })?.isDirectory() ? undefined : outputPath;
}
