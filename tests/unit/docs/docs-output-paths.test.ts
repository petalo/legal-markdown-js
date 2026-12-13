/**
 * Docs test (T69, point 12): the lists of generated files of docs/output/ are
 * what the command prints. Each `legal-md contract.md ...` of those pages is run,
 * and `/path/to` stands for the directory it ran in.
 */
import { describe, expect, it } from 'vitest';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { page, fences, legalMd, tempDir } from '../../utils/docs-cli';

describe('docs T69, point 12: the lists of generated files print full paths', () => {
  const CLEAN =
    '---\ntitle: Contract\nclient:\n  name: Acme\n---\n# {{title}}\n\n{{client.name}}\n';
  const WITH_HOLE = CLEAN + '\n{{client.email}}\n';

  const pages = [
    'docs/output/README.md',
    'docs/output/html-generation.md',
    'docs/output/pdf-generation.md',
    'docs/output/docx-generation.md',
    'docs/output/field-highlighting.md',
  ];

  // A command `legal-md contract.md ...` followed by a `text` block that lists files
  const cases = pages.flatMap(file => {
    const all = fences(page(file));
    return all.flatMap((fence, i) => {
      const next = all[i + 1];
      const command = fence.body
        .split('\n')
        .map(l => l.trim())
        .filter(l => /^legal-md contract\.md\b/.test(l));
      if (fence.lang !== 'bash' || command.length !== 1 || next?.lang !== 'text') return [];
      if (!/(Generated files|HTML:|PDF:|DOCX:)/.test(next.body)) return [];
      return [{ file, line: next.line, command: command[0], shown: next.body }];
    });
  });

  it('finds the blocks of the five pages', () => {
    expect(cases.length).toBeGreaterThanOrEqual(7);
  });

  for (const c of cases) {
    const tags = /--pdf\b/.test(c.command) ? ['browser'] : [];
    it(`${c.file}:${c.line}: \`${c.command}\` prints what the page shows`, { tags }, () => {
      const dir = tempDir();
      try {
        writeFileSync(
          join(dir, 'contract.md'),
          /unresolved field/.test(c.shown) ? WITH_HOLE : CLEAN
        );
        const args = c.command
          .split(/\s+/)
          .slice(1)
          .filter(a => a !== '#');
        const run = legalMd(dir, args);
        expect(run.status, run.stdout + run.stderr).toBe(0);
        const printed = (run.stdout + run.stderr).split(dir).join('/path/to');
        const lines = (text: string) =>
          text
            .split('\n')
            .map(l => l.trimEnd())
            .filter(l => l.trim() !== '');
        const shown = lines(c.shown);
        // A page may show only the tail of the list; the tail must match the printed lines
        const got = lines(printed);
        const start = got.findIndex(l => l === shown[0]);
        expect(start, `first line "${shown[0]}" not in\n${printed}`).toBeGreaterThanOrEqual(0);
        expect(got.slice(start, start + shown.length)).toEqual(shown);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }, 120000);
  }

  it('the output index says that the paths are printed in full', () => {
    expect(page('docs/output/README.md')).toMatch(/full path/i);
  });

  it('no list of files shows a bare file name any more', () => {
    for (const file of pages) {
      for (const f of fences(page(file))) {
        if (f.lang !== 'text' || !/Generated files|^\s+(HTML|PDF|DOCX):/m.test(f.body)) continue;
        for (const line of f.body.split('\n')) {
          if (/^\s+\S+\.(html|pdf|docx)$/.test(line)) {
            expect(line.trim(), `${file}:${f.line}`).toMatch(/^\//);
          }
        }
      }
    }
  });
});
