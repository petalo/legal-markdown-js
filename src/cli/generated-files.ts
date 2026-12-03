/**
 * The list of written files a run ends with, shared by the command and the interactive UI.
 *
 * @module
 */

import * as path from 'path';

/** Formats in the order they are listed; any other one comes after. */
const ORDER = ['.md', '.html', '.pdf', '.docx'];

/** Every file once, by format. Files of a format keep their order. */
export function groupByFormat(files: readonly string[]): { label: string; files: string[] }[] {
  const groups = new Map<string, string[]>(ORDER.map(ext => [ext, []]));
  for (const file of new Set(files)) {
    const ext = path.extname(file).toLowerCase();
    groups.set(ext, [...(groups.get(ext) ?? []), file]);
  }
  return [...groups]
    .filter(([, group]) => group.length > 0)
    .map(([ext, group]) => ({ label: ext.slice(1).toUpperCase() || 'OTHER', files: group }));
}
