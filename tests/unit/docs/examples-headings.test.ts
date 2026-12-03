/**
 * Docs test (T73): a header of an example is a header, not a clause.
 *
 * `docs/features/headers-numbering.md`: "Only the header line is the header. The next line is a
 * paragraph". A header whose next line is text (`ll. Fees Client shall pay...` wrapped onto the
 * following line, or a title with its clause glued under it) prints as a long title with the
 * clause cut in two. In every Markdown file of examples/, outside code fences, a header line
 * (`l.` to `lllllllll.`, also the first line of an optional clause `[ll. ...`) is followed by a
 * blank line or by the end of the file. A clause with no title of its own is fine, as long as it
 * is one line.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(__dirname, '../../..');
const HEADER = /^ {0,3}\[?l{1,9}\.[ \t]/;

function markdownFiles(rel: string): string[] {
  return readdirSync(join(ROOT, rel)).flatMap(name => {
    const path = `${rel}/${name}`;
    if (statSync(join(ROOT, path)).isDirectory()) return markdownFiles(path);
    return name.endsWith('.md') && !name.includes('.output.') ? [path] : [];
  });
}

/** `file:line: header` for each header of the text followed by a line of text */
function gluedHeaders(file: string, text: string): string[] {
  const lines = text.split('\n');
  const found: string[] = [];
  let fence: string | null = null;
  lines.forEach((line, i) => {
    const m = /^\s*(`{3,}|~{3,})/.exec(line);
    if (m && fence === null) fence = m[1];
    else if (m && fence !== null && m[1][0] === fence[0] && m[1].length >= fence.length)
      fence = null;
    else if (fence === null && HEADER.test(line) && (lines[i + 1] ?? '').trim() !== '')
      found.push(`${file}:${i + 1}: ${line.trim().slice(0, 70)}`);
  });
  return found;
}

describe('headers of the examples', () => {
  const files = markdownFiles('examples').sort();

  it('looks at the examples', () => {
    expect(files.length).toBeGreaterThan(40);
  });

  it('flags a header with its clause under it', () => {
    expect(gluedHeaders('x.md', 'll. Fees\nClient pays.\n')).toHaveLength(1);
    expect(gluedHeaders('x.md', '[ll. Term of the deal\nends]{cond}\n')).toHaveLength(1);
    expect(gluedHeaders('x.md', 'll. Fees\n\nClient pays.\n')).toEqual([]);
    expect(gluedHeaders('x.md', '```\nll. Fees\nClient pays.\n```\n')).toEqual([]);
  });

  it('has no header followed by a line of text', () => {
    const glued = files.flatMap(file => gluedHeaders(file, readFileSync(join(ROOT, file), 'utf8')));
    expect(glued).toEqual([]);
  });
});
