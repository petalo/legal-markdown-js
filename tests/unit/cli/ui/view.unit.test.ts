/**
 * The summary of `legal-md ui`: what each row says, at any width, and that a
 * document cannot write control characters on the terminal.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CliService } from '../../../../src/cli/service.js';
import { describeRequest, renderDone, renderSummary } from '../../../../src/cli/ui/view.js';

let dir: string;
beforeEach(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lmd-view-')));
  vi.spyOn(process, 'cwd').mockReturnValue(dir);
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(dir, { recursive: true, force: true });
});

function planOf(text: string, options = {}) {
  const file = path.join(dir, 'doc.md');
  fs.writeFileSync(file, text);
  return new CliService({ silent: true, ...options }).plan(file);
}

describe('renderSummary', () => {
  it.each([100, 60, 30])('says every row in %i columns', columns => {
    const plan = planOf('---\nforce_commands: --html --title "A\\u001b[2Jb"\n---\nHi\n', {
      docx: true,
    });
    const text = renderSummary({
      plan,
      pending: ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
      command: 'legal-md doc.md --docx',
      columns,
    });
    expect(text).toContain('Formats');
    expect(text).toMatch(/DOCX, HTML/);
    expect(text).toContain('from the document');
    expect(text).toContain('7: a, b, c, d, e and 2 more');
    expect(text).toContain('doc.docx');
    expect(text).toContain('Command    legal-md doc.md --docx');
    // eslint-disable-next-line no-control-regex
    expect(text).not.toMatch(/\u001b/);
    if (columns >= 60) expect(text).toMatch(/Highlight {2}no +default/);
    else expect(text).toContain('Highlight  no (default)');
  });

  it('marks an output that exists and says why it cannot be generated', () => {
    fs.writeFileSync(path.join(dir, 'doc.pdf'), '');
    const text = renderSummary({
      plan: planOf('Hi\n', { pdf: true }),
      pending: [],
      command: 'legal-md doc.md --pdf',
      blocked: 'No PDF backend is available.',
      columns: 80,
    });
    expect(text).toMatch(/doc\.pdf +EXISTS/);
    expect(text).toContain('Pending    none');
    expect(text).toContain('Cannot generate: No PDF backend is available.');
  });
});

describe('describeRequest', () => {
  it('lists formats first, values quoted when needed', () => {
    expect(describeRequest({ title: 'A b', html: true, outputName: 'x' })).toBe(
      '--html --output-name x --title "A b"'
    );
  });
});

describe('renderDone', () => {
  it('counts the pending fields', () => {
    expect(renderDone([])).toBe('Done.');
    expect(renderDone(['a'])).toBe('Done (1 field pending):');
  });
});
