/**
 * The list of written files a run ends with, shared by the command and the interactive UI.
 *
 * @module
 */

import chalk from 'chalk';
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

/**
 * The list of written files that a run ends with, for stderr: by format when
 * there are review variants, in the order written otherwise.
 */
export function describeGeneratedFiles(files: readonly string[], byFormat = false): string {
  const lines = [chalk.bold('\n📄 Generated files:')];
  if (byFormat) {
    for (const group of groupByFormat(files)) {
      lines.push(chalk.gray(`\n   ${group.label}:`));
      for (const file of group.files) lines.push(`   ${chalk.cyan(file)}`);
    }
  } else {
    for (const file of files) lines.push(`   ${chalk.cyan(file)}`);
  }
  return lines.join('\n');
}
